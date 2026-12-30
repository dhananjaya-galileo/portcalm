"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import {
  getAcknowledgmentByToken,
  recordAcknowledgmentByToken,
} from "@/api/induction";
import { Button } from "@/components/ui/button";

export default function InductionSelfAcknowledgmentPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<{
    employeeName: string;
    employeeNo: string | null;
    inductionType: string;
    completionDate: string | null;
    acknowledgmentStatus: string;
    acknowledgedAt: string | null;
  } | null>(null);

  useEffect(() => {
    if (!token) return;
    getAcknowledgmentByToken(token)
      .then((res) => {
        if (!res?.success) {
          setError(res?.message || "Invalid or expired acknowledgment link.");
        } else {
          setDetails(res.data);
        }
      })
      .catch(() => setError("Failed to load acknowledgment details."))
      .finally(() => setLoading(false));
  }, [token]);

  const handleAcknowledge = async () => {
    if (!token) return;
    setSubmitting(true);
    try {
      const res = await recordAcknowledgmentByToken(token);
      if (res?.success) {
        setDetails((prev) =>
          prev
            ? {
                ...prev,
                acknowledgmentStatus: "ACKNOWLEDGED",
                acknowledgedAt: new Date().toISOString(),
              }
            : prev,
        );
      } else {
        setError(res?.message || "Could not record acknowledgment.");
      }
    } catch {
      setError("Could not record acknowledgment.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-5">
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
          </div>
        ) : error ? (
          <div className="text-center space-y-2">
            <h1 className="text-lg font-bold text-slate-900">Link Unavailable</h1>
            <p className="text-sm text-slate-500">{error}</p>
          </div>
        ) : details ? (
          <>
            <div className="space-y-1">
              <h1 className="text-xl font-bold text-slate-900">
                Induction Completion Acknowledgment
              </h1>
              <p className="text-sm text-slate-500">
                Please confirm that you have attended and completed your induction session.
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4 text-sm space-y-1.5">
              <div>
                <span className="text-slate-500">Employee:</span>{" "}
                <span className="font-semibold text-slate-900">{details.employeeName}</span>
              </div>
              {details.employeeNo && (
                <div>
                  <span className="text-slate-500">Employee No:</span>{" "}
                  <span className="font-medium text-slate-800">{details.employeeNo}</span>
                </div>
              )}
              <div>
                <span className="text-slate-500">Induction Type:</span>{" "}
                <span className="font-medium text-slate-800">
                  {details.inductionType === "NEW_JOINER" ? "New Joiner" : "Annual Refresher"}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Completed On:</span>{" "}
                <span className="font-medium text-slate-800">
                  {details.completionDate
                    ? new Date(details.completionDate).toLocaleDateString()
                    : "—"}
                </span>
              </div>
            </div>

            {details.acknowledgmentStatus === "ACKNOWLEDGED" ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <span>
                  Acknowledged
                  {details.acknowledgedAt
                    ? ` on ${new Date(details.acknowledgedAt).toLocaleDateString()}`
                    : ""}
                  . Thank you!
                </span>
              </div>
            ) : (
              <Button
                className="w-full"
                disabled={submitting}
                onClick={handleAcknowledge}
              >
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Acknowledge Induction Completion
              </Button>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
