import { useState, useCallback, useEffect } from "react";
import type { DocState, DocTypeId } from "./types";
import { DOCUMENT_TYPES, DOC_ORDER } from "./documentDefinitions";
import { runOcr, isSupportedFile, isPdf } from "./ocr";
import { decodePdf417 } from "./pdf417";
import { validateAllFields, computeStatus } from "./validation";
import { SummaryCard } from "./components/SummaryCard";
import { ReadinessIndicator } from "./components/ReadinessIndicator";
import { Sidebar } from "./components/Sidebar";
import { UploadArea } from "./components/UploadArea";
import { ResultsPanel } from "./components/ResultsPanel";

function createInitialDocState(id: DocTypeId): DocState {
  return {
    docType: DOCUMENT_TYPES[id],
    fileName: null,
    filePreviewUrl: null,
    fileSize: null,
    status: "not_uploaded",
    ocrText: null,
    ocrProgress: 0,
    fieldResults: [],
    uploadedAt: null,
    error: null,
  };
}

function createInitialStates(): Record<DocTypeId, DocState> {
  return {
    i94: createInitialDocState("i94"),
    drivers_license: createInitialDocState("drivers_license"),
    green_card: createInitialDocState("green_card"),
  };
}

export default function App() {
  const [docStates, setDocStates] = useState<Record<DocTypeId, DocState>>(createInitialStates);
  const [selectedId, setSelectedId] = useState<DocTypeId>("i94");

  // Revoke object URLs on unmount to avoid memory leaks.
  useEffect(() => {
    const urls = Object.values(docStates).map((d) => d.filePreviewUrl).filter(Boolean) as string[];
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateDocState = useCallback((id: DocTypeId, patch: Partial<DocState>) => {
    setDocStates((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  }, []);

  const handleFileSelected = useCallback(
    async (file: File) => {
      const id = selectedId;

      if (!isSupportedFile(file)) {
        updateDocState(id, {
          error: "Unsupported file or size. Please upload an image (PNG, JPG) or PDF file up to 10 MB.",
        });
        return;
      }

      // Revoke any existing preview URL.
      const prevUrl = docStates[id].filePreviewUrl;
      if (prevUrl) URL.revokeObjectURL(prevUrl);

      const previewUrl = isPdf(file) ? null : URL.createObjectURL(file);

      updateDocState(id, {
        fileName: file.name,
        fileSize: file.size,
        filePreviewUrl: previewUrl,
        status: "processing",
        ocrProgress: 0,
        ocrText: null,
        fieldResults: [],
        uploadedAt: new Date().toISOString(),
        error: null,
      });

      try {
        const [ocrText, barcodeText] = await Promise.all([
          runOcr(file, (progress) => {
            updateDocState(id, { ocrProgress: progress });
          }),
          id === "drivers_license" ? decodePdf417(file) : Promise.resolve(null),
        ]);

        const extractedText = [ocrText, barcodeText].filter(Boolean).join("\n");
        const docType = DOCUMENT_TYPES[id];
        const fieldResults = validateAllFields(docType, extractedText);
        const status = computeStatus(fieldResults);

        updateDocState(id, {
          ocrText: extractedText,
          fieldResults,
          status,
          ocrProgress: 100,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Document analysis failed.";
        updateDocState(id, {
          status: "not_uploaded",
          ocrProgress: 0,
          error: `Document analysis failed: ${message}`,
        });
      }
    },
    [selectedId, docStates, updateDocState]
  );

  const handleClear = useCallback(() => {
    const id = selectedId;
    const prevUrl = docStates[id].filePreviewUrl;
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    updateDocState(id, {
      fileName: null,
      filePreviewUrl: null,
      fileSize: null,
      status: "not_uploaded",
      ocrText: null,
      ocrProgress: 0,
      fieldResults: [],
      uploadedAt: null,
      error: null,
    });
  }, [selectedId, docStates, updateDocState]);

  const selectedDoc = docStates[selectedId];
  const docStatesArray = DOC_ORDER.map((id) => docStates[id]);

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center">
                <svg
                  className="w-6 h-6 text-white"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.721 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.72 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.721 1.946 3.42 3.42 0 000 4.438 3.42 3.42 0 00-.721 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.721 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.721 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.721-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.721-1.946 3.42 3.42 0 013.138-3.138z"
                  />
                </svg>
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900">Document Validation Dashboard</h1>
                <p className="text-xs text-slate-500">
                  Format & completeness checking for immigration documents
                </p>
              </div>
            </div>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              {new Date().toLocaleDateString("en-US", {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Summary cards */}
        <section>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 mb-3">
            Summary
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {docStatesArray.map((doc) => (
              <SummaryCard
                key={doc.docType.id}
                docState={doc}
                onClick={() => setSelectedId(doc.docType.id)}
                isSelected={doc.docType.id === selectedId}
              />
            ))}
          </div>
        </section>

        {/* Readiness indicator */}
        <ReadinessIndicator docStates={docStatesArray} />

        {/* Main work area: sidebar + upload/preview + results */}
        <div className="flex flex-col md:flex-row gap-4">
          <Sidebar
            docStates={docStates}
            docOrder={DOC_ORDER}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />

          <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
            {/* Upload & Preview */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-800">
                  {selectedDoc.docType.label}
                </h2>
                {selectedDoc.uploadedAt && (
                  <span className="text-xs text-slate-400">
                    Uploaded {new Date(selectedDoc.uploadedAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                )}
              </div>
              <UploadArea
                docType={selectedDoc.docType}
                onFileSelected={handleFileSelected}
                fileName={selectedDoc.fileName}
                filePreviewUrl={selectedDoc.filePreviewUrl}
                fileSize={selectedDoc.fileSize}
                isProcessing={selectedDoc.status === "processing"}
                ocrProgress={selectedDoc.ocrProgress}
                error={selectedDoc.error}
                onClear={handleClear}
              />
            </div>

            {/* Results Panel */}
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-800">Validation Results</h2>
              <ResultsPanel
                docType={selectedDoc.docType}
                fieldResults={selectedDoc.fieldResults}
                ocrText={selectedDoc.ocrText}
                hasFile={!!selectedDoc.fileName}
                isProcessing={selectedDoc.status === "processing"}
              />
            </div>
          </div>
        </div>

        {/* Disclaimer */}
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4">
          <div className="flex items-start gap-3">
            <svg
              className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
            <div>
              <p className="text-sm font-semibold text-amber-900">Important Disclaimer</p>
              <p className="text-sm text-amber-800 mt-1">
                This tool performs a <strong>format and completeness check only</strong>. It uses
                client-side OCR to extract text from your uploaded document and checks whether
                expected fields appear present and correctly formatted. This is{" "}
                <strong>not a legal or government verification</strong> of document authenticity,
                validity, or immigration status. No data is transmitted to any government agency.
                OCR results may be inaccurate depending on image quality, document layout, and
                scanning conditions.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <p className="text-xs text-slate-500 text-center">
            Document Validation Dashboard — Format & Completeness Check Only · Not a Government
            Verification Tool
          </p>
        </div>
      </footer>
    </div>
  );
}
