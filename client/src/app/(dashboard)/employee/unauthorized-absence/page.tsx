"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ShieldAlert, Calendar, Eye, CheckCircle } from "lucide-react";
import {
  getUnauthorizedAbsenceCases,
  getUnauthorizedAbsenceLetterUrl,
} from "@/api/hris/unauthorized-absence";
import { BASE_URL } from "@/api";
import { Button } from "@/components/ui/button";
import { NoticeStage } from "@/lib/unauthorized-absence-status";

const NOTICE_BUTTONS: { stage: NoticeStage; label: string; keyField: string; statusField: string }[] = [
  { stage: "FIRST", label: "First Notice", keyField: "firstNoticeDocumentKey", statusField: "firstNoticeLetterStatus" },
  { stage: "FINAL", label: "Final Warning Notice", keyField: "finalNoticeDocumentKey", statusField: "finalNoticeLetterStatus" },
];

// Employees may only view a letter once GM/authorized officer has actually signed
// it — a document key existing isn't enough, it may still be a draft awaiting approval.
const isViewableByEmployee = (item: any, n: { keyField: string; statusField: string }) =>
  Boolean(item[n.keyField]) && item[n.statusField] === "ISSUED";

export default function EmployeeUnauthorizedAbsencePage() {
  const [cases, setCases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchCases = async () => {
    setLoading(true);
    try {
      const res = await getUnauthorizedAbsenceCases({});
      if (res.success) setCases(res.data);
    } catch (err) {
      console.error("Failed to fetch unauthorized absence cases", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCases();
  }, []);

  const handleViewLetter = async (caseId: string, stage: NoticeStage) => {
    try {
      const res = await getUnauthorizedAbsenceLetterUrl(caseId, stage);
      if (res.success && res.url) {
        window.open(`${BASE_URL}${res.url}`, "_blank");
      } else {
        alert("Could not retrieve the letter URL.");
      }
    } catch (err) {
      console.error("Error viewing letter:", err);
      alert("An error occurred while opening the letter.");
    }
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return "—";
    try {
      return new Date(dateStr).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl text-gray-900 flex items-center gap-3">
          <ShieldAlert className="h-8 w-8 text-rose-600" />
          Unauthorized Absence
        </h1>
        <p className="text-gray-500">Cases recorded against your attendance and any notices issued.</p>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-rose-500" />
            Case History
          </h2>
        </div>

        {loading ? (
          <div className="p-12 space-y-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-20 rounded-xl bg-gray-100 animate-pulse" style={{ animationDelay: `${i * 100}ms` }} />
            ))}
          </div>
        ) : cases.length === 0 ? (
          <div className="py-20 px-6 text-center">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center mb-4">
              <CheckCircle className="h-8 w-8 text-emerald-500" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900">All Clear!</h3>
            <p className="text-gray-500 mt-1 max-w-sm mx-auto">You have no unauthorized absence cases on record.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="bg-gray-50/50 text-gray-500 font-bold text-[11px] tracking-wider">
                  <th className="px-6 py-4">Absence Start</th>
                  <th className="px-6 py-4 text-right">Notices</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {cases.map((item) => {
                  return (
                    <tr key={item.id} className="group hover:bg-gray-50/80 transition-colors">
                      <td className="px-6 py-5 text-gray-700 font-medium">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-gray-400" />
                          {formatDate(item.absenceStartDate)}
                        </div>
                      </td>
                      <td className="px-6 py-5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {NOTICE_BUTTONS.filter((n) => isViewableByEmployee(item, n)).map((n) => (
                            <Button
                              key={n.stage}
                              onClick={() => handleViewLetter(item.id, n.stage)}
                              variant="outline"
                              className="border-gray-200 text-gray-600 hover:bg-gray-50 shadow-sm font-bold text-xs px-4 h-9 rounded-xl gap-2"
                            >
                              <Eye className="h-4 w-4" />
                              {n.label}
                            </Button>
                          ))}
                          {NOTICE_BUTTONS.every((n) => !isViewableByEmployee(item, n)) && (
                            <span className="text-xs text-gray-400 italic">No notices issued</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
