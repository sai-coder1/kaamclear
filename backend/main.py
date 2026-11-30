from __future__ import annotations
import os
import asyncio
import tempfile
import base64
import logging
from contextlib import asynccontextmanager
from typing import List, Optional, Dict, Any
from dotenv import load_dotenv
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, status, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator, ConfigDict
from starlette.concurrency import run_in_threadpool
from sarvamai import SarvamAI

try:
    from backend.database import (
        init_db,
        create_session,
        get_session,
        list_sessions,
        update_session,
        add_worker_response,
        get_session_responses,
        add_contractor_reply,
    )
except ImportError:
    from database import (
        init_db,
        create_session,
        get_session,
        list_sessions,
        update_session,
        add_worker_response,
        get_session_responses,
        add_contractor_reply,
    )

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("kaamclear.api")

# Load environment variables from backend/.env or root .env
_env_path = os.path.join(os.path.dirname(__file__), ".env")
if os.path.exists(_env_path):
    load_dotenv(_env_path)
else:
    load_dotenv()

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    logger.info("KaamClear SQLite session storage initialized.")
    yield

# Initialize FastAPI application
app = FastAPI(
    title="KaamClear API",
    description="Backend API for KaamClear voice-first multilingual work-agreement application",
    version="0.2.0",
    lifespan=lifespan,
)

# CORS configuration for Vite frontend and local LAN devices
origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Constants & configurations
SUPPORTED_LANGUAGES = {"te-IN", "hi-IN", "en-IN"}
MAX_AUDIO_SIZE_BYTES = 25 * 1024 * 1024  # 25 MB max upload

# Verified personas for Sarvam bulbul:v4-flash
LANGUAGE_SPEAKERS = {
    "hi-IN": "aparna_hi_customer",
    "te-IN": "kavitha_te_conversation",
    "en-IN": "aparna_hi_customer",
}

VALID_AUDIO_EXTENSIONS = {".wav", ".mp3", ".m4a", ".ogg", ".webm", ".flac", ".aac"}


class VoiceTranslateResponse(BaseModel):
    transcript: str = Field(..., description="Recognized speech text from the source audio")
    detected_language: str = Field(..., description="BCP-47 language code detected or used")
    translated_text: str = Field(..., description="Translated text in the target language")
    audio_base64: str = Field(..., description="Base64-encoded synthesized speech audio (WAV)")
    audio_mime_type: str = Field("audio/wav", description="MIME type of the synthesized speech audio")


def combine_audio_base64(audios: List[str]) -> str:
    """
    Combines one or more base64-encoded WAV chunks into a single valid base64 WAV string.
    Follows Sarvam SDK's concatenation strategy for multi-chunk responses.
    """
    if not audios:
        return ""
    if len(audios) == 1:
        return audios[0]

    combined_audio_data = b""
    for i, audio_chunk in enumerate(audios):
        chunk_data = base64.b64decode(audio_chunk)
        if i == 0:
            combined_audio_data = chunk_data
        else:
            data_pos = chunk_data.find(b"data")
            if data_pos != -1:
                audio_data_start = data_pos + 8
                combined_audio_data += chunk_data[audio_data_start:]

    # Update the WAV header sizes
    if len(audios) > 1 and len(combined_audio_data) >= 8:
        total_size = len(combined_audio_data) - 8
        combined_audio_data = (
            combined_audio_data[:4]
            + total_size.to_bytes(4, "little")
            + combined_audio_data[8:]
        )
        data_pos = combined_audio_data.find(b"data")
        if data_pos != -1:
            data_size = len(combined_audio_data) - data_pos - 8
            combined_audio_data = (
                combined_audio_data[: data_pos + 4]
                + data_size.to_bytes(4, "little")
                + combined_audio_data[data_pos + 8:]
            )

    return base64.b64encode(combined_audio_data).decode("utf-8")


def get_sarvam_api_key() -> str:
    api_key = os.getenv("SARVAM_API_KEY")
    if not api_key:
        logger.error("SARVAM_API_KEY is not configured in the environment.")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Voice processing service is not configured. Missing API key.",
        )
    return api_key


