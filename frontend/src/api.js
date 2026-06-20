// Axios client used by the whole frontend to call the FastAPI backend.
import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:8000",
});

export const uploadPdf = (file) => {
  const formData = new FormData();
  formData.append("file", file);
  return api.post("/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
};

export const listDocuments = () => api.get("/documents");

export const summarizePdf = (documentId) => api.post("/summarize", { document_id: documentId });

export const askQuestion = (question, documentId) =>
  api.post("/ask", { question, document_id: documentId });

export default api;
