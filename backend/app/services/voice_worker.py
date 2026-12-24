"""Persistent IndicF5 worker process executed inside voice-engine/.venv.

Reads one JSON request per line from stdin and writes one JSON response per line
to stdout. All library/model logs are redirected to stderr so stdout stays clean.
"""

from __future__ import annotations

import json
import os
import sys
import traceback
from pathlib import Path


def _configure_stdio() -> tuple[object, object]:
    """Ensure UTF-8 pipes on Windows and reserve real stdout for JSON replies."""
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8")

    protocol_out = sys.stdout
    sys.stdout = sys.stderr
    return sys.stdin, protocol_out


def _send(protocol_out, payload: dict) -> None:
    protocol_out.write(json.dumps(payload, ensure_ascii=False) + "\n")
    protocol_out.flush()


def main() -> int:
    protocol_in, protocol_out = _configure_stdio()

    engine_dir = os.environ.get("VOICE_ENGINE_DIR", "").strip()
    if engine_dir:
        sys.path.insert(0, engine_dir)

    try:
        from indicf5_pipeline import synthesize
    except Exception as exc:
        _send(
            protocol_out,
            {
                "ok": False,
                "error": f"Failed to import indicf5_pipeline: {exc}",
                "traceback": traceback.format_exc(),
            },
        )
        return 1

    # Signal readiness after imports complete.
    _send(protocol_out, {"ok": True, "ready": True})

    for raw_line in protocol_in:
        line = raw_line.strip()
        if not line:
            continue

        try:
            req = json.loads(line)
            if req.get("action") == "ping":
                _send(protocol_out, {"ok": True, "pong": True})
                continue

            text = str(req["text"]).strip()
            ref_audio = Path(req["ref_audio"])
            ref_text_path = Path(req["ref_text"])
            output_dir = Path(req["output_dir"])
            nfe_step = int(req.get("nfe_step", 16))
            use_bf16 = bool(req.get("use_bf16", False))
            speed = float(req.get("speed", 0.6))

            if not text:
                raise ValueError("Text cannot be empty.")

            ref_text = ref_text_path.read_text(encoding="utf-8").strip()
            if not ref_text:
                raise ValueError(f"Reference transcript is empty: {ref_text_path}")

            paths = synthesize(
                texts=[text],
                output_dir=output_dir,
                ref_audio_path=ref_audio,
                ref_text=ref_text,
                nfe_step=nfe_step,
                use_bf16=use_bf16,
                speed=speed,
            )
            if not paths:
                raise RuntimeError("IndicF5 did not produce an audio file.")

            _send(
                protocol_out,
                {
                    "ok": True,
                    "audio_path": str(paths[0]),
                },
            )
        except Exception as exc:
            _send(
                protocol_out,
                {
                    "ok": False,
                    "error": str(exc),
                    "traceback": traceback.format_exc(),
                },
            )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
