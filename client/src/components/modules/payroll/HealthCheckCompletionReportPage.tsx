"use client";

import { useEffect, useState } from "react";
import { Eye, Loader2, HeartPulse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  getPayrollSubdivisions,
  exportHealthCheckCompletionReport,
  previewHealthCheckCompletionReport,
  HealthCheckCompletionPreviewRow,
  SubdivisionOption,
} from "@/api/payroll";
import { HrExportDateRangeFilter } from "@/components/modules/hrbp/ui/HrExportDateRangeFilter";
import { downloadBlob } from "@/utils/downloadBlob";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import toast from "react-hot-toast";

type PreviewRow = HealthCheckCompletionPreviewRow;

export default function HealthCheckCompletionReportPage() {
  const [subdivisions, setSubdivisions] = useState<SubdivisionOption[]>([]);
  const [selectedDivisionId, setSelectedDivisionId] = useState("");
  const [selectedSubdivisionCode, setSelectedSubdivisionCode] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<PreviewRow[]>([]);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    getPayrollSubdivisions()
      .then((res) => setSubdivisions(res?.data || []))
      .catch(() => { });
  }, []);

  // Derive unique divisions from loaded subdivisions
  const divisions = Array.from(
    new Map(
      subdivisions
        .filter((s) => s.division)
        .map((s) => [s.divisionId, { id: s.divisionId, companyName: s.division!.companyName }]),
    ).values(),
  );

  const filteredSubdivisions = selectedDivisionId
    ? subdivisions.filter((s) => s.divisionId === selectedDivisionId)
    : [];

  const handleDivisionChange = (divId: string) => {
    setSelectedDivisionId(divId);
    setSelectedSubdivisionCode("");
  };

  const handleGenerate = async () => {
    if (!selectedDivisionId) return toast.error("Select a division first");
    if (!selectedSubdivisionCode) return toast.error("Select a sub division first");

    setLoading(true);
    try {
      const blob = await exportHealthCheckCompletionReport({
        subdivisionCode: selectedSubdivisionCode,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      downloadBlob(
        blob,
        `Health_Check_Completion_${selectedSubdivisionCode}_${new Date().toISOString().slice(0, 10)}.xlsx`,
      );
    } catch (e: any) {
      toast.error(e?.message || "Failed to generate report");
    } finally {
      setLoading(false);
    }
  };

  const handleView = async () => {
    if (!selectedDivisionId) return toast.error("Select a division first");
    if (!selectedSubdivisionCode) return toast.error("Select a sub division first");

    setPreviewLoading(true);
    setShowPreview(false);
    try {
      const result = await previewHealthCheckCompletionReport({
        subdivisionCode: selectedSubdivisionCode,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      setPreviewData(result?.data || []);
      setShowPreview(true);
    } catch (e: any) {
      toast.error(e?.message || "Failed to load preview");
    } finally {
      setPreviewLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800">Health Check Completion Report</h1>
        <p className="text-sm text-slate-500 mt-1">
          Export expat employees&apos; health check appointment status, sub-division wise
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 max-w-3xl">
        <div className="mb-4">
          <HrExportDateRangeFilter
            fromDate={fromDate}
            toDate={toDate}
            onFromDateChange={setFromDate}
            onToDateChange={setToDate}
          />
        </div>

        <div className="flex flex-wrap gap-4 items-end">
          <div className="flex-1 min-w-[200px] max-w-xs">
            <label className="text-sm font-medium text-slate-700 mb-1 block">Division</label>
            <SearchableSelect
              options={divisions.map((d) => ({ value: d.id, label: d.companyName }))}
              value={selectedDivisionId}
              onValueChange={handleDivisionChange}
              placeholder="Select division"
            />
          </div>

          <div className="flex-1 min-w-[200px] max-w-xs">
            <label className="text-sm font-medium text-slate-700 mb-1 block">Sub Division</label>
            <SearchableSelect
              options={filteredSubdivisions.map((s) => ({ value: s.lobCode, label: s.lobName }))}
              value={selectedSubdivisionCode}
              onValueChange={setSelectedSubdivisionCode}
              placeholder={selectedDivisionId ? "Select sub division" : "Select division first"}
              disabled={!selectedDivisionId}
            />
          </div>

          <Button
            onClick={handleGenerate}
            disabled={loading || !selectedDivisionId || !selectedSubdivisionCode}
            className="bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 min-w-[160px] justify-center shrink-0"
          >
            <HeartPulse className="h-4 w-4 mr-2 shrink-0" />
            {loading ? "Generating…" : "Generate Report"}
          </Button>

          <Button
            onClick={handleView}
            disabled={!selectedDivisionId || !selectedSubdivisionCode}
            variant="outline"
            className="border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-60 shrink-0"
          >
            {previewLoading ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Eye className="h-4 w-4 mr-2" />
            )}
            View
          </Button>
        </div>
      </div>

      {showPreview && (
        <div className="mt-6 bg-white rounded-xl border border-slate-200 shadow-sm p-4 max-w-5xl">
          <h2 className="text-lg font-semibold text-slate-800 mb-3">
            Preview — {previewData.length} row(s)
          </h2>
          {previewData.length === 0 ? (
            <p className="text-sm text-slate-500">No data found for the selected filters.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Subdivision</TableHead>
                    <TableHead>Employee No</TableHead>
                    <TableHead>Full Name</TableHead>
                    <TableHead>NIC/Passport</TableHead>
                    <TableHead>Completion Date</TableHead>
                    <TableHead>Time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previewData.map((row, idx) => (
                    <TableRow key={idx}>
                      <TableCell>{row.subdivision}</TableCell>
                      <TableCell>{row.employeeNo}</TableCell>
                      <TableCell>{row.fullName}</TableCell>
                      <TableCell>{row.nicOrPassport}</TableCell>
                      <TableCell>{row.appointmentDate}</TableCell>
                      <TableCell>{row.appointmentTime}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableCaption>
                  Showing {previewData.length} row(s)
                </TableCaption>
              </Table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}