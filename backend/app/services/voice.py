from __future__ import annotations

import json
import logging
import os
import queue
import re
import subprocess
import tempfile
import threading
from pathlib import Path

import httpx

from app.core.config import (
    VOICE_ENGINE_DIR,
    VOICE_NFE_STEPS,
    VOICE_NUM_THREADS,
    VOICE_PYTHON_EXECUTABLE,
    VOICE_REF_AUDIO,
    VOICE_REF_TEXT,
    VOICE_REMOTE_API_KEY,
    VOICE_REMOTE_FALLBACK_LOCAL,
    VOICE_REMOTE_NFE_STEPS,
    VOICE_REMOTE_TIMEOUT_SECONDS,
    VOICE_REMOTE_URL,
    VOICE_SPEED,
    VOICE_TIMEOUT_SECONDS,
    VOICE_USE_BF16,
)

logger = logging.getLogger("uvicorn.error")

WORKER_SCRIPT = Path(__file__).with_name("voice_worker.py")
WORKER_STARTUP_TIMEOUT_SECONDS = 120


class VoiceConfigError(RuntimeError):
    """Raised when neither a remote GPU endpoint nor local IndicF5 is configured."""


class VoiceBusyError(RuntimeError):
    """Raised when a voice synthesis request is already running."""


class VoiceTimeoutError(RuntimeError):
    """Raised when voice synthesis exceeds the configured timeout."""


class VoiceGenerationError(RuntimeError):
    """Raised when the voice engine fails to generate audio."""


