import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def _env(name: str, default: str = "") -> str:
    return os.getenv(name, default).strip()


OPENAI_API_KEY = _env("OPENAI_API_KEY")
# Realtime speech-to-speech model used for the AI patient (WebRTC).
REALTIME_MODEL = _env("OPENAI_REALTIME_MODEL", "gpt-realtime-2")
# Model used to transcribe the student's speech inside the realtime session.
TRANSCRIBE_MODEL = _env("OPENAI_TRANSCRIBE_MODEL", "gpt-4o-transcribe")
# Text models: extraction / assessment (quality) and mentor turns (speed).
TEXT_MODEL = _env("OPENAI_TEXT_MODEL", "gpt-5.4")
FAST_TEXT_MODEL = _env("OPENAI_FAST_TEXT_MODEL", "gpt-5.4-mini")
MENTOR_REASONING_EFFORT = _env("OPENAI_MENTOR_REASONING_EFFORT", "low")
# Photorealistic scene assets (generated once with scripts/generate_scene_assets.py)
IMAGE_MODEL = _env("OPENAI_IMAGE_MODEL", "gpt-image-1.5")
VIVA_QUESTIONS = int(_env("VIVA_QUESTIONS", "3"))
# Simulated patients are generated to match the available 3D character model.
PATIENT_PROFILE = _env("PATIENT_PROFILE", "a young man aged 25 to 35; an older man aged 60 to 80; an older woman aged 60 to 80")
# Mentor / examiner voice (OpenAI TTS by default).
TTS_MODEL = _env("OPENAI_TTS_MODEL", "gpt-4o-mini-tts")
MENTOR_VOICE = _env("OPENAI_MENTOR_VOICE", "coral")

# Optional ElevenLabs adapter for the mentor voice.
ELEVENLABS_API_KEY = _env("ELEVENLABS_API_KEY")
ELEVENLABS_VOICE_ID = _env("ELEVENLABS_VOICE_ID")
ELEVENLABS_MODEL = _env("ELEVENLABS_MODEL", "eleven_flash_v2_5")

DB_PATH = Path(_env("MEDISIM_DB_PATH", str(BASE_DIR / "medisim.db")))
CORS_ORIGINS = [o.strip() for o in _env("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]
MAX_UPLOAD_MB = int(_env("MAX_UPLOAD_MB", "15"))
MAX_DOC_CHARS = 60_000

DATA_DIR = Path(__file__).resolve().parent / "data"
FRONTEND_DIST = BASE_DIR.parent / "frontend" / "dist"


def openai_configured() -> bool:
    return bool(OPENAI_API_KEY)
