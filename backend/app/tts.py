"""Mentor/examiner voice provider adapters. OpenAI TTS by default; ElevenLabs optional."""
import httpx

from . import config
from .llm import client


async def synthesize(text: str) -> tuple[bytes, str, str]:
    """Return (audio_bytes, mime_type, provider)."""
    if config.ELEVENLABS_API_KEY and config.ELEVENLABS_VOICE_ID:
        try:
            async with httpx.AsyncClient(timeout=20) as h:
                r = await h.post(
                    f"https://api.elevenlabs.io/v1/text-to-speech/{config.ELEVENLABS_VOICE_ID}",
                    headers={"xi-api-key": config.ELEVENLABS_API_KEY, "accept": "audio/mpeg"},
                    json={"text": text, "model_id": config.ELEVENLABS_MODEL},
                )
                r.raise_for_status()
                return r.content, "audio/mpeg", "elevenlabs"
        except Exception:
            pass  # fall back to OpenAI
    resp = await client().audio.speech.create(
        model=config.TTS_MODEL,
        voice=config.MENTOR_VOICE,
        input=text,
        instructions="Calm, professional clinical examiner. Clear, measured pace.",
        response_format="mp3",
    )
    return resp.content, "audio/mpeg", "openai"