def _prepare_text_for_tts(text: str) -> str:
    """Clean markdown artifacts and normalize whitespace before synthesis."""
    cleaned = re.sub(r"[`*_~]+", "", text)
    cleaned = re.sub(r"(?m)^\s*#{1,6}\s+", "", cleaned)
    cleaned = re.sub(r"(?m)^\s*[-•]\s+", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def _missing_voice_assets() -> list[str]:
    checks = {
        "voice_engine_dir": VOICE_ENGINE_DIR,
        "voice_python_executable": VOICE_PYTHON_EXECUTABLE,
        "voice_ref_audio": VOICE_REF_AUDIO,
        "voice_ref_text": VOICE_REF_TEXT,
        "voice_worker_script": WORKER_SCRIPT,
    }
    return [f"{name}: {path}" for name, path in checks.items() if not path.exists()]


def _remote_speak_url() -> str:
    if VOICE_REMOTE_URL.endswith("/speak"):
        return VOICE_REMOTE_URL
    return f"{VOICE_REMOTE_URL}/speak"


class _VoiceWorkerClient:
    """Manages one persistent IndicF5 worker subprocess over UTF-8 JSON lines."""

    def __init__(self) -> None:
        self._proc: subprocess.Popen[str] | None = None
        self._stdout_queue: queue.Queue[str | None] = queue.Queue()
        self._stderr_thread: threading.Thread | None = None
        self._stdout_thread: threading.Thread | None = None
        self._lifecycle_lock = threading.Lock()
        self._synthesis_lock = threading.Lock()

    @property
    def is_running(self) -> bool:
        return self._proc is not None and self._proc.poll() is None

    @property
    def is_busy(self) -> bool:
        return self._synthesis_lock.locked()

    def _drain_stdout(self, stream) -> None:
        try:
            for line in stream:
                self._stdout_queue.put(line)
        finally:
            self._stdout_queue.put(None)

    def _drain_stderr(self, stream) -> None:
        for line in stream:
            stripped = line.strip()
            if stripped:
                logger.info("[indicf5] %s", stripped)

    def _read_json_line(self, timeout: float) -> dict:
        try:
            line = self._stdout_queue.get(timeout=timeout)
        except queue.Empty as exc:
            raise VoiceTimeoutError(
                f"Voice engine did not respond within {int(timeout)} seconds."
            ) from exc

        if line is None:
            raise VoiceGenerationError("Voice engine process exited unexpectedly.")

        try:
            payload = json.loads(line)
        except json.JSONDecodeError as exc:
            raise VoiceGenerationError(
                f"Voice engine returned invalid output: {line[:200]!r}"
            ) from exc

        if not isinstance(payload, dict):
            raise VoiceGenerationError("Voice engine returned an unexpected payload.")
        return payload

    def _stop_locked(self) -> None:
        proc = self._proc
        self._proc = None
        if proc is None:
            return

        if proc.poll() is None:
            try:
                if proc.stdin:
                    proc.stdin.close()
            except OSError:
                pass
            try:
                proc.terminate()
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=5)
            except OSError:
                pass

    def _ensure_started_locked(self) -> subprocess.Popen[str]:
        if self._proc is not None and self._proc.poll() is None:
            return self._proc

        self._stop_locked()
        self._stdout_queue = queue.Queue()

        env = os.environ.copy()
        env["PYTHONUTF8"] = "1"
        env["PYTHONIOENCODING"] = "utf-8"
        env["VOICE_ENGINE_DIR"] = str(VOICE_ENGINE_DIR)
        if VOICE_NUM_THREADS:
            env["INDICF5_NUM_THREADS"] = VOICE_NUM_THREADS

        logger.info(
            "Starting persistent IndicF5 voice worker using %s",
            VOICE_PYTHON_EXECUTABLE,
        )
        proc = subprocess.Popen(
            [str(VOICE_PYTHON_EXECUTABLE), "-u", str(WORKER_SCRIPT)],
            cwd=str(VOICE_ENGINE_DIR),
            env=env,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            bufsize=1,
        )
        self._proc = proc

        self._stdout_thread = threading.Thread(
            target=self._drain_stdout,
            args=(proc.stdout,),
            daemon=True,
            name="indicf5-stdout",
        )
        self._stderr_thread = threading.Thread(
            target=self._drain_stderr,
            args=(proc.stderr,),
            daemon=True,
            name="indicf5-stderr",
        )
        self._stdout_thread.start()
        self._stderr_thread.start()

        try:
            ready_msg = self._read_json_line(WORKER_STARTUP_TIMEOUT_SECONDS)
        except Exception:
            self._stop_locked()
            raise

        if not ready_msg.get("ok"):
            detail = ready_msg.get("error") or "Unknown startup failure."
            self._stop_locked()
            raise VoiceGenerationError(f"Voice engine failed to start: {detail}")

        return proc

    def synthesize(self, cleaned_text: str) -> bytes:
        missing = _missing_voice_assets()
        if missing:
            raise VoiceConfigError(
                "IndicF5 local voice engine is not configured. Missing: "
                + "; ".join(missing)
            )

        if not self._synthesis_lock.acquire(blocking=False):
            raise VoiceBusyError(
                "THATA is already generating voice audio. Please wait a moment and try again."
            )

        try:
            with self._lifecycle_lock:
                proc = self._ensure_started_locked()

            with tempfile.TemporaryDirectory(prefix="thata_voice_") as tmp_dir:
                payload = {
                    "text": cleaned_text,
                    "ref_audio": str(VOICE_REF_AUDIO),
                    "ref_text": str(VOICE_REF_TEXT),
                    "output_dir": tmp_dir,
                    "nfe_step": VOICE_NFE_STEPS,
                    "use_bf16": VOICE_USE_BF16,
                    "speed": VOICE_SPEED,
                }

                logger.info(
                    "Synthesizing %d chars locally with IndicF5 CPU (nfe_steps=%d, speed=%.2f, ref=%s)...",
                    len(cleaned_text),
                    VOICE_NFE_STEPS,
                    VOICE_SPEED,
                    VOICE_REF_AUDIO.name,
                )

                try:
                    assert proc.stdin is not None
                    proc.stdin.write(json.dumps(payload, ensure_ascii=False) + "\n")
                    proc.stdin.flush()
                except OSError as exc:
                    with self._lifecycle_lock:
                        self._stop_locked()
                    raise VoiceGenerationError(
                        "Failed to send text to the voice engine."
                    ) from exc

                try:
                    response = self._read_json_line(VOICE_TIMEOUT_SECONDS)
                except (VoiceTimeoutError, VoiceGenerationError):
                    with self._lifecycle_lock:
                        self._stop_locked()
                    raise

                if not response.get("ok"):
                    error_msg = response.get("error") or "Voice generation failed."
                    if response.get("traceback"):
                        logger.error("Voice worker traceback:\n%s", response["traceback"])
                    raise VoiceGenerationError(error_msg)

                audio_path = Path(str(response.get("audio_path", "")))
                if not audio_path.exists():
                    raise VoiceGenerationError(
                        "Voice engine reported success but produced no WAV file."
                    )

                audio_bytes = audio_path.read_bytes()
                if not audio_bytes:
                    raise VoiceGenerationError("Generated audio file is empty.")

                return audio_bytes
        finally:
            self._synthesis_lock.release()

    def shutdown(self) -> None:
        with self._lifecycle_lock:
            self._stop_locked()


_worker = _VoiceWorkerClient()
_remote_busy_lock = threading.Lock()
_remote_client_lock = threading.Lock()
_active_remote_client: httpx.Client | None = None
_remote_cancelled = False


