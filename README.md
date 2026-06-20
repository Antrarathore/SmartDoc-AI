# SmartDoc AI - Document Summarization & Question Answering System

SmartDoc AI is a beginner-friendly RAG project. Users upload PDFs, keep a persistent document library, generate short and detailed summaries, and ask questions grounded in the selected document.

## Tech Stack

- Frontend: React, Vite, Tailwind CSS, Axios
- Backend: FastAPI, LangChain text splitters, ChromaDB, Sentence Transformers, PyMuPDF
- AI: Google Gemini API

## Project Structure

```text
backend/
  .env.example
  main.py
  rag_engine.py
  requirements.txt
frontend/
  src/
    App.jsx
    api.js
    index.css
    main.jsx
  index.html
  package-lock.json
  package.json
  postcss.config.js
  tailwind.config.js
.gitignore
README.md
```

## Setup Instructions

1. Create the backend environment file:

```bash
cd backend
copy .env.example .env
```

Add your Gemini key inside `backend/.env`. Optional: keep `GEMINI_MODEL=gemini-2.5-flash`.

2. Install and run the backend:

```bash
py -3.10 -m venv venv
venv\Scripts\activate
python -m pip install -r requirements.txt
python -m uvicorn main:app --reload
```

The backend runs at `http://localhost:8000`.

3. Install and run the frontend in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

The frontend runs at `http://localhost:5173`.

## GitHub Notes

The `.gitignore` file excludes local secrets and generated folders:

- `backend/.env`
- `backend/venv`
- `backend/chroma_store`
- `backend/data`
- `frontend/node_modules`
- `frontend/dist`

Do not commit your real Gemini API key.

## Deployment Notes

One simple deployment setup is:

- Backend: Render or Railway
- Frontend: Vercel or Netlify

Backend deployment settings:

```bash
pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port $PORT
```

Add these backend environment variables on the hosting platform:

```env
GEMINI_API_KEY=your_real_key
GEMINI_MODEL=gemini-2.5-flash
FRONTEND_URL=https://your-frontend-url
```

Frontend deployment settings:

```bash
npm install
npm run build
```

Add this frontend environment variable:

```env
VITE_API_URL=https://your-backend-url
```

## API Endpoints

- `POST /upload` - Uploads and indexes a PDF.
- `GET /documents` - Lists the persistent PDF library.
- `POST /summarize` - Generates map-reduce short and detailed summaries for the selected document.
- `POST /ask` - Answers a document question using retrieved chunks and source previews.

## Notes

- ChromaDB stores vectors in `backend/chroma_store` when the backend is run from the `backend` folder.
- Document metadata is saved in `backend/data/document_library.json`.
- The app supports multiple PDFs, persistent document selection, long-PDF map-reduce summarization, and page/chunk source previews.
- If the first upload is slow, Sentence Transformers may be downloading `all-MiniLM-L6-v2`.
