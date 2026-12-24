# THATA Remote GPU Voice Server (IndicF5)

Run `ai4bharat/IndicF5` on a free **Google Colab T4** or **Kaggle T4** GPU and expose a fast `POST /speak` endpoint for your local THATA backend.

Your backend automatically uses the remote GPU whenever `VOICE_REMOTE_URL` is set, and falls back to your local CPU IndicF5 engine if the tunnel disconnects or times out.

## Reference files used
- `grandpa_reference_clean.wav`
- `grandpa_reference_clean.txt`

Both are located locally in:
`C:\Users\csubb\OneDrive\Desktop\Thatha\voice-engine\reference\`

---

## Step 1: Open the notebook on Colab or Kaggle

### Google Colab
1. Go to https://colab.research.google.com/ and upload [indicf5_gpu_server.ipynb](indicf5_gpu_server.ipynb).
2. Enable GPU: **Runtime → Change runtime type → T4 GPU**.
3. *(Recommended)* Add your Hugging Face token in **Secrets (key icon)** as `HF_TOKEN` (make sure you accepted the license at https://huggingface.co/ai4bharat/IndicF5).

### Kaggle
1. Create a new Notebook on https://www.kaggle.com/ and **File → Import Notebook** → select `indicf5_gpu_server.ipynb`.
2. In **Settings (right sidebar)**:
   - **Accelerator**: `GPU T4 x2` (or `GPU P100`)
   - **Internet**: `On`
3. Upload `grandpa_reference_clean.wav` and `grandpa_reference_clean.txt` as a private Kaggle Dataset and attach it to the notebook.
4. Add `HF_TOKEN` in **Add-ons → Secrets**.

---

## Step 2: Run the cells
Run all cells top to bottom. The last cell prints:

```env
VOICE_REMOTE_URL=https://xxxx-xxxx-xxxx.trycloudflare.com
VOICE_REMOTE_API_KEY=your-generated-key
```

Keep the notebook tab open while demoing.

---

## Step 3: Point your local backend to the GPU URL
Add these lines to `backend/.env`:

```env
VOICE_REMOTE_URL=https://xxxx-xxxx-xxxx.trycloudflare.com
VOICE_REMOTE_API_KEY=your-generated-key
VOICE_REMOTE_NFE_STEPS=32
VOICE_REMOTE_TIMEOUT_SECONDS=120
VOICE_REMOTE_FALLBACK_LOCAL=true
```

Restart the backend (or wait for Uvicorn reload; `.env` requires a restart):

```powershell
.\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --port 8000
```

Verify at `http://127.0.0.1:8000/api/health` — you should see:
- `"engine": "indicf5-remote"`
- `"remote_configured": true`
- `"ref_audio": "grandpa_reference_clean.wav"`
- `"ref_text": "grandpa_reference_clean.txt"`

> **Note:** Colab/Kaggle quick tunnel URLs change every time you restart the notebook. Just update `VOICE_REMOTE_URL` (and `VOICE_REMOTE_API_KEY`) in `backend/.env` and restart the backend.
