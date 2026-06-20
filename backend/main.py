"""
FastAPI entry point for SmartDoc AI.

This file keeps the API intentionally small and beginner-friendly:
- /upload accepts one PDF and prepares it for RAG.
- /summarize asks Gemini for short and detailed summaries.
- /ask retrieves useful chunks and asks Gemini to answer from them.
"""

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import os

from rag_engine import RagEngine


app = FastAPI(title="SmartDoc AI API", version="1.0.0")

# Localhost works during development; FRONTEND_URL supports deployed frontends.
allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
if os.getenv("FRONTEND_URL"):
    allowed_origins.append(os.getenv("FRONTEND_URL"))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# The engine manages PDF metadata, Chroma vectors, summaries, and Q&A.
rag_engine = RagEngine()


class AskRequest(BaseModel):
    """Request body used by the /ask endpoint."""

    question: str
    document_id: str | None = None


class SummarizeRequest(BaseModel):
    """Optional document selector used by the /summarize endpoint."""

    document_id: str | None = None


@app.get("/")
def health_check():
    """Small health endpoint so users can confirm the API is running."""

    return {"message": "SmartDoc AI backend is running"}


@app.post("/upload")
async def upload_pdf(file: UploadFile = File(...)):
    """Upload a PDF, extract its text, split it, embed it, and store chunks."""

    if file.content_type != "application/pdf":
        raise HTTPException(status_code=400, detail="Please upload a PDF file.")

    pdf_bytes = await file.read()
    result = rag_engine.load_pdf(pdf_bytes, file.filename or "document.pdf")
    return result


@app.get("/documents")
def list_documents():
    """Return the persistent document library."""

    return {"documents": rag_engine.list_documents()}


@app.post("/summarize")
async def summarize_pdf(payload: SummarizeRequest | None = None):
    """Generate both short and detailed summaries for the uploaded document."""

    document_id = payload.document_id if payload else None
    return rag_engine.generate_summary(document_id)


@app.post("/ask")
async def ask_question(payload: AskRequest):
    """Answer a question using RAG over the uploaded document."""

    if not payload.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    return rag_engine.answer_question(payload.question.strip(), payload.document_id)
