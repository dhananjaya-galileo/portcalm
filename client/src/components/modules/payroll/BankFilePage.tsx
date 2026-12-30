"use client";

import { useCallback, useState } from "react";
import { Download, RefreshCw, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  getBankFilesByCycle,
  generateBankFile,
  PayrollCycle,
  BankFile,
  BankFormat,
} from "@/api/payroll";
import toast from "react-hot-toast";
import { CyclePicker } from "./CyclePicker";

const MONTHS = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];

export default function BankFilePage() {
  const [selectedCycleId, setSelectedCycleId] = useState("");
  const [selectedCycle, setSelectedCycle] = useState<PayrollCycle | null>(null);
  const [bankFiles, setBankFiles] = useState<BankFile[]>([]);
  const [bankName] = useState("");
  const [bankFormat, setBankFormat] = useState<BankFormat>("GENERIC");
  const [generating, setGenerating] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);

  const loadBankFiles = useCallback(async (cycleId: string) => {
    if (!cycleId) return;
    setLoadingFiles(true);
    try {
      const res = await getBankFilesByCycle(cycleId);
      setBankFiles(res?.data || []);
    } catch {
      toast.error("Failed to load bank files");
    } finally {
      setLoadingFiles(false);
    }
  }, []);

  const handleCycleChange = (id: string, cycle: PayrollCycle | undefined) => {
    setSelectedCycleId(id);
    setSelectedCycle(cycle ?? null);
    setBankFiles([]);
    if (id) loadBankFiles(id);
  };

  const handleGenerate = async () => {
    if (!selectedCycleId) return toast.error("Select a payroll cycle first");
    setGenerating(true);
    try {
      const blob = await generateBankFile(selectedCycleId, bankName || undefined, bankFormat);
      // Trigger download
      const url = URL.createObjectURL(blob as Blob);
      const a = document.createElement("a");
      const fileName = selectedCycle
        ? `bank_file_${MONTHS[selectedCycle.month - 1]}_${selectedCycle.year}.xlsx`
        : "bank_file.xlsx";
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Bank file generated and downloaded");
      await loadBankFiles(selectedCycleId);
    } catch (e: any) {
      toast.error(e?.message || "Failed to generate bank file");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Bank File Generation</h1>
          <p className="text-sm text-slate-500 mt-1">
            Generate bank transfer files for approved payroll cycles
          </p>
        </div>
        {selectedCycleId && (
          <Button variant="outline" size="sm" onClick={() => loadBankFiles(selectedCycleId)}>
            <RefreshCw className="h-4 w-4 mr-1" /> Refresh
          </Button>
        )}
      </div>

      {/* Controls */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 mb-6">
        <div className="flex flex-wrap items-end gap-4">
          <CyclePicker
            value={selectedCycleId}
            onChange={handleCycleChange}
            statuses={["APPROVED", "PAID"]}
            cyclePlaceholder="Select approved cycle"
          />

          <div className="flex-1 min-w-[160px] max-w-xs">
            <label className="text-sm font-medium text-slate-700 mb-1 block">
              Format
            </label>
            <SearchableSelect
              options={[
                { value: "GENERIC", label: "Generic EXCEL" },
                { value: "BOC", label: "BOC" },
                { value: "SAMPATH", label: "Sampath Bank" },
                { value: "HNB", label: "HNB" },
                { value: "PEOPLES", label: "People's Bank" },
              ]}
              value={bankFormat}
              onValueChange={(v) => setBankFormat(v as BankFormat)}
              placeholder="Select format"
            />
          </div>

          {/* Bank Name input hidden for now — value defaults to format name on the backend
          <div className="flex-1 min-w-[180px] max-w-xs">
            <label className="text-sm font-medium text-slate-700 mb-1 block">
              Bank Name <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <Input
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="e.g. Commercial Bank"
            />
          </div>
          */}

          <Button
            onClick={handleGenerate}
            disabled={generating || !selectedCycleId}
            className="bg-teal-600 hover:bg-teal-700 text-white"
          >
            <Download className="h-4 w-4 mr-2" />
            {generating ? "Generating…" : "Generate & Download"}
          </Button>
        </div>

        {selectedCycle && (
          <p className="text-xs text-slate-500 mt-3">
            Cycle:{" "}
            <span className="font-medium text-slate-700">
              {MONTHS[selectedCycle.month - 1]} {selectedCycle.year}
              {selectedCycle.startDate && selectedCycle.endDate
                ? ` · ${new Date(selectedCycle.startDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })} → ${new Date(selectedCycle.endDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}`
                : ""}
            </span>{" "}
            — Status:{" "}
            <span className="font-medium text-slate-700">{selectedCycle.status}</span>
          </p>
        )}
      </div>

      {/* Generation History */}
      {selectedCycleId && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-700">Generation History</h3>
          </div>

          {loadingFiles ? (
            <div className="p-8 text-center text-slate-400 text-sm">Loading…</div>
          ) : bankFiles.length === 0 ? (
            <div className="p-10 text-center text-slate-400">
              <FileText className="h-8 w-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm">No bank files generated for this cycle yet.</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase">
                    File Name
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase">
                    Version
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase">
                    Bank
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase">
                    Generated By
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase">
                    Date
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {bankFiles.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-800">{f.fileName}</td>
                    <td className="px-5 py-3 text-slate-600">v{f.fileVersion}</td>
                    <td className="px-5 py-3 text-slate-600">{f.bankName || "—"}</td>
                    <td className="px-5 py-3 text-slate-600 font-mono text-xs">{f.generatedBy}</td>
                    <td className="px-5 py-3 text-slate-500 text-xs">
                      {new Date(f.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {!selectedCycleId && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-12 text-center text-slate-400">
          Select an approved payroll cycle to generate the bank transfer file
        </div>
      )}
    </div>
  );
}
