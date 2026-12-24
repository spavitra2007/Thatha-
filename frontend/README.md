# THATA Frontend

React + Vite chat interface for the THATA FastAPI backend.

## Features

- English interface with crisp Tamil script rendering (`Noto Sans Tamil`) for THATA's answers
- Live backend health check wired to `GET /api/health`
- Conversational chat wired to `POST /api/ask` (enforces the backend's 2,000 character limit)
- Starter prompts, copy-to-clipboard for replies, keyboard shortcuts, and retry on errors
- Dev proxy configured for `/api` -> `http://127.0.0.1:8000` (port `5173`)

## Setup

From `Thatha/frontend`:

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

Make sure the backend is running in another terminal from `Thatha`:

```bash
backend/.venv/Scripts/python.exe -m uvicorn app.main:app --app-dir backend --reload --port 8000
```

## Production Build

```bash
npm run build
npm run preview
```

If hosting the frontend separately from the backend, copy `.env.example` to `.env` and set `VITE_API_BASE_URL` to your deployed backend URL.
