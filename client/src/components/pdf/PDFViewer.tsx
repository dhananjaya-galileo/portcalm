"use client";

import { useState, useRef, useEffect, useCallback } from "react";

interface Redaction {
  id: string;
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

const PRESET_COLORS = [
  { label: "Black", value: "#000000" },
  { label: "Navy", value: "#1e3a5f" },
  { label: "Dark Green", value: "#14532d" },
  { label: "Dark Red", value: "#7f1d1d" },
  { label: "Purple", value: "#3b0764" },
];

function hexToRgbFraction(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace("#", "");
  return {
    r: parseInt(h.slice(0, 2), 16) / 255,
    g: parseInt(h.slice(2, 4), 16) / 255,
    b: parseInt(h.slice(4, 6), 16) / 255,
  };
}

function PDFPage({
  pdfDoc,
  pageIndex,
  redactions,
  redactionColor,
  onAdd,
  onRemove,
  onReady,
}: {
  pdfDoc: any;
  pageIndex: number;
  redactions: Redaction[];
  redactionColor: string;
  onAdd: (r: Omit<Redaction, "id">) => void;
  onRemove: (id: string) => void;
  onReady: (pageIndex: number, scale: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [dragCurrent, setDragCurrent] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [rendered, setRendered] = useState(false);
  const scaleRef = useRef(1.5);

  useEffect(() => {
    let renderTask: { cancel: () => void; promise: Promise<void> } | null =
      null;
    let active = true;

    (async () => {
      try {
        const page = await pdfDoc.getPage(pageIndex + 1);
        if (!active) return;

        const scale = 1.5;
        scaleRef.current = scale;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas || !active) return;

        canvas.width = viewport.width;
        canvas.height = viewport.height;

        const canvasContext = canvas.getContext("2d")!;
        renderTask = page.render({ canvasContext, viewport });
        await renderTask!.promise;

        if (active) {
          setRendered(true);
          onReady(pageIndex, scale);
        }
      } catch (err: any) {
        // RenderingCancelledException is expected on cleanup — ignore it
        if (active && err?.name !== "RenderingCancelledException") {
          console.error("PDF page render error:", err);
          setRendered(true); // show empty page rather than infinite spinner
        }
      }
    })();

    return () => {
      active = false;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageIndex, onReady]);

  // Get position relative to canvas in canvas-pixel coordinates
  const getCanvasPos = (
    e: React.MouseEvent | MouseEvent,
  ): { x: number; y: number } => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const rx = canvas.width / rect.width;
    const ry = canvas.height / rect.height;
    return {
      x: Math.max(0, Math.min(canvas.width, (e.clientX - rect.left) * rx)),
      y: Math.max(0, Math.min(canvas.height, (e.clientY - rect.top) * ry)),
    };
  };

  // Display ratio: CSS pixels per canvas pixel
  const getDisplayRatio = (): number => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0) return 1;
    const rect = canvas.getBoundingClientRect();
    return rect.width > 0 ? rect.width / canvas.width : 1;
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const pos = getCanvasPos(e);
    setDragStart(pos);
    setDragCurrent(pos);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragStart) return;
    setDragCurrent(getCanvasPos(e));
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (!dragStart) return;
    const pos = getCanvasPos(e);
    const x = Math.min(dragStart.x, pos.x);
    const y = Math.min(dragStart.y, pos.y);
    const width = Math.abs(pos.x - dragStart.x);
    const height = Math.abs(pos.y - dragStart.y);
    if (width > 5 && height > 5) {
      onAdd({ pageIndex, x, y, width, height, color: redactionColor });
    }
    setDragStart(null);
    setDragCurrent(null);
  };

  const handleMouseLeave = () => {
    setDragStart(null);
    setDragCurrent(null);
  };

  const ratio = getDisplayRatio();

  const dragRect =
    dragStart && dragCurrent
      ? {
          x: Math.min(dragStart.x, dragCurrent.x) * ratio,
          y: Math.min(dragStart.y, dragCurrent.y) * ratio,
          w: Math.abs(dragCurrent.x - dragStart.x) * ratio,
          h: Math.abs(dragCurrent.y - dragStart.y) * ratio,
        }
      : null;

  return (
    <div
      className="relative mb-6 shadow-xl rounded overflow-hidden select-none"
      ref={containerRef}
    >
      {/* Page number badge */}
      <div className="absolute top-2 left-2 z-10 bg-black/50 text-white text-xs px-2 py-0.5 rounded pointer-events-none">
        Page {pageIndex + 1}
      </div>

      <canvas ref={canvasRef} style={{ display: "block", maxWidth: "100%" }} />

      {/* Interaction overlay — only active after page renders */}
      {rendered && (
        <div
          className="absolute inset-0 cursor-crosshair"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
        >
          {/* Existing redactions */}
          {redactions.map((r) => (
            <div
              key={r.id}
              style={{
                position: "absolute",
                left: r.x * ratio,
                top: r.y * ratio,
                width: r.width * ratio,
                height: r.height * ratio,
                backgroundColor: r.color,
                cursor: "pointer",
              }}
              title="Click to remove"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onRemove(r.id);
              }}
            />
          ))}

          {/* Live drag preview */}
          {dragRect && (
            <div
              style={{
                position: "absolute",
                left: dragRect.x,
                top: dragRect.y,
                width: dragRect.w,
                height: dragRect.h,
                backgroundColor: redactionColor + "66",
                border: "2px dashed rgba(255,255,255,0.85)",
                pointerEvents: "none",
              }}
            />
          )}
        </div>
      )}

      {/* Loading state */}
      {!rendered && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-100">
          <span className="text-sm text-gray-400 animate-pulse">
            Rendering…
          </span>
        </div>
      )}
    </div>
  );
}