def run_sarvam_voice_pipeline(
    file_path: str,
    source_language_code: str,
    target_language_code: str,
    api_key: str,
) -> dict:
    """
    Synchronous worker executing the tested Sarvam AI pipeline:
    1. Speech-to-Text (saaras:v4)
    2. Text-to-Text Translation (sarvam-translate:v1)
    3. Text-to-Speech Synthesis (bulbul:v4-flash)
    """
    client = SarvamAI(api_subscription_key=api_key)

    # 1. Speech-to-Text (STT)
    try:
        with open(file_path, "rb") as audio:
            stt_response = client.speech_to_text.transcribe(
                file=audio,
                model="saaras:v4",
                mode="transcribe",
            )
    except Exception as e:
        logger.error("Sarvam STT failed: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Speech recognition service failed to transcribe audio.",
        )

    transcript = getattr(stt_response, "transcript", "") or ""
    detected_language = getattr(stt_response, "language_code", None) or source_language_code

    if not transcript.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No clear speech could be recognized in the uploaded audio.",
        )

    # 2. Text Translation
    try:
        translation = client.text.translate(
            input=transcript,
            source_language_code=source_language_code,
            target_language_code=target_language_code,
            model="sarvam-translate:v1",
        )
        translated_text = getattr(translation, "translated_text", "") or ""
    except Exception as e:
        logger.error("Sarvam Translation failed: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Language translation service failed to translate transcript.",
        )

    # 3. Text-to-Speech (TTS)
    speaker = LANGUAGE_SPEAKERS.get(target_language_code, "aparna_hi_customer")
    try:
        speech = client.text_to_speech.convert(
            text=translated_text,
            language_code=target_language_code,
            model="bulbul:v4-flash",
            speaker=speaker,
        )
    except Exception as e:
        logger.error("Sarvam TTS failed: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Speech synthesis service failed to generate voice audio.",
        )

    # 4. Extract and combine synthesized audio chunks
    audio_base64 = combine_audio_base64(speech.audios)

    return {
        "transcript": transcript,
        "detected_language": detected_language,
        "translated_text": translated_text,
        "audio_base64": audio_base64,
        "audio_mime_type": "audio/wav",
    }


@app.get("/")
def read_root():
    return {"message": "Welcome to KaamClear API"}


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "KaamClear API",
    }


@app.post(
    "/api/voice/translate",
    response_model=VoiceTranslateResponse,
    tags=["Voice"],
    summary="Translate spoken audio between Telugu and Hindi",
    description="Transcribes audio in source language, translates to target language, and synthesizes output voice.",
)
async def translate_voice(
    file: UploadFile = File(..., description="Uploaded audio file (WAV, MP3, M4A, WebM, etc.)"),
    source_language_code: str = Form(..., description="Source language BCP-47 code ('te-IN' or 'hi-IN')"),
    target_language_code: str = Form(..., description="Target language BCP-47 code ('te-IN' or 'hi-IN')"),
):
    # Validate language codes
    if source_language_code not in SUPPORTED_LANGUAGES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported source language '{source_language_code}'. Supported codes: {sorted(SUPPORTED_LANGUAGES)}",
        )

    if target_language_code not in SUPPORTED_LANGUAGES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported target language '{target_language_code}'. Supported codes: {sorted(SUPPORTED_LANGUAGES)}",
        )

    # Validate audio file extension / content-type
    filename = file.filename or ""
    _, ext = os.path.splitext(filename.lower())
    content_type = (file.content_type or "").lower()

    is_audio_content = content_type.startswith("audio/")
    is_valid_ext = ext in VALID_AUDIO_EXTENSIONS

    if not is_audio_content and not is_valid_ext:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid file type '{content_type or ext}'. Only audio files are supported.",
        )

    # Read uploaded file content
    content = await file.read()

    # Reject empty file uploads
    if not content or len(content) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded audio file is empty.",
        )

    # Reject excessively large file uploads
    if len(content) > MAX_AUDIO_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Uploaded file exceeds maximum limit of {MAX_AUDIO_SIZE_BYTES // (1024 * 1024)} MB.",
        )

    # Check for API key in environment
    api_key = os.getenv("SARVAM_API_KEY")
    if not api_key:
        logger.error("SARVAM_API_KEY is not configured in the environment.")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Voice processing service is not configured. Missing API key.",
        )

    # Write to a temporary file for SDK processing
    file_suffix = ext if is_valid_ext else ".wav"
    temp_file = tempfile.NamedTemporaryFile(suffix=file_suffix, delete=False)
    temp_path = temp_file.name

    try:
        temp_file.write(content)
        temp_file.close()

        # Run synchronous Sarvam pipeline in FastAPI's thread pool to prevent event-loop blocking
        result = await run_in_threadpool(
            run_sarvam_voice_pipeline,
            temp_path,
            source_language_code,
            target_language_code,
            api_key,
        )

        return VoiceTranslateResponse(**result)

    finally:
        # Guarantee cleanup of temporary audio file
        if os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except OSError as err:
                logger.warning("Could not delete temporary file %s: %s", temp_path, err)


# ==============================================================================
# Shared Agreement Sessions Schemas & Endpoints
# ==============================================================================

