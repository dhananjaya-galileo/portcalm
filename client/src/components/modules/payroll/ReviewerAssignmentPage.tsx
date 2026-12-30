"use client";

import { useEffect, useRef, useState } from "react";
import { UserCheck, RefreshCw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  getPayrollSubdivisions,
  assignReviewer,
  getReviewerAssignment,
  listPayrollReviewers,
  SubdivisionOption,
  ReviewerAssignment,
} from "@/api/payroll";
import toast from "react-hot-toast";

export default function ReviewerAssignmentPage() {
  const [subdivisions, setSubdivisions] = useState<SubdivisionOption[]>([]);
  const [selectedSub, setSelectedSub] = useState("");
  const [reviewers, setReviewers] = useState<{ id: string; name: string; email: string }[]>([]);
  const [selectedReviewer, setSelectedReviewer] = useState("");
  const [currentAssignment, setCurrentAssignment] = useState<ReviewerAssignment | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getPayrollSubdivisions()
      .then((res) => setSubdivisions(res?.data || []))
      .catch(() => {});

    listPayrollReviewers()
      .then((res) => setReviewers(res?.data || []))
      .catch(() => {});
  }, []);

  const handleSubChange = async (code: string) => {
    setSelectedSub(code);
    setCurrentAssignment(null);
    setSelectedReviewer("");
    setLoading(true);
    formRef.current?.scrollIntoView({ behavior: "smooth" });
    try {
      const res = await getReviewerAssignment(code);
      if (res?.data) {
        setCurrentAssignment(res.data);
        setSelectedReviewer(res.data.reviewerId);
      }
    } catch {
      // no assignment yet
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!selectedSub || !selectedReviewer) {
      toast.error("Select a subdivision and a reviewer");
      return;
    }
    setSaving(true);
    try {
      const res = await assignReviewer(selectedSub, selectedReviewer);
      setCurrentAssignment(res.data);
      toast.success("Reviewer assigned successfully");
    } catch (e: any) {
      toast.error(e?.message || "Failed to assign reviewer");
    } finally {
      setSaving(false);
    }
  };

  const reviewerName = (id: string) =>
    reviewers.find((r) => r.id === id)?.name || id;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="mb-6 flex items-center gap-3">
        <UserCheck className="h-6 w-6 text-blue-600" />
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reviewer Assignments</h1>
          <p className="text-sm text-slate-500">Assign an Analyst to each subdivision</p>
        </div>
      </div>

      <div ref={formRef} className="max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Subdivision</label>
            <SearchableSelect
              options={subdivisions.map((s) => ({ value: s.lobCode, label: s.lobName }))}
              value={selectedSub}
              onValueChange={handleSubChange}
              placeholder="Select subdivision"
            />
          </div>

          {loading && (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <RefreshCw className="h-4 w-4 animate-spin" /> Loading current assignment…
            </div>
          )}

          {currentAssignment && !loading && (
            <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
              <span className="font-medium">Current reviewer:</span>{" "}
              {currentAssignment.reviewer?.name || reviewerName(currentAssignment.reviewerId)}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Assign Reviewer
            </label>
            <SearchableSelect
              options={reviewers.map((r) => ({ value: r.id, label: `${r.name} (${r.email})` }))}
              value={selectedReviewer}
              onValueChange={setSelectedReviewer}
              placeholder="Select reviewer"
              disabled={!selectedSub}
            />
          </div>

          <Button
            onClick={handleSave}
            disabled={saving || !selectedSub || !selectedReviewer}
            className="w-full"
          >
            {saving ? (
              <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            {saving ? "Saving…" : "Save Assignment"}
          </Button>
        </div>
      </div>

      {/* All subdivisions summary */}
      {subdivisions.length > 0 && (
        <div className="mt-8">
          <h2 className="mb-3 text-base font-semibold text-slate-800">All Subdivisions</h2>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-left">Subdivision</th>
                  <th className="px-4 py-3 text-left">Code</th>
                  <th className="px-4 py-3 text-left">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subdivisions.map((s) => (
                  <tr key={s.lobCode} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-800">{s.lobName}</td>
                    <td className="px-4 py-3 text-slate-500">{s.lobCode}</td>
                    <td className="px-4 py-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleSubChange(s.lobCode)}
                      >
                        Manage
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
