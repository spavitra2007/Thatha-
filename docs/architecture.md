# THATA Architecture

## 1. Overview

THATA is a Tamil conversational AI application.
It generates answers using an LLM hosted by Groq.
Personalized voice generation will be integrated separately.

## 2. Backend components

- FastAPI: exposes HTTP endpoints.
- Pydantic: validates incoming requests and outgoing responses.
- Configuration: loads settings from environment variables.
- LLM service: calls the Groq chat-completions API.
- Voice service: future integration point for cloned speech.

## 3. Request flow

1. The user submits a question.
2. FastAPI validates the request.
3. The route calls the LLM service.
4. The LLM service sends instructions and the question to Groq.
5. Groq generates the answer.
6. FastAPI returns the answer as JSON.
7. In a future version, the answer will be converted into audio.

## 4. API endpoints

- GET /: basic service information.
- GET /api/health: health check.
- POST /api/ask: generate an answer.

## 5. Configuration

Secrets and settings are stored in backend/.env.
Never commit the real API key.

## 6. Current limitations

- No conversation history is stored.
- Voice generation is not implemented.
- Authentication and rate limiting are not configured.
- Tamil response quality must be evaluated with real questions.