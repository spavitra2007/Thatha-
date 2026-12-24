import base64
import logging

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from app.schemas.chat import (
    AskVoiceResponse,
    ChatRequest,
    ChatResponse,
    SpeakRequest,
)
from app.services.llm import generate_answer
from app.services.voice import (
    VoiceBusyError,
    VoiceConfigError,
    VoiceGenerationError,
    VoiceTimeoutError,
    cancel_voice_generation,
    generate_thatha_voice,
    get_voice_status,
)

router = APIRouter()
logger = logging.getLogger(__name__)


def _handle_llm_error(exc: Exception) -> HTTPException:
    if isinstance(exc, RuntimeError) and "GROQ_API_KEY is missing" in str(exc):
        return HTTPException(
            status_code=503,
            detail="The AI service is not configured.",
        )

    if isinstance(exc, RuntimeError):
        logger.exception("AI generation failed.")
        return HTTPException(
            status_code=502,
            detail="The AI could not generate an answer.",
        )

    logger.exception("Unexpected error while generating an answer.")
    return HTTPException(
        status_code=502,
        detail="Unable to contact the AI service.",
    )


def _handle_voice_error(exc: Exception) -> HTTPException:
    if isinstance(exc, ValueError):
        return HTTPException(status_code=400, detail=str(exc))

    if isinstance(exc, VoiceConfigError):
        logger.warning("Voice engine not configured: %s", exc)
        return HTTPException(
            status_code=503,
            detail="The voice engine is not configured.",
        )

    if isinstance(exc, VoiceBusyError):
        return HTTPException(
            status_code=429,
            detail=str(exc),
        )

    if isinstance(exc, VoiceTimeoutError):
        logger.warning("Voice generation timed out: %s", exc)
        return HTTPException(
            status_code=504,
            detail="Voice generation took too long. Please try a shorter message.",
        )

    if isinstance(exc, VoiceGenerationError):
        logger.exception("Voice generation failed.")
        return HTTPException(
            status_code=502,
            detail="The voice engine could not generate audio.",
        )

    logger.exception("Unexpected error while generating voice audio.")
    return HTTPException(
        status_code=502,
        detail="Unable to generate voice audio.",
    )


@router.get("/health")
def health_check():
    """Check whether the THATA backend and voice engine are ready."""
    return {
        "status": "ok",
        "service": "THATA API",
        "voice": get_voice_status(),
    }


@router.post("/ask", response_model=ChatResponse)
def ask_thatha(request: ChatRequest) -> ChatResponse:
    """Generate an answer to the user's question."""
    try:
        answer = generate_answer(request.question)
        return ChatResponse(
            answer=answer,
            language="ta",
        )
    except Exception as exc:
        raise _handle_llm_error(exc) from exc


@router.post(
    "/speak",
    responses={
        200: {
            "content": {"audio/wav": {}},
            "description": "Synthesized WAV audio in THATA's voice.",
        }
    },
)
def speak_text(request: SpeakRequest) -> Response:
    """Synthesize speech audio for the provided text using IndicF5."""
    try:
        audio_bytes = generate_thatha_voice(request.text)
        return Response(
            content=audio_bytes,
            media_type="audio/wav",
            headers={
                "Cache-Control": "no-store",
                "Content-Disposition": 'inline; filename="thatha.wav"',
            },
        )
    except Exception as exc:
        raise _handle_voice_error(exc) from exc


@router.post("/speak/cancel")
def cancel_speak():
    """Abort an in-flight IndicF5 synthesis job to free CPU immediately."""
    cancelled = cancel_voice_generation()
    return {"cancelled": cancelled}


@router.post("/ask-voice", response_model=AskVoiceResponse)
def ask_thatha_with_voice(request: ChatRequest) -> AskVoiceResponse:
    """Generate an answer with Groq and return it along with synthesized WAV audio."""
    try:
        answer = generate_answer(request.question)
    except Exception as exc:
        raise _handle_llm_error(exc) from exc

    try:
        audio_bytes = generate_thatha_voice(answer)
    except Exception as exc:
        raise _handle_voice_error(exc) from exc

    return AskVoiceResponse(
        answer=answer,
        language="ta",
        audio_base64=base64.b64encode(audio_bytes).decode("ascii"),
        audio_mime_type="audio/wav",
    )