class SessionCreateRequest(BaseModel):
    daily_wage: Optional[float] = Field(None, alias="dailyWage", description="Agreed daily wage in INR")
    working_hours: Optional[float] = Field(None, alias="workingHours", description="Agreed working hours per day")
    overtime: Optional[float] = Field(None, description="Agreed overtime pay")
    overtime_unit: str = Field("unconfirmed", alias="overtimeUnit", description="'hourly', 'fixed', 'undecided', or 'unconfirmed'")
    payment_schedule: Optional[str] = Field("Every Saturday", alias="paymentSchedule", description="Payment frequency")
    scope_of_work: Optional[str] = Field("Masonry & Plastering", alias="scopeOfWork", description="Work description")
    contractor_language: str = Field("te", alias="contractorLanguage", description="Contractor's language code")
    worker_language: str = Field("hi", alias="workerLanguage", description="Worker's language code")
    transcript: Optional[str] = Field(None, description="Original speech transcript")
    translated_text: Optional[str] = Field(None, alias="translatedText", description="Translated text for worker")
    translated_audio_base64: Optional[str] = Field(None, alias="translatedAudioBase64", description="Base64 speech audio")

    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    @field_validator("overtime_unit")
    @classmethod
    def validate_overtime_unit(cls, v: str) -> str:
        valid_units = {"hourly", "fixed", "undecided", "unconfirmed"}
        if v not in valid_units:
            raise ValueError(f"Invalid overtime_unit '{v}'. Must be one of: {sorted(valid_units)}")
        return v

    @field_validator("daily_wage", "working_hours", "overtime")
    @classmethod
    def validate_non_negative(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and v < 0:
            raise ValueError("Numerical terms cannot be negative")
        return v


class SessionUpdateRequest(BaseModel):
    daily_wage: Optional[float] = Field(None, alias="dailyWage")
    working_hours: Optional[float] = Field(None, alias="workingHours")
    overtime: Optional[float] = Field(None)
    overtime_unit: Optional[str] = Field(None, alias="overtimeUnit")
    payment_schedule: Optional[str] = Field(None, alias="paymentSchedule")
    scope_of_work: Optional[str] = Field(None, alias="scopeOfWork")
    contractor_language: Optional[str] = Field(None, alias="contractorLanguage")
    worker_language: Optional[str] = Field(None, alias="workerLanguage")
    transcript: Optional[str] = None
    translated_text: Optional[str] = Field(None, alias="translatedText")
    translated_audio_base64: Optional[str] = Field(None, alias="translatedAudioBase64")

    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    @field_validator("overtime_unit")
    @classmethod
    def validate_overtime_unit(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            valid_units = {"hourly", "fixed", "undecided", "unconfirmed"}
            if v not in valid_units:
                raise ValueError(f"Invalid overtime_unit '{v}'. Must be one of: {sorted(valid_units)}")
        return v


class WorkerResponseItem(BaseModel):
    id: int
    session_id: str
    agreement_version: int
    response_type: str
    message: Optional[str] = None
    translated_message: Optional[str] = None
    selected_terms: List[str] = Field(default_factory=list)
    audio_base64: Optional[str] = None
    contractor_reply: Optional[str] = None
    contractor_reply_translated: Optional[str] = None
    contractor_reply_audio_base64: Optional[str] = None
    contractor_reply_at: Optional[str] = None
    is_stale: bool = False
    created_at: str


class SessionResponse(BaseModel):
    session_id: str
    shareable_url: str
    status: str
    agreement_version: int
    daily_wage: Optional[float]
    working_hours: Optional[float]
    overtime: Optional[float]
    overtime_unit: str
    payment_schedule: Optional[str]
    scope_of_work: Optional[str]
    contractor_language: str
    worker_language: str
    transcript: Optional[str]
    translated_text: Optional[str]
    translated_audio_base64: Optional[str]
    is_overtime_unresolved: bool
    is_mutually_confirmed: bool
    latest_response: Optional[WorkerResponseItem] = None
    responses: List[WorkerResponseItem] = Field(default_factory=list)
    created_at: str
    updated_at: str


class WorkerResponseCreateRequest(BaseModel):
    response_type: str = Field(..., alias="responseType", description="'understood', 'question', or 'request_changes'")
    message: Optional[str] = Field(None, description="Optional question or negotiation notes")
    translated_message: Optional[str] = Field(None, alias="translatedMessage", description="Optional translated question")
    selected_terms: List[str] = Field(default_factory=list, alias="selectedTerms", description="Renegotiation terms")
    audio_base64: Optional[str] = Field(None, alias="audioBase64", description="Base64 voice question audio")
    agreement_version: Optional[int] = Field(None, alias="agreementVersion", description="Agreement version being responded to")
    worker_language: Optional[str] = Field(None, alias="workerLanguage", description="Worker language code ('hi', 'te', 'en' or BCP-47)")

    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    @field_validator("response_type")
    @classmethod
    def validate_response_type(cls, v: str) -> str:
        # Normalize and accept common aliases while returning the canonical contract
        v_norm = (v or "").strip().lower()
        if v_norm in ("understood", "understand"):
            return "understood"
        if v_norm in ("request_changes", "disagree", "change", "changes"):
            return "request_changes"
        if v_norm == "question":
            return "question"
        valid_types = {"understood", "question", "request_changes"}
        raise ValueError(f"Invalid response_type '{v}'. Must be one of: {sorted(valid_types)}")


class ContractorReplyRequest(BaseModel):
    message: str = Field(..., min_length=1, description="Contractor reply text")
    response_id: Optional[int] = Field(None, alias="responseId", description="Specific worker response ID")
    target_language: Optional[str] = Field(None, alias="targetLanguage", description="Worker target language ('hi', 'te', 'en' or BCP-47)")
    contractor_language: Optional[str] = Field(None, alias="contractorLanguage", description="Contractor source language ('te', 'hi', 'en' or BCP-47)")

    model_config = ConfigDict(populate_by_name=True, extra="ignore")


class ContractorReplyResponse(BaseModel):
    response_id: int
    session_id: str
    message: str
    translated_message: Optional[str] = None
    audio_base64: Optional[str] = None
    audio_mime_type: str = "audio/wav"
    created_at: str


class WorkerResponsesListResponse(BaseModel):
    session_id: str
    current_agreement_version: int
    session_status: str
    latest_response: Optional[WorkerResponseItem]
    responses: List[WorkerResponseItem]


class SessionNarrateRequest(BaseModel):
    target_language: str = Field("hi", description="'hi', 'te', 'en' or BCP-47 equivalent ('hi-IN', 'te-IN', 'en-IN')")


class SessionNarrateResponse(BaseModel):
    session_id: str
    agreement_version: int
    target_language: str
    canonical_text: str
    translated_text: str
    audio_base64: str
    audio_mime_type: str = "audio/wav"


def normalize_language_code(code: str) -> str:
    code_lower = (code or "").lower().strip()
    if code_lower in ("hi", "hi-in"):
        return "hi-IN"
    if code_lower in ("te", "te-in"):
        return "te-IN"
    if code_lower in ("en", "en-in"):
        return "en-IN"
    return "hi-IN"


def detect_script_language(text: Optional[str]) -> Optional[str]:
    """
    Detects whether text is in Devanagari (Hindi), Telugu, or Latin (English) script.
    Returns 'hi', 'te', 'en', or None.
    """
    if not text:
        return None
    # Devanagari range: U+0900 to U+097F
    if any("\u0900" <= ch <= "\u097f" for ch in text):
        return "hi"
    # Telugu range: U+0C00 to U+0C7F
    if any("\u0c00" <= ch <= "\u0c7f" for ch in text):
        return "te"
    # Latin characters (English)
    if any(("a" <= ch <= "z") or ("A" <= ch <= "Z") for ch in text):
        return "en"
    return None


def construct_canonical_agreement_sentence(session: dict) -> str:
    """
    Constructs an accurate, canonical agreement sentence using the actual session data.
    Never invents terms or substitutes sample data.
    """
    parts = []

    # 1. Daily Wage
    wage = session.get("daily_wage")
    if wage is not None:
        wage_str = f"{int(wage)}" if float(wage).is_integer() else f"{wage}"
        parts.append(f"Daily wage is {wage_str} rupees")

    # 2. Working Hours
    hours = session.get("working_hours")
    if hours is not None:
        hours_str = f"{int(hours)}" if float(hours).is_integer() else f"{hours}"
        parts.append(f"{hours_str} working hours per day")

    # 3. Overtime
    ot = session.get("overtime")
    ot_unit = session.get("overtime_unit", "unconfirmed")
    if ot_unit == "undecided":
        parts.append("overtime is not yet decided")
    elif ot_unit == "unconfirmed":
        if ot is not None:
            ot_str = f"{int(ot)}" if float(ot).is_integer() else f"{ot}"
            parts.append(f"overtime is {ot_str} rupees with unconfirmed rate")
        else:
            parts.append("overtime rate is unconfirmed")
    elif ot_unit == "fixed":
        if ot is not None:
            ot_str = f"{int(ot)}" if float(ot).is_integer() else f"{ot}"
            parts.append(f"fixed overtime is {ot_str} rupees")
    elif ot_unit == "hourly":
        if ot is not None:
            ot_str = f"{int(ot)}" if float(ot).is_integer() else f"{ot}"
            parts.append(f"overtime is {ot_str} rupees per hour")

    # 4. Payment Schedule
    payment = session.get("payment_schedule")
    if payment:
        parts.append(f"payment schedule is {payment}")

    # 5. Scope of Work
    scope = session.get("scope_of_work")
    if scope:
        parts.append(f"for {scope}")

    return ", ".join(parts) + "."


# In-memory cache for translated & synthesized audio per session version and language
narration_cache: Dict[str, dict] = {}


def synthesize_speech_with_retry(
    client: SarvamAI,
    text: str,
    language_code: str,
    speaker: str,
    max_retries: int = 3,
) -> Optional[str]:
    for attempt in range(max_retries):
        try:
            speech = client.text_to_speech.convert(
                text=text,
                language_code=language_code,
                model="bulbul:v4-flash",
                speaker=speaker,
            )
            return combine_audio_base64(speech.audios)
        except Exception as e:
            logger.warning("TTS attempt %d failed: %s", attempt + 1, e)
            if attempt == max_retries - 1:
                return None
    return None


def generate_session_narration(
    canonical_text: str,
    target_bcp47: str,
    api_key: str,
) -> dict:
    """
    Synchronous worker executing Sarvam text translation and bulbul:v4-flash TTS.
    """
    client = SarvamAI(api_subscription_key=api_key)

    # 1. Translation
    if target_bcp47 == "en-IN":
        translated_text = canonical_text
    else:
        try:
            translation = client.text.translate(
                input=canonical_text,
                source_language_code="en-IN",
                target_language_code=target_bcp47,
                model="sarvam-translate:v1",
            )
            translated_text = getattr(translation, "translated_text", "") or canonical_text
        except Exception as e:
            logger.error("Sarvam Translation for narration failed: %s", type(e).__name__)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Language translation service failed to translate into {target_bcp47}: {str(e)}",
            )

    # 2. Text-to-Speech (TTS)
    speaker = LANGUAGE_SPEAKERS.get(target_bcp47, "aparna_hi_customer")
    try:
        speech = client.text_to_speech.convert(
            text=translated_text,
            language_code=target_bcp47,
            model="bulbul:v4-flash",
            speaker=speaker,
        )
    except Exception as e:
        logger.error("Sarvam TTS for narration failed: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Speech synthesis service failed to generate audio for {target_bcp47}: {str(e)}",
        )

    audio_base64 = combine_audio_base64(speech.audios)

    return {
        "translated_text": translated_text,
        "audio_base64": audio_base64,
    }


def format_session_data(session: dict, request: Request) -> SessionResponse:
    session_id = session["session_id"]
    frontend_base = os.getenv("FRONTEND_URL")
    if not frontend_base:
        origin = request.headers.get("origin")
        if origin and ("localhost" in origin or "127.0.0.1" in origin or "192.168." in origin):
            frontend_base = origin
        else:
            frontend_base = "http://localhost:5173"

    shareable_url = f"{frontend_base.rstrip('/')}/?session={session_id}"
    overtime_unit = session.get("overtime_unit", "unconfirmed")
    is_overtime_unresolved = overtime_unit in ("unconfirmed", "undecided")

    # Mutual confirmation rule:
    # A worker's 'understood' is NOT automatic mutual confirmation if any term is unresolved
    is_mutually_confirmed = (
        session.get("status") == "understood" and not is_overtime_unresolved
    )

    canonical_text = construct_canonical_agreement_sentence(session)
    stored_transcript = session.get("transcript")
    # Safeguard against stale sample text (e.g. if transcript mentions 700 but wage is 500)
    if not stored_transcript or ("700" in stored_transcript and session.get("daily_wage") is not None and session.get("daily_wage") != 700):
        effective_transcript = canonical_text
    else:
        effective_transcript = stored_transcript

    stored_responses = get_session_responses(session_id)
    resp_items = [WorkerResponseItem(**r) for r in stored_responses]
    latest_resp_item = resp_items[0] if resp_items else None

    return SessionResponse(
        session_id=session_id,
        shareable_url=shareable_url,
        status=session.get("status", "awaiting_worker_response"),
        agreement_version=session.get("agreement_version", 1),
        daily_wage=session.get("daily_wage"),
        working_hours=session.get("working_hours"),
        overtime=session.get("overtime"),
        overtime_unit=overtime_unit,
        payment_schedule=session.get("payment_schedule"),
        scope_of_work=session.get("scope_of_work"),
        contractor_language=session.get("contractor_language", "te"),
        worker_language=session.get("worker_language", "hi"),
        transcript=effective_transcript,
        translated_text=session.get("translated_text"),
        translated_audio_base64=session.get("translated_audio_base64"),
        is_overtime_unresolved=is_overtime_unresolved,
        is_mutually_confirmed=is_mutually_confirmed,
        latest_response=latest_resp_item,
        responses=resp_items,
        created_at=session.get("created_at"),
        updated_at=session.get("updated_at"),
    )


@app.post(
    "/api/sessions",
    response_model=SessionResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Sessions"],
    summary="Create a shared agreement session",
    description="Accepts contractor agreement terms, saves to SQLite, and returns session ID and worker link.",
)
def api_create_session(payload: SessionCreateRequest, request: Request):
    data = payload.model_dump(by_alias=False)
    canonical = construct_canonical_agreement_sentence(data)
    stored_transcript = data.get("transcript")
    if not stored_transcript or ("700" in stored_transcript and data.get("daily_wage") is not None and data.get("daily_wage") != 700):
        data["transcript"] = canonical
    session = create_session(data)
    return format_session_data(session, request)


@app.get(
    "/api/sessions",
    response_model=List[SessionResponse],
    tags=["Sessions"],
    summary="List all agreement sessions",
    description="Retrieves a list of saved agreement sessions ordered newest first.",
)
def api_list_sessions(request: Request, limit: int = 100):
    sessions = list_sessions(limit=limit)
    return [format_session_data(s, request) for s in sessions]


@app.get(
    "/api/sessions/{session_id}",
    response_model=SessionResponse,
    tags=["Sessions"],
    summary="Fetch an existing shared agreement session",
    description="Retrieves the current agreement terms, version, and status for the given session ID.",
)
def api_get_session(session_id: str, request: Request):
    session = get_session(session_id)
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agreement session '{session_id}' not found.",
        )
    return format_session_data(session, request)


