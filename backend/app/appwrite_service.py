from appwrite.client import Client
from appwrite.services.storage import Storage
from appwrite.services.databases import Databases
from appwrite.exception import AppwriteException

import tempfile
import logging
import os

from app.config import (
    APPWRITE_ENDPOINT,
    APPWRITE_PROJECT_ID,
    APPWRITE_API_KEY,
    DATABASE_ID,
    RECORDINGS_COLLECTION_ID,
    BUCKET_ID,
)

logger = logging.getLogger(__name__)

# -----------------------------
# Client Setup
# -----------------------------
client = Client()
client.set_endpoint(APPWRITE_ENDPOINT)
client.set_project(APPWRITE_PROJECT_ID)
client.set_key(APPWRITE_API_KEY)

storage = Storage(client)
databases = Databases(client)


# -----------------------------
# Error Handler
# -----------------------------
def _handle_error(action: str, error: Exception):
    logger.error(f"[Appwrite Error] {action} failed: {error}")
    raise error


# =====================================================
# GET RECORDING
# =====================================================
def get_recording(recording_id: str):
    try:
        return databases.get_document(
            DATABASE_ID,
            RECORDINGS_COLLECTION_ID,
            recording_id,
        )

    except AppwriteException as e:
        _handle_error("get_recording", e)


# =====================================================
# DOWNLOAD AUDIO FROM STORAGE
# =====================================================
def download_audio(storage_file_id: str, suffix=".m4a") -> str:
    try:
        audio_bytes = storage.get_file_download(
            BUCKET_ID,
            storage_file_id,
        )

        if hasattr(audio_bytes, "read"):
            audio_bytes = audio_bytes.read()

        temp_file = tempfile.NamedTemporaryFile(
            delete=False,
            suffix=suffix,
        )

        temp_file.write(audio_bytes)
        temp_file.close()

        return temp_file.name

    except AppwriteException as e:
        _handle_error("download_audio", e)


# =====================================================
# MARK PROCESSING
# =====================================================
def mark_processing(recording_id: str):
    try:
        return databases.update_document(
            DATABASE_ID,
            RECORDINGS_COLLECTION_ID,
            recording_id,
            {
                "transcriptStatus": "processing",
            },
        )

    except AppwriteException as e:
        _handle_error("mark_processing", e)


# =====================================================
# UPDATE TRANSCRIPT (SUCCESS)
# =====================================================
def update_transcript(recording_id: str, transcript: str, language: str):
    try:
        return databases.update_document(
            DATABASE_ID,
            RECORDINGS_COLLECTION_ID,
            recording_id,
            {
                "transcript": transcript,
                "language": language,
                "transcriptStatus": "completed",
                "status": "processed",
            },
        )

    except AppwriteException as e:
        _handle_error("update_transcript", e)


# =====================================================
# MARK FAILED
# =====================================================
def mark_failed(recording_id: str):
    try:
        return databases.update_document(
            DATABASE_ID,
            RECORDINGS_COLLECTION_ID,
            recording_id,
            {
                "transcriptStatus": "failed",
            },
        )

    except AppwriteException as e:
        _handle_error("mark_failed", e)


# =====================================================
# DELETE STORAGE FILE (NEW)
# =====================================================
def delete_storage_file(file_id: str):
    try:
        return storage.delete_file(
            BUCKET_ID,
            file_id,
        )

    except AppwriteException as e:
        _handle_error("delete_storage_file", e)


# =====================================================
# DELETE DATABASE DOCUMENT (NEW)
# =====================================================
def delete_recording_document(document_id: str):
    try:
        return databases.delete_document(
            DATABASE_ID,
            RECORDINGS_COLLECTION_ID,
            document_id,
        )

    except AppwriteException as e:
        _handle_error("delete_recording_document", e)


# =====================================================
# DELETE TEMP FILE (LOCAL)
# =====================================================
def delete_temp_file(path: str):
    try:
        if path and os.path.exists(path):
            os.remove(path)

    except Exception as e:
        logger.warning(f"Failed to delete temp file: {e}")