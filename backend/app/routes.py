from fastapi import APIRouter, Request, HTTPException
import traceback

from app.appwrite_service import (
    get_recording,
    download_audio,
    update_transcript,
    mark_failed,
    mark_processing,
    delete_temp_file,
)

from app.appwrite_service import (
    delete_storage_file,
    delete_recording_document,
)

from app.whisper_service import transcribe_audio

router = APIRouter()


# =====================================================
# TRANSCRIBE AUDIO (WHISPER PIPELINE)
# =====================================================
@router.post("/transcribe")
async def transcribe_webhook(request: Request):

    recording_id = None
    audio_path = None

    try:
        print("\n========== TRANSCRIPTION START ==========")

        # -----------------------------
        # Parse Request Body
        # -----------------------------
        body = await request.json()
        recording_id = body.get("recording_id")

        if not recording_id:
            raise HTTPException(
                status_code=400,
                detail="Missing recording_id",
            )

        print("Recording ID:", recording_id)

        # -----------------------------
        # Fetch Appwrite Document
        # -----------------------------
        record = get_recording(recording_id)

        if not record:
            raise HTTPException(
                status_code=404,
                detail="Recording not found",
            )

        record = record.data
        print("Record fetched:", record)

        # -----------------------------
        # Skip if already completed
        # -----------------------------
        status = record.get("transcriptStatus")
        print("Transcript Status:", status)

        if status == "completed":
            return {
                "success": True,
                "message": "Already transcribed",
                "recording_id": recording_id,
                "language": record.get("language"),
            }

        # -----------------------------
        # Get storage file id
        # -----------------------------
        file_id = record.get("storageFileId")

        if not file_id:
            raise HTTPException(
                status_code=400,
                detail="storageFileId not found",
            )

        print("Storage File ID:", file_id)

        # -----------------------------
        # Mark processing
        # -----------------------------
        mark_processing(recording_id)

        # -----------------------------
        # Download audio locally
        # -----------------------------
        print("Downloading audio...")
        audio_path = download_audio(file_id)
        print("Audio path:", audio_path)

        # -----------------------------
        # Whisper AI transcription
        # -----------------------------
        print("Running Whisper...")
        result = transcribe_audio(audio_path)

        transcript = result["text"]
        language = result["language"]

        print("Language:", language)
        print("Transcript preview:", transcript[:150])

        # -----------------------------
        # Update Appwrite DB
        # -----------------------------
        update_transcript(
            recording_id=recording_id,
            transcript=transcript,
            language=language,
        )

        print("Database updated successfully")

        return {
            "success": True,
            "recording_id": recording_id,
            "language": language,
            "transcript_length": len(transcript),
        }

    except HTTPException:
        raise

    except Exception as e:
        print("\n========== ERROR ==========")
        print(str(e))
        traceback.print_exc()

        if recording_id:
            try:
                mark_failed(recording_id)
            except:
                pass

        raise HTTPException(
            status_code=500,
            detail=str(e),
        )

    finally:
        if audio_path:
            delete_temp_file(audio_path)
            print("Temp file cleaned up")


# =====================================================
# DELETE RECORDING (STORAGE + DB)
# =====================================================
@router.post("/delete-recording")
async def delete_recording(request: Request):

    try:
        body = await request.json()

        storage_file_id = body.get("storageFileId")
        document_id = body.get("documentId")

        if not storage_file_id and not document_id:
            raise HTTPException(
                status_code=400,
                detail="Nothing to delete",
            )

        # -----------------------------
        # Delete from Appwrite Storage
        # -----------------------------
        if storage_file_id:
            print("Deleting file:", storage_file_id)
            delete_storage_file(storage_file_id)

        # -----------------------------
        # Delete DB document
        # -----------------------------
        if document_id:
            print("Deleting document:", document_id)
            delete_recording_document(document_id)

        return {
            "success": True,
            "message": "Recording deleted successfully",
        }

    except Exception as e:
        print("Delete error:", str(e))
        raise HTTPException(
            status_code=500,
            detail=str(e),
        )