@app.put(
    "/api/sessions/{session_id}",
    response_model=SessionResponse,
    tags=["Sessions"],
    summary="Update agreement terms in an existing session",
    description="If terms changed, increments agreement_version and marks previous worker responses as stale.",
)
def api_update_session(session_id: str, payload: SessionUpdateRequest, request: Request):
    existing = get_session(session_id)
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agreement session '{session_id}' not found.",
        )
    data = payload.model_dump(by_alias=False, exclude_unset=True)
    merged = {**existing, **data}
    if "transcript" not in data or ("700" in data.get("transcript", "") and merged.get("daily_wage") != 700):
        data["transcript"] = construct_canonical_agreement_sentence(merged)
    updated = update_session(session_id, data)
    return format_session_data(updated, request)


@app.post(
    "/api/sessions/{session_id}/responses",
    response_model=WorkerResponseItem,
    status_code=status.HTTP_201_CREATED,
    tags=["Sessions"],
    summary="Submit worker response for an agreement session",
    description="Accepts worker responses ('understood', 'question', 'request_changes'), translates messages if needed, and records them.",
)
async def api_add_worker_response(session_id: str, payload: WorkerResponseCreateRequest):
    existing = get_session(session_id)
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agreement session '{session_id}' not found.",
        )
    data = payload.model_dump(by_alias=False)

    # Sync worker language if explicitly provided or detected from message
    explicit_worker_lang = (payload.worker_language or "").strip().lower()[:2]
    detected_lang = detect_script_language(payload.message)
    target_worker_lang = (
        explicit_worker_lang
        if explicit_worker_lang in ("hi", "te", "en")
        else (detected_lang if detected_lang in ("hi", "te", "en") else None)
    )
    if target_worker_lang and target_worker_lang != existing.get("worker_language"):
        updated_sess = update_session(session_id, {"worker_language": target_worker_lang})
        if updated_sess:
            existing = updated_sess

    # Translate worker message to contractor language if not already translated
    if data.get("message") and not data.get("translated_message"):
        src_lang = target_worker_lang or existing.get("worker_language", "hi")
        tgt_lang = existing.get("contractor_language", "te")
        src_bcp = normalize_language_code(src_lang)
        tgt_bcp = normalize_language_code(tgt_lang)
        if src_bcp != tgt_bcp:
            try:
                api_key = get_sarvam_api_key()
                client = SarvamAI(api_subscription_key=api_key)
                loop = asyncio.get_running_loop()
                tr_res = await loop.run_in_executor(
                    None,
                    lambda: client.text.translate(
                        input=data["message"],
                        source_language_code=src_bcp,
                        target_language_code=tgt_bcp,
                        model="sarvam-translate:v1",
                    )
                )
                data["translated_message"] = getattr(tr_res, "translated_text", "") or data["message"]
            except Exception as e:
                logger.warning("Translation of worker message failed: %s", e)
                data["translated_message"] = data["message"]
        else:
            data["translated_message"] = data["message"]

    response_item = add_worker_response(session_id, data)
    return WorkerResponseItem(**response_item)


