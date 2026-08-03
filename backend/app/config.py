import os
from dotenv import load_dotenv

load_dotenv()


# -----------------------------
# Appwrite
# -----------------------------

APPWRITE_ENDPOINT = os.getenv("APPWRITE_ENDPOINT")
APPWRITE_PROJECT_ID = os.getenv("APPWRITE_PROJECT_ID")
APPWRITE_API_KEY = os.getenv("APPWRITE_API_KEY")

DATABASE_ID = os.getenv("DATABASE_ID")
RECORDINGS_COLLECTION_ID = os.getenv("RECORDINGS_COLLECTION_ID")
BUCKET_ID = os.getenv("BUCKET_ID")


# -----------------------------
# Whisper
# -----------------------------

WHISPER_MODEL = os.getenv("WHISPER_MODEL", "small")
WHISPER_DEVICE = os.getenv("WHISPER_DEVICE", "cpu")
WHISPER_COMPUTE_TYPE = os.getenv("WHISPER_COMPUTE_TYPE", "int8")