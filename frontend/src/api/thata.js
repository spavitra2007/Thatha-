const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export const MAX_QUESTION_LENGTH = 2000;

function apiUrl(path) {
  return `${API_BASE_URL}${path}`;
}

async function parseErrorDetail(response, fallbackMessage) {
  try {
    const data = await response.json();
    if (typeof data?.detail === 'string' && data.detail.trim()) {
      return data.detail.trim();
    }
    if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
      return data.detail[0].msg;
    }
  } catch {
    // Ignore JSON parse errors and fall back to default message.
  }
  return fallbackMessage;
}

export async function checkHealth({ signal } = {}) {
  const response = await fetch(apiUrl('/api/health'), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Health check failed (${response.status})`);
  }

  return response.json();
}

export async function askThatha(question, { signal } = {}) {
  const trimmed = question.trim();
  if (!trimmed) {
    throw new Error('Please enter a question first.');
  }

  let response;
  try {
    response = await fetch(apiUrl('/api/ask'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ question: trimmed }),
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    throw new Error(
      'Could not reach the THATA backend. Make sure it is running on port 8000.'
    );
  }

  if (!response.ok) {
    const fallback =
      response.status === 503
        ? 'The AI service is not configured yet. Check GROQ_API_KEY in backend/.env.'
        : 'THATA could not generate an answer right now. Please try again.';
    const detail = await parseErrorDetail(response, fallback);
    throw new Error(detail);
  }

  const data = await response.json();
  if (typeof data?.answer !== 'string' || !data.answer.trim()) {
    throw new Error('Received an empty response from THATA.');
  }

  return {
    answer: data.answer.trim(),
    language: data.language || 'ta',
  };
}

export async function speakText(text, { signal } = {}) {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('There is no text to convert to voice.');
  }

  let response;
  try {
    response = await fetch(apiUrl('/api/speak'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'audio/wav',
      },
      body: JSON.stringify({ text: trimmed }),
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    throw new Error(
      'Could not reach the THATA voice endpoint. Make sure the backend is running on port 8000.'
    );
  }

  if (!response.ok) {
    const fallback =
      response.status === 503
        ? 'The voice engine is not configured yet.'
        : response.status === 429
          ? 'THATA is already generating voice audio. Please wait a moment.'
          : response.status === 504
            ? 'Voice generation took too long. Try a shorter message.'
            : 'Could not generate voice audio right now.';
    const detail = await parseErrorDetail(response, fallback);
    throw new Error(detail);
  }

  const audioBlob = await response.blob();
  if (!audioBlob || audioBlob.size === 0) {
    throw new Error('Received empty audio from the voice engine.');
  }

  return audioBlob;
}

export async function cancelSpeak() {
  try {
    await fetch(apiUrl('/api/speak/cancel'), {
      method: 'POST',
      headers: { Accept: 'application/json' },
    });
  } catch {
    // Best-effort cancellation.
  }
}

export async function askThathaWithVoice(question, { signal } = {}) {
  const trimmed = question.trim();
  if (!trimmed) {
    throw new Error('Please enter a question first.');
  }

  let response;
  try {
    response = await fetch(apiUrl('/api/ask-voice'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ question: trimmed }),
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    throw new Error(
      'Could not reach the THATA backend. Make sure it is running on port 8000.'
    );
  }

  if (!response.ok) {
    const detail = await parseErrorDetail(
      response,
      'THATA could not generate a voice answer right now.'
    );
    throw new Error(detail);
  }

  const data = await response.json();
  if (typeof data?.answer !== 'string' || !data.answer.trim()) {
    throw new Error('Received an empty response from THATA.');
  }
  if (typeof data?.audio_base64 !== 'string' || !data.audio_base64) {
    throw new Error('Received no audio from THATA.');
  }

  const binary = window.atob(data.audio_base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  return {
    answer: data.answer.trim(),
    language: data.language || 'ta',
    audioBlob: new Blob([bytes], { type: data.audio_mime_type || 'audio/wav' }),
  };
}