@app.post(
    "/api/sessions/{session_id}/replies",
    response_model=WorkerResponseItem,
    status_code=status.HTTP_200_OK,
    tags=["Sessions"],
    summary="Submit contractor reply to a worker question or change request",
    description="Saves contractor reply, translates it to worker language with Sarvam AI, synthesizes voice TTS, and updates response.",
)
async def api_add_contractor_reply(session_id: str, payload: ContractorReplyRequest):
    session = get_session(session_id)
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agreement session '{session_id}' not found.",
        )

    # 1. Determine worker target language
    worker_lang = None
    if payload.target_language:
        w_norm = payload.target_language.lower().strip()[:2]
        if w_norm in ("hi", "te", "en"):
            worker_lang = w_norm

    if not worker_lang:
        # Check the worker response being replied to for language cues
        all_resps = get_session_responses(session_id)
        target_resp = None
        if payload.response_id:
            target_resp = next((r for r in all_resps if r.get("id") == payload.response_id), None)
        elif all_resps:
            target_resp = all_resps[0]

        if target_resp:
            detected_q = detect_script_language(target_resp.get("message"))
            if detected_q:
                worker_lang = detected_q

    if not worker_lang:
        worker_lang = (session.get("worker_language") or "hi").lower().strip()[:2]

    if worker_lang not in ("hi", "te", "en"):
        worker_lang = "hi"

    # Sync worker language in session if it differed
    if worker_lang != session.get("worker_language"):
        updated_sess = update_session(session_id, {"worker_language": worker_lang})
        if updated_sess:
            session = updated_sess

    # 2. Determine contractor source language
    contractor_lang = None
    if payload.contractor_language:
        c_norm = payload.contractor_language.lower().strip()[:2]
        if c_norm in ("te", "hi", "en"):
            contractor_lang = c_norm

    if not contractor_lang:
        detected_c = detect_script_language(payload.message)
        if detected_c:
            contractor_lang = detected_c
        else:
            contractor_lang = (session.get("contractor_language") or "te").lower().strip()[:2]

    if contractor_lang not in ("te", "hi", "en"):
        contractor_lang = "te"

    src_bcp = normalize_language_code(contractor_lang)
    tgt_bcp = normalize_language_code(worker_lang)

    api_key = get_sarvam_api_key()
    client = SarvamAI(api_subscription_key=api_key)

    # 3. Translate reply to worker language if different
    translated_reply = payload.message
    if src_bcp != tgt_bcp:
        try:
            loop = asyncio.get_running_loop()
            tr_res = await loop.run_in_executor(
                None,
                lambda: client.text.translate(
                    input=payload.message,
                    source_language_code=src_bcp,
                    target_language_code=tgt_bcp,
                    model="sarvam-translate:v1",
                )
            )
            translated_reply = getattr(tr_res, "translated_text", "") or payload.message
        except Exception as e:
            logger.warning("Translation of contractor reply failed: %s", e)
            translated_reply = payload.message

    # 4. Synthesize TTS speech in worker language
    audio_base64 = None
    try:
        speaker = LANGUAGE_SPEAKERS.get(tgt_bcp, "aparna_hi_customer")
        loop = asyncio.get_running_loop()
        audio_base64 = await loop.run_in_executor(
            None,
            synthesize_speech_with_retry,
            client,
            translated_reply,
            tgt_bcp,
            speaker,
        )
    except Exception as e:
        logger.warning("TTS of contractor reply failed: %s", e)

    updated_response = add_contractor_reply(
        session_id=session_id,
        reply_text=payload.message,
        translated_text=translated_reply,
        audio_base64=audio_base64,
        response_id=payload.response_id,
    )

    if not updated_response:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No active worker response found to reply to in session '{session_id}'.",
        )

    return WorkerResponseItem(**updated_response)


