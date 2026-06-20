// SmartDoc AI single-page interface: upload, summarize, and chat with one PDF.
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  Database,
  FileText,
  Loader2,
  MessageCircle,
  Send,
  Sparkles,
  UploadCloud,
  User,
} from "lucide-react";
import { askQuestion, listDocuments, summarizePdf, uploadPdf } from "./api";

const emptySummary = {
  short_summary: "Upload a PDF and generate a summary to see key points here.",
  detailed_summary: "The detailed summary will appear after SmartDoc AI reads your document.",
};

function App() {
  const fileInputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [uploadInfo, setUploadInfo] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState("");
  const [summary, setSummary] = useState(emptySummary);
  const [messages, setMessages] = useState([
    {
      role: "ai",
      text: "Upload a PDF, then ask me anything about it.",
      sources: [],
    },
  ]);
  const [question, setQuestion] = useState("");
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState({ upload: false, summary: false, chat: false });
  const [error, setError] = useState("");

  const selectedFileName = useMemo(() => file?.name || "No PDF selected", [file]);
  const selectedDocument = useMemo(
    () => documents.find((document) => document.id === selectedDocumentId),
    [documents, selectedDocumentId]
  );

  // Load the persistent document library when the app starts.
  useEffect(() => {
    refreshDocuments();
  }, []);

  const refreshDocuments = async (preferredDocumentId = "") => {
    try {
      const response = await listDocuments();
      const library = response.data.documents || [];
      setDocuments(library);
      setSelectedDocumentId(preferredDocumentId || library[0]?.id || "");
    } catch {
      setDocuments([]);
    }
  };

  // Keeps file selection safe by accepting only PDF files.
  const chooseFile = (incomingFile) => {
    setError("");
    if (!incomingFile) return;
    if (incomingFile.type !== "application/pdf") {
      setError("Please select a valid PDF file.");
      return;
    }
    setFile(incomingFile);
    setUploadInfo(null);
    setSummary(emptySummary);
  };

  const selectDocument = (documentId) => {
    const document = documents.find((item) => item.id === documentId);
    setSelectedDocumentId(documentId);
    setUploadInfo(null);
    setSummary(emptySummary);
    setMessages([
      {
        role: "ai",
        text: document
          ? `Selected ${document.name}. You can generate a summary or ask a question.`
          : "Select a document to begin.",
        sources: [],
      },
    ]);
  };

  const handleUpload = async () => {
    if (!file) {
      setError("Choose a PDF before uploading.");
      return;
    }

    setLoading((current) => ({ ...current, upload: true }));
    setError("");
    try {
      const response = await uploadPdf(file);
      setUploadInfo(response.data);
      //await refreshDocuments(response.data.document_id);
      setMessages([
        {
          role: "ai",
          text: `I indexed ${response.data.document}. You can generate a summary or ask a question now.`,
          sources: [],
        },
      ]);
    } catch (err) {
      setError(err.response?.data?.detail || "Upload failed. Please try another PDF.");
    } finally {
      setLoading((current) => ({ ...current, upload: false }));
    }
  };

  const handleSummarize = async () => {
    if (!selectedDocumentId) {
      setError("Upload or select a PDF before generating a summary.");
      return;
    }

    setLoading((current) => ({ ...current, summary: true }));
    setError("");
    try {
      const response = await summarizePdf(selectedDocumentId);
      setSummary(response.data);
    } catch (err) {
      setError(err.response?.data?.detail || "Could not generate summary.");
    } finally {
      setLoading((current) => ({ ...current, summary: false }));
    }
  };

  const handleAsk = async (event) => {
    event.preventDefault();
    const cleanQuestion = question.trim();
    if (!cleanQuestion) return;
    if (!selectedDocumentId) {
      setError("Upload or select a PDF before asking questions.");
      return;
    }

    setMessages((current) => [...current, { role: "user", text: cleanQuestion, sources: [] }]);
    setQuestion("");
    setLoading((current) => ({ ...current, chat: true }));
    setError("");

    try {
      const response = await askQuestion(cleanQuestion, selectedDocumentId);
      setMessages((current) => [
        ...current,
        {
          role: "ai",
          text: response.data.answer,
          sources: response.data.sources || [],
        },
      ]);
    } catch (err) {
      setError(err.response?.data?.detail || "Could not answer that question.");
    } finally {
      setLoading((current) => ({ ...current, chat: false }));
    }
  };

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(99,102,241,0.28),transparent_34%),linear-gradient(135deg,#0f172a_0%,#111827_55%,#1e1b4b_100%)] px-4 py-6 text-smartText sm:px-6 lg:px-8">
      <section className="mx-auto flex max-w-7xl flex-col gap-6">
        <header className="flex flex-col gap-3 rounded-lg border border-white/10 bg-white/5 p-5 shadow-glow backdrop-blur md:flex-row md:items-center md:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-medium text-smartMuted">
              <Sparkles className="h-4 w-4 text-smartSecondary" />
              AI-powered document summarization and question answering
            </div>
            <h1 className="text-3xl font-bold tracking-normal text-smartText md:text-4xl">
              SmartDoc AI
            </h1>
          </div>
          <div className="rounded-lg border border-white/10 bg-smartCard/80 px-4 py-3 text-sm text-smartMuted">
            Gemini + LangChain + ChromaDB
          </div>
        </header>

        {error && (
          <div className="rounded-lg border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-100">
            {error}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[0.92fr_1.08fr]">
          <section className="flex flex-col gap-6">
            <div className="rounded-lg border border-white/10 bg-smartCard/90 p-5 shadow-glow">
              <div className="mb-4 flex items-center gap-3">
                <div className="rounded-lg bg-smartPrimary/20 p-2 text-smartPrimary">
                  <UploadCloud className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold">Upload PDF</h2>
                  <p className="text-sm text-smartMuted">Drag a document here or browse from your device.</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  chooseFile(event.dataTransfer.files?.[0]);
                }}
                className={`flex min-h-48 w-full flex-col items-center justify-center rounded-lg border border-dashed p-6 text-center transition ${
                  dragging
                    ? "border-smartSecondary bg-smartSecondary/15"
                    : "border-slate-500 bg-slate-950/30 hover:border-smartPrimary hover:bg-smartPrimary/10"
                }`}
              >
                <FileText className="mb-3 h-10 w-10 text-smartSecondary" />
                <span className="text-base font-semibold">{selectedFileName}</span>
                <span className="mt-2 text-sm text-smartMuted">PDF files only</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(event) => chooseFile(event.target.files?.[0])}
              />

              <button
                type="button"
                onClick={handleUpload}
                disabled={loading.upload}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-smartPrimary px-4 py-3 font-semibold text-white transition hover:bg-smartSecondary disabled:cursor-not-allowed disabled:opacity-70"
              >
                {loading.upload ? <Loader2 className="h-5 w-5 animate-spin" /> : <UploadCloud className="h-5 w-5" />}
                Upload and Index
              </button>

              {uploadInfo && (
                <div className="mt-4 grid grid-cols-3 gap-3 text-center text-sm">
                  <Stat label="Document" value={uploadInfo.document} />
                  <Stat label="Pages" value={uploadInfo.pages} />
                  <Stat label="Chunks" value={uploadInfo.chunks} />
                </div>
              )}
            </div>

            <div className="rounded-lg border border-white/10 bg-smartCard/90 p-5 shadow-glow">
              <div className="mb-4 flex items-center gap-3">
                <div className="rounded-lg bg-smartPrimary/20 p-2 text-smartPrimary">
                  <Database className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold">Document Library</h2>
                  <p className="text-sm text-smartMuted">Saved PDFs remain available after backend restarts.</p>
                </div>
              </div>

              <div className="space-y-3">
                {documents.length === 0 && (
                  <div className="rounded-lg bg-slate-950/35 p-4 text-sm text-smartMuted">
                    No saved documents yet.
                  </div>
                )}
                {documents.map((document) => (
                  <button
                    key={document.id}
                    type="button"
                    onClick={() => selectDocument(document.id)}
                    className={`w-full rounded-lg border p-4 text-left transition ${
                      selectedDocumentId === document.id
                        ? "border-smartSecondary bg-smartSecondary/15"
                        : "border-white/10 bg-slate-950/35 hover:border-smartPrimary/70"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-smartText">{document.name}</div>
                        <div className="mt-1 text-xs text-smartMuted">
                          {document.pages} pages - {document.chunks} chunks
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-white/10 px-2 py-1 text-xs text-smartMuted">
                        {formatDate(document.uploaded_at)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-smartCard/90 p-5 shadow-glow">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-smartSecondary/20 p-2 text-smartSecondary">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold">Summary</h2>
                    <p className="text-sm text-smartMuted">
                      {selectedDocument ? `Selected: ${selectedDocument.name}` : "Choose a saved PDF first."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSummarize}
                  disabled={loading.summary || !selectedDocumentId}
                  className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {loading.summary ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  Generate
                </button>
              </div>

              <SummaryBlock title="Short Summary" text={summary.short_summary} />
              <SummaryBlock title="Detailed Summary" text={summary.detailed_summary} />
            </div>
          </section>

          <section className="flex min-h-[720px] flex-col rounded-lg border border-white/10 bg-smartCard/90 shadow-glow">
            <div className="flex items-center gap-3 border-b border-white/10 p-5">
              <div className="rounded-lg bg-smartPrimary/20 p-2 text-smartPrimary">
                <MessageCircle className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold">Ask Your Document</h2>
                <p className="text-sm text-smartMuted">
                  {selectedDocument ? `Active: ${selectedDocument.name}` : "Select a document to ask questions."}
                </p>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {messages.map((message, index) => (
                <ChatBubble key={`${message.role}-${index}`} message={message} />
              ))}
              {loading.chat && (
                <div className="flex items-center gap-2 text-sm text-smartMuted">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  SmartDoc AI is reading the relevant chunks...
                </div>
              )}
            </div>

            <form onSubmit={handleAsk} className="border-t border-white/10 p-4">
              <div className="flex gap-3 rounded-lg bg-slate-950/50 p-2">
                <input
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  placeholder="Ask a question about the uploaded PDF..."
                  disabled={!selectedDocumentId}
                  className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-smartText outline-none placeholder:text-smartMuted"
                />
                <button
                  type="submit"
                  disabled={loading.chat || !selectedDocumentId}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-smartPrimary text-white transition hover:bg-smartSecondary disabled:cursor-not-allowed disabled:opacity-70"
                  aria-label="Send question"
                >
                  <Send className="h-5 w-5" />
                </button>
              </div>
            </form>
          </section>
        </div>
      </section>
    </main>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg bg-slate-950/40 p-3">
      <div className="truncate text-xs text-smartMuted">{label}</div>
      <div className="mt-1 truncate font-semibold text-smartText">{value}</div>
    </div>
  );
}

function formatDate(value) {
  if (!value) return "Saved";
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function SummaryBlock({ title, text }) {
  return (
    <article className="mb-4 rounded-lg bg-slate-950/35 p-4 last:mb-0">
      <h3 className="mb-2 text-sm font-semibold text-smartSecondary">{title}</h3>
      <p className="whitespace-pre-line text-sm leading-6 text-slate-200">{text}</p>
    </article>
  );
}

function ChatBubble({ message }) {
  const isUser = message.role === "user";

  return (
    <div className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}>
      {!isUser && (
        <div className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-smartSecondary/20 text-smartSecondary">
          <Bot className="h-5 w-5" />
        </div>
      )}
      <div
        className={`max-w-[86%] rounded-lg px-4 py-3 text-sm leading-6 ${
          isUser ? "bg-smartPrimary text-white" : "bg-slate-950/45 text-slate-100"
        }`}
      >
        <p className="whitespace-pre-line">{message.text}</p>
        {message.sources?.length > 0 && (
          <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
            {message.sources.map((source, index) => (
              <div
                key={`${source.page}-${source.chunk}-${index}`}
                className="rounded-md bg-white/5 p-3 text-xs text-smartMuted"
              >
                <div className="mb-1 font-semibold text-slate-200">
                  Page {source.page}, Chunk {source.chunk}
                  {typeof source.relevance === "number" ? ` - Relevance ${source.relevance}` : ""}
                </div>
                <div className="leading-5">{source.preview}...</div>
              </div>
            ))}
          </div>
        )}
      </div>
      {isUser && (
        <div className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-smartPrimary/20 text-smartPrimary">
          <User className="h-5 w-5" />
        </div>
      )}
    </div>
  );
}

export default App;