def _generate_voice_remote(cleaned_text: str) -> bytes:
    """Call a remote GPU IndicF5 endpoint (e.g., Colab/Kaggle T4) via POST /speak."""
    global _active_remote_client, _remote_cancelled

    if not _remote_busy_lock.acquire(blocking=False):
        raise VoiceBusyError(
            "THATA is already generating voice audio. Please wait a moment and try again."
        )

    url = _remote_speak_url()
    headers = {
        "Content-Type": "application/json",
        "Accept": "audio/wav",
    }
    if VOICE_REMOTE_API_KEY:
        headers["X-Voice-API-Key"] = VOICE_REMOTE_API_KEY

    payload = {
        "text": cleaned_text,
        "speed": VOICE_SPEED,
        "nfe_step": VOICE_REMOTE_NFE_STEPS,
    }

    try:
        with _remote_client_lock:
            _remote_cancelled = False
            client = httpx.Client(
                timeout=VOICE_REMOTE_TIMEOUT_SECONDS,
                follow_redirects=True,
            )
            _active_remote_client = client

        logger.info(
            "Synthesizing %d chars via remote GPU IndicF5 (%s, nfe_steps=%d, speed=%.2f)...",
            len(cleaned_text),
            url,
            VOICE_REMOTE_NFE_STEPS,
            VOICE_SPEED,
        )

        try:
            response = client.post(url, json=payload, headers=headers)
        except httpx.TimeoutException as exc:
            raise VoiceTimeoutError(
                f"Remote voice server did not respond within {VOICE_REMOTE_TIMEOUT_SECONDS} seconds."
            ) from exc
        except httpx.HTTPError as exc:
            raise VoiceGenerationError(
                f"Could not reach remote voice server: {exc}"
            ) from exc

        if response.status_code == 429:
            raise VoiceBusyError(
                "Remote voice server is busy. Please wait a moment and try again."
            )
        if response.status_code >= 400:
            detail = ""
            try:
                body = response.json()
                if isinstance(body, dict) and body.get("detail"):
                    detail = f" ({body['detail']})"
            except Exception:
                pass
            raise VoiceGenerationError(
                f"Remote voice server returned HTTP {response.status_code}{detail}."
            )

        audio_bytes = response.content
        if not audio_bytes:
            raise VoiceGenerationError("Remote voice server returned empty audio.")

        content_type = response.headers.get("content-type", "").lower()
        if "audio/" not in content_type and not audio_bytes.startswith(b"RIFF"):
            raise VoiceGenerationError(
                f"Remote voice server returned unexpected content-type: {content_type!r}"
            )

        return audio_bytes
    finally:
        with _remote_client_lock:
            client = _active_remote_client
            _active_remote_client = None
        if client is not None:
            client.close()
        _remote_busy_lock.release()


def get_voice_status() -> dict:
    """Return non-sensitive readiness information for the voice engine."""
    missing = _missing_voice_assets()
    remote_configured = bool(VOICE_REMOTE_URL)
    local_configured = not missing

    return {
        "configured": remote_configured or local_configured,
        "engine": "indicf5-remote" if remote_configured else "indicf5-local",
        "remote_configured": remote_configured,
        "local_configured": local_configured,
        "fallback_local": VOICE_REMOTE_FALLBACK_LOCAL,
        "worker_running": _worker.is_running,
        "busy": _worker.is_busy or _remote_busy_lock.locked(),
        "nfe_steps": VOICE_REMOTE_NFE_STEPS if remote_configured else VOICE_NFE_STEPS,
        "speed": VOICE_SPEED,
        "ref_audio": VOICE_REF_AUDIO.name,
        "ref_text": VOICE_REF_TEXT.name,
        "missing": [] if remote_configured else missing,
    }


def generate_thatha_voice(text: str) -> bytes:
    """Generate 24kHz WAV speech bytes via remote GPU endpoint with optional local CPU fallback."""
    cleaned = _prepare_text_for_tts(text)
    if not cleaned:
        raise ValueError("Text for voice generation cannot be blank.")

    if VOICE_REMOTE_URL:
        try:
            return _generate_voice_remote(cleaned)
        except VoiceBusyError:
            raise
        except Exception as exc:
            with _remote_client_lock:
                cancelled = _remote_cancelled
            if cancelled:
                raise VoiceGenerationError("Voice generation was cancelled.") from exc

            can_fallback = VOICE_REMOTE_FALLBACK_LOCAL and not _missing_voice_assets()
            if not can_fallback:
                raise

            logger.warning(
                "Remote GPU voice endpoint failed (%s). Falling back to local CPU IndicF5.",
                exc,
            )

    return _worker.synthesize(cleaned)


def shutdown_voice_worker() -> None:
    """Cleanly stop the persistent IndicF5 worker subprocess."""
    _worker.shutdown()


def cancel_voice_generation() -> bool:
    """Abort an in-flight remote or local voice synthesis job."""
    global _remote_cancelled
    cancelled = False

    with _remote_client_lock:
        if _active_remote_client is not None:
            _remote_cancelled = True
            logger.info("Cancelling active remote IndicF5 voice request.")
            _active_remote_client.close()
            cancelled = True

    if _worker.is_busy:
        logger.info("Cancelling active local IndicF5 voice generation.")
        _worker.shutdown()
        cancelled = True

    return cancelled