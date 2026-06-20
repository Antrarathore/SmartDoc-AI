"""
RAG engine for SmartDoc AI.

This file keeps the project beginner-friendly while supporting real portfolio
features:
1. Multiple PDFs are stored in a persistent document library.
2. Chunks are embedded with Sentence Transformers and saved in ChromaDB.
3. Long PDFs are summarized with a simple map-reduce workflow.
4. Answers include page, chunk, relevance score, and readable source previews.
"""

import json
import os
import uuid
from datetime import datetime
from pathlib import Path
from typing import Dict, List

import chromadb
import fitz
import requests
from chromadb.config import Settings
from dotenv import load_dotenv
from fastapi import HTTPException
from langchain_text_splitters import RecursiveCharacterTextSplitter
from sentence_transformers import SentenceTransformer


load_dotenv()

# Keep downloaded embedding model files inside the backend folder for portability.
os.environ.setdefault("HF_HOME", str(Path("model_cache").resolve()))
os.environ.setdefault("SENTENCE_TRANSFORMERS_HOME", str(Path("model_cache").resolve()))
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")


def disable_broken_local_proxy():
    """Remove broken localhost proxy values that block model/API downloads."""

    for key in ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy"]:
        value = os.getenv(key, "")
        if "127.0.0.1:9" in value or "localhost:9" in value:
            os.environ.pop(key, None)


disable_broken_local_proxy()


