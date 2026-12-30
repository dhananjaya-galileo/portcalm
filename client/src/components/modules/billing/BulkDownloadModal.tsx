"use client";

import { useState } from "react";
import { AlertCircle, Download, FileSpreadsheet, FileText, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { ModalPortal } from "@/components/ui/modal-portal";
import { formatBillingMonth } from "@/utils/date-format";
import { downloadBillingReportsZip, type BulkDownloadFormat } from "./billingBulkDownload";

const FORMAT_OPTIONS: { value: BulkDownloadFormat; label: string; Icon: typeof FileText }[] = [
  { value: "pdf", label: "PDF", Icon: FileText },
  { value: "excel", label: "Excel", Icon: FileSpreadsheet },
];

export default function BulkDownloadModal({ onClose }: { onClose: () => void }) {
  const [billingMonth, setBillingMonth] = useState("");
  const [format, setFormat] = useState<BulkDownloadFormat | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = useState<string[]>([]);

  const handleDownload = async () => {
    if (!billingMonth || !format) return;
    setDownloading(true);
    setProgress(null);
    setFailed([]);
    try {
      const result = await downloadBillingReportsZip(billingMonth, format, (done, total) => setProgress({ done, total }));
      if (result.total === 0) {
        toast.error(`No billing reports found for ${formatBillingMonth(billingMonth)}`);
      } else if (result.failed.length > 0) {
        setFailed(result.failed);
      } else {
        toast.success(`Downloaded ${result.total} billing report${result.total > 1 ? "s" : ""}`);
        onClose();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to download billing reports");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <ModalPortal>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 z-50 animate-fadeIn">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
            <div>
              <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <Download size={18} className="text-blue-500" />
                Bulk Download
              </h2>
              <p className="text-sm text-gray-500 mt-0.5">
                Downloads all billing reports for the month as a ZIP, in the same set as the approval tracker.
              </p>
            </div>
            <button
              onClick={onClose}
              disabled={downloading}
              className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 disabled:opacity-40 transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          <div className="px-6 py-5 space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Month and Year</label>
              <input
                type="month"
                value={billingMonth}
                onChange={(e) => setBillingMonth(e.target.value)}
                disabled={downloading}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {billingMonth && (
              <div>
                <p className="block text-sm font-medium text-gray-700 mb-1">Format</p>
                <div className="grid grid-cols-2 gap-3">
                  {FORMAT_OPTIONS.map(({ value, label, Icon }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setFormat(value)}
                      disabled={downloading}
                      aria-pressed={format === value}
                      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors ${
                        format === value
                          ? "border-blue-600 bg-blue-50 text-blue-700"
                          : "border-gray-300 text-gray-600 hover:bg-gray-50"
                      }`}
                    >
                      <Icon size={16} />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {failed.length > 0 && (
              <div className="bg-red-50 border border-red-100 rounded-xl p-4 space-y-2 max-h-48 overflow-auto">
                <p className="text-xs font-semibold text-red-700 flex items-center gap-1">
                  <AlertCircle size={14} /> {failed.length} report{failed.length > 1 ? "s" : ""} could not be added to the ZIP
                </p>
                {failed.map((label) => (
                  <p key={label} className="text-xs text-red-600">{label}</p>
                ))}
              </div>
            )}
          </div>

          <div className="px-6 py-4 border-t border-gray-100 flex gap-3 justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={downloading}
              className="px-4 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
            >
              {failed.length > 0 ? "Close" : "Cancel"}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!billingMonth || !format || downloading}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              <Download size={14} className={downloading ? "animate-pulse" : ""} />
              {!downloading ? "Download" : progress ? `Preparing ${progress.done} of ${progress.total}...` : "Preparing..."}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
