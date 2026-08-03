import logging
import threading
from faster_whisper import WhisperModel

from app.config import (
    WHISPER_MODEL,
    WHISPER_DEVICE,
    WHISPER_COMPUTE_TYPE,
)

logger = logging.getLogger(__name__)

_model = None
_lock = threading.Lock()


# -----------------------------
# Load Model (thread-safe singleton)
# -----------------------------
def get_model():
    global _model

    if _model is None:
        with _lock:
            if _model is None:
                logger.info("Loading Whisper model...")

                _model = WhisperModel(
                    WHISPER_MODEL,
                    device=WHISPER_DEVICE,
                    compute_type=WHISPER_COMPUTE_TYPE,
                )

                logger.info("Whisper model loaded successfully!")

    return _model


# -----------------------------
# Transcribe Audio
# -----------------------------
def transcribe_audio(audio_path: str) -> dict:
    """
    Transcribes audio using Faster Whisper.

    Returns:
        {
            text: str,
            language: str,
            language_probability: float,
            duration: float
        }
    """

    try:
        model = get_model()

        segments, info = model.transcribe(
            audio_path,
            beam_size=5,
            vad_filter=True,
        )

        transcript_parts = []

        for segment in segments:
            text = (segment.text or "").strip()
            if text:
                transcript_parts.append(text)

        transcript = " ".join(transcript_parts).strip()

        # safer attribute handling
        language_prob = (
            getattr(info, "language_probability", None)
            or getattr(info, "language_confidence", None)
        )

        return {
            "text": transcript,
            "language": info.language,
            "language_probability": language_prob,
            "duration": getattr(info, "duration", None),
        }

    except Exception as e:
        logger.error(f"Transcription failed for {audio_path}: {str(e)}")
        raise