@app.post(
    "/api/sessions/{session_id}/questions/voice",
    response_model=WorkerResponseItem,
    status_code=status.HTTP_201_CREATED,
    tags=["Sessions"],
    summary="Submit worker voice question via audio file upload",
    description="Transcribes audio with Sarvam saaras:v4, translates to contractor language with sarvam-translate:v1, and records question.",
)
async def api_add_worker_voice_question(
    session_id: str,
    file: UploadFile = File(..., description="Worker audio question file"),
    source_language_code: Optional[str] = Form(None),
    target_language_code: Optional[str] = Form(None),
):
    session = get_session(session_id)
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agreement session '{session_id}' not found.",
        )

    # Validate audio file extension
    filename = file.filename or ""
    _, ext = os.path.splitext(filename.lower())
    if ext and ext not in VALID_AUDIO_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid file type '{ext}'. Supported audio formats: {', '.join(sorted(VALID_AUDIO_EXTENSIONS))}",
        )

    # Validate file content and size
    contents = await file.read()
    if not contents or len(contents) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded audio file is empty (0 bytes). Please record or provide a valid audio sample.",
        )

    if len(contents) > MAX_AUDIO_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Uploaded file exceeds maximum limit of {MAX_AUDIO_SIZE_BYTES // (1024 * 1024)} MB.",
        )

    api_key = get_sarvam_api_key()

    src_lang = source_language_code or session.get("worker_language", "hi")
    tgt_lang = target_language_code or session.get("contractor_language", "te")
    src_bcp = normalize_language_code(src_lang)
    tgt_bcp = normalize_language_code(tgt_lang)

    # Write temporary file for SDK processing
    file_suffix = ext if ext in VALID_AUDIO_EXTENSIONS else ".wav"
    with tempfile.NamedTemporaryFile(suffix=file_suffix, delete=False) as temp_file:
        temp_file.write(contents)
        temp_path = temp_file.name

    try:
        # Run pipeline in threadpool
        loop = asyncio.get_running_loop()
        pipeline_res = await loop.run_in_executor(
            None,
            run_sarvam_voice_pipeline,
            temp_path,
            src_bcp,
            tgt_bcp,
            api_key,
        )
    finally:
        if os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except OSError:
                pass

    transcript = pipeline_res.get("transcript", "")
    translated_text = pipeline_res.get("translated_text", "")
    audio_base64 = base64.b64encode(contents).decode("utf-8")

    data = {
        "response_type": "question",
        "message": transcript,
        "translated_message": translated_text,
        "selected_terms": [],
        "audio_base64": audio_base64,
        "agreement_version": session.get("agreement_version", 1),
    }

    response_item = add_worker_response(session_id, data)
    return WorkerResponseItem(**response_item)


