import time

from app.appwrite_service import (
    databases,
    get_recording,
    update_transcript,
    mark_failed,
    download_audio,
    delete_temp_file
)

from app.whisper_service import transcribe_audio

from app.config import (
    DATABASE_ID,
    RECORDINGS_COLLECTION_ID
)


def process(recording):

    recording_id = recording["$id"]

    try:
        if recording.get("transcriptStatus") != "processing":
            return

        file_id = recording.get("storageFileId")
        if not file_id:
            return

        audio_path = download_audio(file_id)

        result = transcribe_audio(audio_path)

        update_transcript(
            recording_id,
            result["text"],
            result["language"]
        )

        delete_temp_file(audio_path)

    except Exception as e:
        mark_failed(recording_id, str(e))


def run_worker():

    print("Worker started...")

    while True:

        try:
            res = databases.list_documents(
                DATABASE_ID,
                RECORDINGS_COLLECTION_ID
            )

            for r in res["documents"]:
                process(r)

        except Exception as e:
            print("Worker error:", e)

        time.sleep(5)


if __name__ == "__main__":
    run_worker()