"use client";

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getMySelfServiceRequests } from "@/api/employee";

export default function EmployeeSelfServiceRequestsPage() {
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    getMySelfServiceRequests()
      .then((res: any) => {
        const items = Array.isArray(res?.data) ? res.data : [];
        setRequests(items);
      })
      .catch((e: unknown) => {
        const msg = e instanceof Error ? e.message : "Failed to load requests";
        setError(msg);
        toast.error("Failed to load requests");
      })
      .finally(() => setLoading(false));
  }, []);

  const relevant = useMemo(() => {
    return (requests ?? [])
      .filter((r) => r?.approval?.status === "PENDING" || r?.approval?.status === "REJECTED")
      .sort(
        (a, b) =>
          new Date(b?.createdAt ?? 0).getTime() - new Date(a?.createdAt ?? 0).getTime(),
      );
  }, [requests]);

  const toTitleCaseWords = (s: string) =>
    s
      .toLowerCase()
      .split("_")
      .filter(Boolean)
      .map((w) => w[0]?.toUpperCase() + w.slice(1))
      .join(" ");

  const renderRequestType = (eventType: string) => {
    if (eventType === "CONTRACT_UPDATE") return "Update Profile";
    if (eventType === "VISA_TRANSFER") return "Upload Documents";
    return eventType ?? "Self-service request";
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Employee Self Service</h1>
        <p className="text-sm text-slate-600 mt-1">
          Track pending and rejected submissions for your profile and documents.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">My Requests</CardTitle>
          <CardDescription>
            Whatever you edit (documents / profile) will go for approval automatically.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="flex items-center gap-3 py-10 justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
              <span className="text-sm text-slate-600">Loading requests…</span>
            </div>
          ) : error ? (
            <p className="text-sm text-red-600">{error}</p>
          ) : relevant.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                No pending or rejected requests
              </p>
              <p className="text-xs text-slate-500 mt-1">
                When you submit documents or update your profile, it will show here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {relevant.map((r) => {
                const status = r?.approval?.status as "PENDING" | "REJECTED" | undefined;
                const pendingRole =
                  r?.approval?.pendingAt?.role?.displayName ??
                  r?.approval?.pendingAt?.role?.name;
                const eventType = String(r?.eventType ?? "");

                const rejectedTx = (r?.approval?.transactions ?? [])
                  .slice()
                  .reverse()
                  .find((t: any) => t?.action === "REJECTED" || t?.comment);

                const submittedDocuments =
                  Array.isArray(r?.staged?.documents) && eventType === "VISA_TRANSFER"
                    ? r.staged.documents
                    : [];

                const submittedPayload = r?.staged?.payload;

                return (
                  <div
                    key={r?.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {renderRequestType(eventType)}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Submitted{" "}
                          {r?.createdAt
                            ? new Date(r.createdAt).toLocaleDateString(undefined, {
                                dateStyle: "medium",
                              })
                            : "—"}
                        </p>
                      </div>

                      {status === "REJECTED" ? (
                        <Badge className="bg-red-50 text-red-700 border-red-200">
                          Rejected
                        </Badge>
                      ) : (
                        <Badge className="bg-blue-50 text-blue-700 border-blue-200">
                          Pending
                        </Badge>
                      )}
                    </div>

                    {status === "PENDING" && pendingRole && (
                      <p className="text-sm text-slate-700">
                        Waiting for {pendingRole}
                      </p>
                    )}

                    {eventType === "VISA_TRANSFER" && (
                      <div className="space-y-1">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Submitted documents
                        </p>
                        <p className="text-sm text-slate-700">
                          {submittedDocuments.length > 0
                            ? submittedDocuments
                                .map((d: any) =>
                                  d?.documentType
                                    ? toTitleCaseWords(String(d.documentType))
                                    : null,
                                )
                                .filter(Boolean)
                                .slice(0, 6)
                                .join(", ") +
                              (submittedDocuments.length > 6 ? "…" : "")
                            : "—"}
                        </p>
                      </div>
                    )}

                    {eventType === "CONTRACT_UPDATE" && (
                      <div className="space-y-1">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Submitted fields
                        </p>
                        <p className="text-sm text-slate-700">
                          {submittedPayload && typeof submittedPayload === "object"
                            ? `${Object.keys(submittedPayload)
                                .slice(0, 6)
                                .join(", ")}${
                                Object.keys(submittedPayload).length > 6 ? "…" : ""
                              }`
                            : "—"}
                        </p>
                      </div>
                    )}

                    {status === "REJECTED" && (
                      <div className="space-y-1">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Rejection comment
                        </p>
                        <p className="text-sm text-red-700">
                          {(() => {
                            const raw = rejectedTx?.comment;
                            const text =
                              raw === null || raw === undefined
                                ? ""
                                : String(raw);
                            return text.trim() ? text : "No comment provided.";
                          })()}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

