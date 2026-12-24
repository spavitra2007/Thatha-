import os
from pathlib import Path

from dotenv import load_dotenv

# Locate the backend folder from this file's location.
BACKEND_DIR = Path(__file__).resolve().parents[2]

# Load variables from backend/.env.
load_dotenv(BACKEND_DIR / ".env")

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()

GROQ_MODEL = os.getenv(
    "GROQ_MODEL",
    "qwen/qwen3.8-27b",
).strip()

FRONTEND_ORIGIN = os.getenv(
    "FRONTEND_ORIGIN",
    "http://localhost:5173",
).strip()

# Voice engine settings (IndicF5 runs in its own Python environment).
DEFAULT_VOICE_ENGINE_DIR = BACKEND_DIR.parent.parent / "voice-engine"

VOICE_ENGINE_DIR = Path(
    os.getenv("VOICE_ENGINE_DIR", str(DEFAULT_VOICE_ENGINE_DIR)).strip()
).expanduser()

VOICE_PYTHON_EXECUTABLE = Path(
    os.getenv(
        "VOICE_PYTHON_EXECUTABLE",
        str(VOICE_ENGINE_DIR / ".venv" / "Scripts" / "python.exe"),
    ).strip()
).expanduser()

VOICE_REF_AUDIO = Path(
    os.getenv(
        "VOICE_REF_AUDIO",
        str(VOICE_ENGINE_DIR / "reference" / "grandpa_reference_clean.wav"),
    ).strip()
).expanduser()

VOICE_REF_TEXT = Path(
    os.getenv(
        "VOICE_REF_TEXT",
        str(VOICE_ENGINE_DIR / "reference" / "grandpa_reference_clean.txt"),
    ).strip()
).expanduser()

VOICE_NFE_STEPS = int(os.getenv("VOICE_NFE_STEPS", "7").strip())
VOICE_SPEED = float(os.getenv("VOICE_SPEED", "0.6").strip())
VOICE_NUM_THREADS = os.getenv("VOICE_NUM_THREADS", "").strip()
VOICE_USE_BF16 = os.getenv("VOICE_USE_BF16", "false").strip().lower() in {
    "1",
    "true",
    "yes",
    "on",
}
VOICE_TIMEOUT_SECONDS = int(os.getenv("VOICE_TIMEOUT_SECONDS", "600").strip())

# Optional remote GPU IndicF5 endpoint (e.g., Google Colab / Kaggle T4).
# When set, the backend tries this endpoint first and optionally falls back to local CPU.
VOICE_REMOTE_URL = os.getenv("VOICE_REMOTE_URL", "").strip().rstrip("/")
VOICE_REMOTE_API_KEY = os.getenv("VOICE_REMOTE_API_KEY", "").strip()
VOICE_REMOTE_NFE_STEPS = int(os.getenv("VOICE_REMOTE_NFE_STEPS", "32").strip())
VOICE_REMOTE_TIMEOUT_SECONDS = int(
    os.getenv("VOICE_REMOTE_TIMEOUT_SECONDS", "120").strip()
)
VOICE_REMOTE_FALLBACK_LOCAL = os.getenv(
    "VOICE_REMOTE_FALLBACK_LOCAL", "true"
).strip().lower() in {"1", "true", "yes", "on"}