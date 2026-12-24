from pydantic import BaseModel, Field, field_validator


class ChatRequest(BaseModel):
    question: str = Field(
        min_length=1,
        max_length=2000,
        description="The user's question for THATA",
    )

    @field_validator("question")
    @classmethod
    def validate_question(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Question cannot be blank.")

        return value


class ChatResponse(BaseModel):
    answer: str
    language: str = "ta"


class SpeakRequest(BaseModel):
    text: str = Field(
        min_length=1,
        max_length=2000,
        description="The text to convert into THATA's voice",
    )

    @field_validator("text")
    @classmethod
    def validate_text(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Text cannot be blank.")

        return value


class AskVoiceResponse(BaseModel):
    answer: str
    language: str = "ta"
    audio_base64: str
    audio_mime_type: str = "audio/wav"