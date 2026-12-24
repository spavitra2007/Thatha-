# THATA

THATA is a Tamil conversational AI designed to speak in warm, natural spoken Tamil (`பேச்சுத் தமிழ்`) using a cloned voice powered by [ai4bharat/IndicF5](https://huggingface.co/ai4bharat/IndicF5).

## Architecture

- **`backend/`** — FastAPI server connecting:
  - **Groq LLM** (`qwen/qwen3.8-27b`) with a spoken Tamil grandfather persona (supports Tamil script, Tanglish, and English).
  - **IndicF5 Voice Engine** via either:
    - a remote GPU server (`VOICE_REMOTE_URL`, e.g., Google Colab / Kaggle T4 notebook in `voice-engine-gpu/`), or
    - a persistent local CPU worker (`backend/app/services/voice_worker.py`) running inside a separate `voice-engine/.venv` environment (with automatic fallback when the remote GPU is unreachable).
- **`frontend/`** — React + Vite chat UI with voice playback (**Listen / Stop / Replay**, **Auto-voice** toggle, live generation timer, and backend cancellation).
- **`voice-engine-gpu/`** — Ready-to-run Google Colab / Kaggle T4 notebook (`indicf5_gpu_server.ipynb`) that serves `POST /speak` over a free Cloudflare tunnel.

## Prerequisites

- Python 3.11+
- Node.js 18+
- A Groq API key
- *(Optional for local voice)* A sibling `voice-engine/` folder with IndicF5 installed in its own `.venv` and reference files (`grandpa_reference_clean.wav` / `.txt`)
- *(Recommended for fast voice)* Google Colab or Kaggle free T4 GPU using [voice-engine-gpu/README.md](voice-engine-gpu/README.md)

## Setup

### 1. Backend
Create a virtual environment from the project root and install dependencies:

```powershell
py -3.11 -m venv backend\.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

Copy `backend/.env.example` to `backend/.env` and set your real `GROQ_API_KEY` (never commit `.env`).

Start the backend:

```powershell
.\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

### 2. Frontend
In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

### 3. Remote GPU Voice Server *(optional, much faster than CPU)*
See [voice-engine-gpu/README.md](voice-engine-gpu/README.md) to run `indicf5_gpu_server.ipynb` on Colab or Kaggle T4 and paste `VOICE_REMOTE_URL` + `VOICE_REMOTE_API_KEY` into `backend/.env`.

## API Endpoints

- `GET /api/health` — backend and voice engine readiness status
- `POST /api/ask` — fast spoken Tamil text reply via Groq
- `POST /api/speak` — synthesize `audio/wav` speech via IndicF5 (remote GPU or local CPU)
- `POST /api/speak/cancel` — abort an in-flight voice synthesis job
- `POST /api/ask-voice` — combined LLM + WAV audio response (`audio_base64`)

Interactive API docs: `http://127.0.0.1:8000/docs`