class RagEngine:
    """Small multi-document RAG engine used by the FastAPI endpoints."""

    def __init__(self):
        # Gemini 2.5 Flash worked with the user's free-tier key during setup.
        self.gemini_model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
        self.data_dir = Path("data")
        self.data_dir.mkdir(exist_ok=True)
        self.library_path = self.data_dir / "document_library.json"

        self.embedder = SentenceTransformer("all-MiniLM-L6-v2")
        self.client = chromadb.PersistentClient(
            path="./chroma_store",
            settings=Settings(anonymized_telemetry=False),
        )
        self.collection = self.client.get_or_create_collection(name="smartdoc_chunks")

    def _load_library(self) -> List[Dict]:
        """Read document metadata from disk."""

        if not self.library_path.exists():
            return []
        return json.loads(self.library_path.read_text(encoding="utf-8"))

    def _save_library(self, documents: List[Dict]):
        """Save document metadata so the library survives backend restarts."""

        self.library_path.write_text(
            json.dumps(documents, indent=2),
            encoding="utf-8",
        )

    def list_documents(self) -> List[Dict]:
        """Return uploaded documents newest first for the frontend library."""

        return sorted(
            self._load_library(),
            key=lambda item: item.get("uploaded_at", ""),
            reverse=True,
        )

    def _get_document(self, document_id: str | None) -> Dict:
        """Find one document, or choose the newest one when no id is provided."""

        documents = self.list_documents()
        if not documents:
            raise HTTPException(status_code=400, detail="Upload a PDF first.")

        if not document_id:
            return documents[0]

        for document in documents:
            if document["id"] == document_id:
                return document

        raise HTTPException(status_code=404, detail="Document not found.")

    def _require_api_key(self):
        """Give a clear error when the Gemini key is missing."""

        if not (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")):
            raise HTTPException(
                status_code=500,
                detail="Gemini API key missing. Add GEMINI_API_KEY to backend/.env.",
            )

    def _call_gemini(self, prompt: str) -> str:
        """Call Gemini through REST and return the response text."""

        self._require_api_key()
        api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.gemini_model}:generateContent"
        )
        payload = {"contents": [{"parts": [{"text": prompt}]}]}

        # trust_env=False avoids broken local proxy variables on some Windows PCs.
        session = requests.Session()
        session.trust_env = False

        try:
            response = session.post(
                url,
                params={"key": api_key},
                json=payload,
                timeout=90,
            )
            response.raise_for_status()
            data = response.json()
            return data["candidates"][0]["content"]["parts"][0]["text"].strip()
        except requests.exceptions.HTTPError as exc:
            detail = response.text[:500] if "response" in locals() else str(exc)
            raise HTTPException(
                status_code=502,
                detail=f"Gemini API error. Check API key/model. Details: {detail}",
            ) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=502,
                detail=f"Gemini request failed. Details: {str(exc)}",
            ) from exc

    def _document_chunks(self, document_id: str) -> Dict:
        """Fetch all chunks for one document from ChromaDB."""

        chunks = self.collection.get(
            where={"document_id": document_id},
            include=["documents", "metadatas"],
        )
        if not chunks.get("documents"):
            raise HTTPException(status_code=404, detail="No chunks found for document.")
        return chunks

    def load_pdf(self, pdf_bytes: bytes, filename: str):
        """Extract PDF text, split pages into chunks, and persist vectors."""

        try:
            pdf = fitz.open(stream=pdf_bytes, filetype="pdf")
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Could not read PDF.") from exc

        pages = []
        for page_index, page in enumerate(pdf, start=1):
            text = page.get_text("text").strip()
            if text:
                pages.append({"page": page_index, "text": text})

        if not pages:
            raise HTTPException(status_code=400, detail="No readable text found in PDF.")

        document_id = str(uuid.uuid4())
        splitter = RecursiveCharacterTextSplitter(
            chunk_size=900,
            chunk_overlap=150,
            separators=["\n\n", "\n", ".", " ", ""],
        )

        chunk_texts: List[str] = []
        metadatas: List[Dict] = []
        ids: List[str] = []

        for page in pages:
            page_chunks = splitter.split_text(page["text"])
            for chunk_number, chunk in enumerate(page_chunks, start=1):
                chunk_texts.append(chunk)
                metadatas.append(
                    {
                        "document_id": document_id,
                        "document": filename,
                        "page": page["page"],
                        "chunk": chunk_number,
                    }
                )
                ids.append(f"{document_id}-{page['page']}-{chunk_number}")

        embeddings = self.embedder.encode(chunk_texts).tolist()
        self.collection.add(
            ids=ids,
            documents=chunk_texts,
            embeddings=embeddings,
            metadatas=metadatas,
        )

        document = {
            "id": document_id,
            "name": filename,
            "pages": len(pages),
            "chunks": len(chunk_texts),
            "uploaded_at": datetime.now().isoformat(timespec="seconds"),
        }
        documents = self._load_library()
        documents.append(document)
        self._save_library(documents)

        return {
            "message": "PDF uploaded and indexed successfully.",
            "document": filename,
            "document_id": document_id,
            "pages": len(pages),
            "chunks": len(chunk_texts),
        }

    def generate_summary(self, document_id: str | None = None):
        """Generate summaries for the selected document using map-reduce."""

        document = self._get_document(document_id)
        chunks = self._document_chunks(document["id"])
        texts = chunks["documents"]

        # Map step: summarize small batches so long PDFs do not exceed model limits.
        batch_summaries = []
        for start in range(0, len(texts), 6):
            batch_text = "\n\n".join(texts[start : start + 6])
            prompt = f"""
Summarize this part of a PDF document in 6-8 precise bullet points.
Keep names, dates, numbers, skills, and conclusions.

Document part:
{batch_text}
"""
            batch_summaries.append(self._call_gemini(prompt))

        # Reduce step: combine part summaries into final short and detailed summary.
        combined = "\n\n".join(batch_summaries)
        final_prompt = f"""
You are SmartDoc AI. Create a final summary from these part summaries.

Return exactly this format:
Short Summary:
Write 5 concise bullet points.

Detailed Summary:
Write 5-8 clear paragraphs covering the whole document.

Part summaries:
{combined}
"""
        raw_text = self._call_gemini(final_prompt)
        short_summary, detailed_summary = self._split_summary(raw_text)

        return {
            "document_id": document["id"],
            "document": document["name"],
            "short_summary": short_summary,
            "detailed_summary": detailed_summary,
        }

    def _split_summary(self, raw_text: str):
        """Separate Gemini output into short and detailed summary sections."""

        marker = "Detailed Summary:"
        if marker in raw_text:
            short_part, detailed_part = raw_text.split(marker, 1)
            short_part = short_part.replace("Short Summary:", "").strip()
            return short_part, detailed_part.strip()
        return raw_text, "Detailed summary was included in the response above."

    def answer_question(self, question: str, document_id: str | None = None):
        """Answer using only chunks from the selected document."""

        document = self._get_document(document_id)
        question_embedding = self.embedder.encode([question]).tolist()[0]
        results = self.collection.query(
            query_embeddings=[question_embedding],
            n_results=5,
            where={"document_id": document["id"]},
            include=["documents", "metadatas", "distances"],
        )

        documents = results.get("documents", [[]])[0]
        metadatas = results.get("metadatas", [[]])[0]
        distances = results.get("distances", [[]])[0]

        context_blocks = []
        sources = []
        for index, (chunk_text, metadata, distance) in enumerate(
            zip(documents, metadatas, distances),
            start=1,
        ):
            relevance = round(max(0, 1 - float(distance)), 3)
            source_label = f"Page {metadata['page']}, Chunk {metadata['chunk']}"
            context_blocks.append(f"[Source {index}: {source_label}]\n{chunk_text}")
            sources.append(
                {
                    "page": metadata["page"],
                    "chunk": metadata["chunk"],
                    "relevance": relevance,
                    "preview": chunk_text[:500],
                }
            )

        prompt = f"""
You are SmartDoc AI, a careful document question-answering assistant.
Answer only from the context below. If the answer is not present, say:
"I could not find that information in the selected document."

Document name: {document["name"]}

Context:
{chr(10).join(context_blocks)}

Question: {question}

Answer clearly. Mention page numbers when useful.
"""
        answer = self._call_gemini(prompt)
        return {
            "document_id": document["id"],
            "document": document["name"],
            "answer": answer,
            "sources": sources,
        }