export default function PDFViewer({ file, onSave }: { file: File; onSave?: (blob: Blob) => Promise<void> }) {
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState(0);
  const [redactions, setRedactions] = useState<Redaction[]>([]);
  const [scales, setScales] = useState<Record<number, number>>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [redactionColor, setRedactionColor] = useState("#000000");

  useEffect(() => {
    if (!file) return;
    let active = true;

    setError(null);
    setPdfDoc(null);
    setNumPages(0);
    setRedactions([]);
    setScales({});

    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");

        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const bytes = await file.arrayBuffer();

        const doc = await pdfjs.getDocument({ data: bytes }).promise;

        if (!active) {
          doc.destroy();
          return;
        }

        setPdfDoc(doc);
        setNumPages(doc.numPages);
      } catch (err: any) {
        if (active) setError(err?.message ?? "Failed to load PDF");
      }
    })();

    // Only flip the flag; if doc loaded before this cleanup runs it's already
    // safely in state and PDFPage is using it — don't destroy it here.
    return () => {
      active = false;
    };
  }, [file]);

  const handleAdd = useCallback((r: Omit<Redaction, "id">) => {
    setRedactions((prev) => [
      ...prev,
      { ...r, id: Math.random().toString(36).slice(2) },
    ]);
  }, []);

  const handleRemove = useCallback((id: string) => {
    setRedactions((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const handleReady = useCallback((pageIndex: number, scale: number) => {
    setScales((prev) => ({ ...prev, [pageIndex]: scale }));
  }, []);

  const buildRedactedPdf = async (): Promise<Blob> => {
    const { PDFDocument, rgb } = await import("pdf-lib");
    const bytes = await file.arrayBuffer();
    const doc = await PDFDocument.load(bytes);
    const pages = doc.getPages();
    for (const r of redactions) {
      const page = pages[r.pageIndex];
      const { height: ph } = page.getSize();
      const s = scales[r.pageIndex] ?? 1.5;
      const { r: fr, g: fg, b: fb } = hexToRgbFraction(r.color);
      page.drawRectangle({
        x: r.x / s,
        y: ph - (r.y + r.height) / s,
        width: r.width / s,
        height: r.height / s,
        color: rgb(fr, fg, fb),
      });
    }
    const out = await doc.save();
    return new Blob([out.buffer as ArrayBuffer], { type: "application/pdf" });
  };

  const handleDownload = async () => {
    if (!file) return;
    setIsGenerating(true);
    try {
      const blob = await buildRedactedPdf();
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement("a"), {
        href: url,
        download: file.name.replace(/\.pdf$/i, "_redacted.pdf"),
      });
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      alert("Error generating redacted PDF.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSave = async () => {
    if (!file || !onSave) return;
    setIsGenerating(true);
    try {
      const blob = await buildRedactedPdf();
      await onSave(blob);
    } catch (err) {
      console.error(err);
      alert("Error saving PDF.");
    } finally {
      setIsGenerating(false);
    }
  };

  if (error) {
    return (
      <div className="flex items-center justify-center py-20 text-red-500">
        <p>Error: {error}</p>
      </div>
    );
  }

  if (!pdfDoc) {
    return (
      <div className="flex items-center justify-center py-20 text-gray-400">
        <p className="animate-pulse">Loading PDF…</p>
      </div>
    );
  }

  return (
    <div>
      {/* Toolbar */}
      <div className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-gray-200 px-4 py-2.5 flex items-center gap-3 flex-wrap">
        <p className="text-sm text-gray-500 hidden sm:block">
          <span className="font-medium text-gray-700">Drag</span> to redact ·{" "}
          <span className="font-medium text-gray-700">Click</span> a redaction
          to remove
        </p>

        {/* Color picker */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-gray-500 hidden sm:block">Color:</span>
          {PRESET_COLORS.map((c) => (
            <button
              key={c.value}
              title={c.label}
              onClick={() => setRedactionColor(c.value)}
              className="w-5 h-5 rounded-full transition-transform hover:scale-110"
              aria-label={c.label}
              aria-pressed={redactionColor === c.value}
              style={{
                backgroundColor: c.value,
                outline:
                  redactionColor === c.value
                    ? "2px solid #6366f1"
                    : "2px solid transparent",
                outlineOffset: "2px",
              }}
            />
          ))}
          {/* Custom color input */}
          <label
            className="w-5 h-5 rounded-full border-2 border-gray-300 overflow-hidden cursor-pointer hover:scale-110 transition-transform"
            title="Custom color"
            style={{
              outline:
                !PRESET_COLORS.some((c) => c.value === redactionColor)
                  ? "2px solid #6366f1"
                  : "2px solid transparent",
              outlineOffset: "2px",
            }}
          >
            <input
              type="color"
              value={redactionColor}
              onChange={(e) => setRedactionColor(e.target.value)}
              className="opacity-0 w-full h-full cursor-pointer"
            />
          </label>
          <span
            className="w-5 h-5 rounded-full border border-gray-200 pointer-events-none"
            style={{ backgroundColor: redactionColor }}
          />
        </div>

        <div className="ml-auto flex items-center gap-2 flex-wrap">
          <span className="text-sm text-gray-500">
            {numPages} page{numPages !== 1 ? "s" : ""} · {redactions.length}{" "}
            redaction
            {redactions.length !== 1 ? "s" : ""}
          </span>
          {redactions.length > 0 && (
            <button
              onClick={() => setRedactions([])}
              className="text-sm px-3 py-1.5 rounded border border-red-200 text-red-600 hover:bg-red-50 transition-colors"
            >
              Clear All
            </button>
          )}
          {onSave ? (
            <button
              onClick={handleSave}
              disabled={isGenerating}
              className="text-sm px-4 py-1.5 rounded bg-emerald-700 text-white hover:bg-emerald-600 disabled:opacity-50 transition-colors"
            >
              {isGenerating ? "Saving…" : "Save"}
            </button>
          ) : (
            <button
              onClick={handleDownload}
              disabled={isGenerating}
              className="text-sm px-4 py-1.5 rounded bg-gray-900 text-white hover:bg-gray-700 disabled:opacity-50 transition-colors"
            >
              {isGenerating ? "Generating…" : "Download Redacted PDF"}
            </button>
          )}
        </div>
      </div>

      {/* Pages */}
      <div className="bg-gray-300 py-8 px-4 flex flex-col items-center overflow-x-auto">
        {Array.from({ length: numPages }, (_, i) => (
          <PDFPage
            key={i}
            pdfDoc={pdfDoc}
            pageIndex={i}
            redactions={redactions.filter((r) => r.pageIndex === i)}
            redactionColor={redactionColor}
            onAdd={handleAdd}
            onRemove={handleRemove}
            onReady={handleReady}
          />
        ))}
      </div>
    </div>
  );
}
