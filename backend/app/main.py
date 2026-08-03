from fastapi import FastAPI
from app.routes import router

app = FastAPI(title="CognifyAI Backend")

app.include_router(router)


@app.get("/")
def home():
    return {
        "status": "running",
        "message": "CognifyAI Backend Live 🚀"
    }