@app.get(
    "/api/sessions/{session_id}/responses",
    response_model=WorkerResponsesListResponse,
    tags=["Sessions"],
    summary="Get all worker responses for an agreement session",
    description="Allows contractor interface to retrieve the latest worker response and review history.",
)
def api_get_session_responses(session_id: str):
    existing = get_session(session_id)
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agreement session '{session_id}' not found.",
        )
    responses = get_session_responses(session_id)
    items = [WorkerResponseItem(**r) for r in responses]
    latest = items[0] if items else None

    return WorkerResponsesListResponse(
        session_id=session_id,
        current_agreement_version=existing["agreement_version"],
        session_status=existing["status"],
        latest_response=latest,
        responses=items,
    )


@app.post(
    "/api/sessions/{session_id}/narrate",
    response_model=SessionNarrateResponse,
    tags=["Sessions"],
    summary="Translate actual agreement terms and generate voice speech in worker language",
    description="Constructs canonical sentence from real session terms, translates it with Sarvam AI into worker's chosen language, and synthesizes audio via Sarvam bulbul:v4-flash.",
)
async def api_narrate_session(session_id: str, payload: SessionNarrateRequest):
    session = get_session(session_id)
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agreement session '{session_id}' not found.",
        )

    # Sync worker language in session if specified
    target_short = (payload.target_language or "").strip().lower()[:2]
    if target_short in ("hi", "te", "en") and target_short != session.get("worker_language"):
        updated_sess = update_session(session_id, {"worker_language": target_short})
        if updated_sess:
            session = updated_sess

    api_key = get_sarvam_api_key()
    target_bcp47 = normalize_language_code(payload.target_language)
    version = session.get("agreement_version", 1)
    canonical_text = construct_canonical_agreement_sentence(session)

    cache_key = f"{session_id}:{version}:{target_bcp47}"
    if cache_key in narration_cache:
        cached = narration_cache[cache_key]
        return SessionNarrateResponse(
            session_id=session_id,
            agreement_version=version,
            target_language=target_bcp47,
            canonical_text=canonical_text,
            translated_text=cached["translated_text"],
            audio_base64=cached["audio_base64"],
            audio_mime_type="audio/wav",
        )

    loop = asyncio.get_running_loop()
    result = await loop.run_in_executor(
        None,
        generate_session_narration,
        canonical_text,
        target_bcp47,
        api_key,
    )

    narration_cache[cache_key] = result

    return SessionNarrateResponse(
        session_id=session_id,
        agreement_version=version,
        target_language=target_bcp47,
        canonical_text=canonical_text,
        translated_text=result["translated_text"],
        audio_base64=result["audio_base64"],
        audio_mime_type="audio/wav",
    )
