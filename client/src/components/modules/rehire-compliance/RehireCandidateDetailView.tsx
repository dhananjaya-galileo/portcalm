"use client";

import { useEffect, useState } from "react";
import { useBackNavigation } from "@/hooks/useBackNavigation";
import { formatAddress } from "@/utils/address";
import {
  ArrowLeft,
  User,
  Mail,
  Phone,
  FileText,
  Building,
  Calendar,
  Briefcase,
  MapPin,
  Eye,
  Download,
  History,
  Globe,
  Home,
} from "lucide-react";
import toast from "react-hot-toast";
import { downloadFileByKey, viewFileByKey } from "@/utils/download-file";
import {
  getReopenCandidateDetail,
  getReopenCandidateWorkflow,
} from "@/api/rehire-compliance";

interface CandidateDocument {
  id: string;
  documentType: string;
  fileName: string;
  fileKey?: string;
  uploadedAt?: string;
}

interface PreviousEmploymentDocument {
  id: string;
  documentType: string;
  fileName: string;
  fileKey: string;
  uploadedAt?: string;
  fileUrl: string | null;
}

interface CandidateData {
  id: string;
  fullName: string;
  email?: string;
  contactNumber?: string;
  positionAppliedFor?: string;
  designation?: { title?: string } | string;
  divisionCode?: string;
  subdivisionCode?: string;
  commencementDate?: string;
  contractEndDate?: string;
  nationality?: string;
  nicOrPassport?: string;
  isExpat?: boolean;
  candidateType?: string;
  documents?: CandidateDocument[];
  permanentAddress?: string;
  residentialAddress?: string;
  countryOfResidence?: string;
  province?: string;
  previousEmployment?: (Record<string, unknown> & { documents?: PreviousEmploymentDocument[] }) | null;
}

interface WorkflowTimelineItem {
  id: string;
  stepOrder: number;
  role: string;
  action: string;
  comment: string | null;
  actedAt: string;
  actedBy: { id: string; name: string; email: string };
}

const PREVIOUS_EMPLOYMENT_HIDDEN_FIELDS = new Set([
  "id",
  "candidateId",
  "isDeleted",
  "createdAt",
  "updatedAt",
  "documents",
]);

function formatFieldLabel(key: string): string {
  return key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()).trim();
}

function formatFieldValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "N/A";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const d = new Date(value);
    return Number.isNaN(d.getTime())
      ? value
      : d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function formatDate(dateString?: string): string {
  if (!dateString) return "N/A";
  try {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "Invalid Date";
  }
}

function formatDateTime(dateString?: string): string {
  if (!dateString) return "N/A";
  try {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "Invalid Date";
  }
}

type Tab = "personal" | "employment" | "documents" | "timeline" | "previous-employment";

/**
 * Shared candidate detail view for the rehire-compliance reopen chain
 * (GENERAL_HR_MANAGER, GM, HR_MANAGER) — these roles don't have access to
 * /hrbp/*, but per spec are equally authorized to see full previous
 * employment history. Mirrors the HRBP candidate detail page's structure.
 */
export default function RehireCandidateDetailView({
  candidateId,
  backHref,
}: {
  candidateId: string;
  backHref: string;
}) {
  const handleBack = useBackNavigation(backHref);
  const [candidate, setCandidate] = useState<CandidateData | null>(null);
  const [timeline, setTimeline] = useState<WorkflowTimelineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>("personal");

  useEffect(() => {
    setLoading(true);
    Promise.all([getReopenCandidateDetail(candidateId), getReopenCandidateWorkflow(candidateId)])
      .then(([detailRes, workflowRes]) => {
        setCandidate((detailRes?.data as CandidateData) ?? null);
        setTimeline(((workflowRes?.data as any)?.timeline as WorkflowTimelineItem[]) ?? []);
      })
      .catch(() => toast.error("Failed to load candidate details"))
      .finally(() => setLoading(false));
  }, [candidateId]);

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: "personal", label: "Personal Info", icon: <User className="h-4 w-4" /> },
    { key: "employment", label: "Employment Details", icon: <Briefcase className="h-4 w-4" /> },
    { key: "documents", label: "Documents", icon: <FileText className="h-4 w-4" /> },
    { key: "timeline", label: "Timeline", icon: <History className="h-4 w-4" /> },
    ...(candidate?.previousEmployment
      ? [{ key: "previous-employment" as Tab, label: "Previous Employment", icon: <Briefcase className="h-4 w-4" /> }]
      : []),
  ];

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto p-4 md:p-6">
        <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-gray-500">
          Loading candidate details...
        </div>
      </div>
    );
  }

  if (!candidate) {
    return (
      <div className="max-w-5xl mx-auto p-4 md:p-6">
        <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-gray-500">
          Candidate not found.
        </div>
      </div>
    );
  }

  const designationLabel =
    typeof candidate.designation === "string"
      ? candidate.designation
      : candidate.designation?.title || candidate.positionAppliedFor || "N/A";

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
        <div className="flex items-center gap-4">
          <button
            onClick={handleBack}
            className="h-10 w-10 rounded-full hover:bg-gray-100 flex items-center justify-center"
          >
            <ArrowLeft className="h-5 w-5 text-gray-600" />
          </button>
          <div className="h-14 w-14 rounded-full bg-blue-50 flex items-center justify-center">
            <User className="h-7 w-7 text-blue-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{candidate.fullName}</h1>
            <p className="text-gray-600 text-sm mt-1">{designationLabel}</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-1.5 py-2 px-3 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
              activeTab === tab.key ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "personal" && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1">
              <p className="text-sm text-gray-500">Full Name</p>
              <p className="font-medium text-gray-900">{candidate.fullName}</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-gray-500">Email Address</p>
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-gray-400" />
                <p className="font-medium text-gray-900 break-all">{candidate.email || "N/A"}</p>
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-gray-500">Contact Number</p>
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-gray-400" />
                <p className="font-medium text-gray-900">{candidate.contactNumber || "N/A"}</p>
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-gray-500">Nationality</p>
              <p className="font-medium text-gray-900">{candidate.nationality || "N/A"}</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-gray-500">NIC/Passport</p>
              <p className="font-medium text-gray-900">{candidate.nicOrPassport || "N/A"}</p>
            </div>
          </div>

          {(candidate.permanentAddress || candidate.residentialAddress || candidate.countryOfResidence || candidate.province) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-gray-100">
              <div className="space-y-1">
                <p className="text-sm text-gray-500">Permanent Address</p>
                <div className="flex items-start gap-2">
                  <MapPin className="h-4 w-4 text-gray-400 mt-0.5" />
                  <p className="font-medium text-gray-900">{formatAddress(candidate.permanentAddress) || "N/A"}</p>
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-sm text-gray-500">Residential Address</p>
                <div className="flex items-start gap-2">
                  <Home className="h-4 w-4 text-gray-400 mt-0.5" />
                  <p className="font-medium text-gray-900">{formatAddress(candidate.residentialAddress) || "N/A"}</p>
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-sm text-gray-500">Country of Residence</p>
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-gray-400" />
                  <p className="font-medium text-gray-900">{candidate.countryOfResidence || "N/A"}</p>
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-sm text-gray-500">Province</p>
                <p className="font-medium text-gray-900">{candidate.province || "N/A"}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "employment" && (
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1">
              <p className="text-sm text-gray-500">Position</p>
              <p className="font-medium text-gray-900">{designationLabel}</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-gray-500">Division</p>
              <div className="flex items-center gap-2">
                <Building className="h-4 w-4 text-gray-400" />
                <p className="font-medium text-gray-900">{candidate.divisionCode || "N/A"}</p>
              </div>
            </div>
            {candidate.subdivisionCode && (
              <div className="space-y-1">
                <p className="text-sm text-gray-500">Sub Division</p>
                <p className="font-medium text-gray-900">{candidate.subdivisionCode}</p>
              </div>
            )}
            <div className="space-y-1">
              <p className="text-sm text-gray-500">Candidate Type</p>
              <p className="font-medium text-gray-900">{candidate.candidateType || "N/A"}</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-gray-500">Start Date</p>
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-gray-400" />
                <p className="font-medium text-gray-900">{formatDate(candidate.commencementDate)}</p>
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-gray-500">Contract End Date</p>
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-gray-400" />
                <p className="font-medium text-gray-900">{formatDate(candidate.contractEndDate)}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "documents" && (
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          {candidate.documents && candidate.documents.length > 0 ? (
            <div className="space-y-3">
              {candidate.documents.map((doc, index) => (
                <div
                  key={doc.id || index}
                  className="flex items-center justify-between p-3 border border-gray-200 rounded-lg"
                >
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-gray-900">{doc.documentType || `Document ${index + 1}`}</p>
                    {doc.fileName && <p className="text-xs text-gray-500">{doc.fileName}</p>}
                    {doc.uploadedAt && (
                      <p className="text-xs text-gray-400">Uploaded: {formatDateTime(doc.uploadedAt)}</p>
                    )}
                  </div>
                  {doc.fileKey && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => viewFileByKey(doc.fileKey!)}
                        className="inline-flex items-center gap-1 h-8 px-3 text-xs font-medium text-blue-600 border border-blue-200 rounded-lg hover:bg-blue-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                      <button
                        onClick={() => downloadFileByKey(doc.fileKey!, doc.fileName)}
                        className="inline-flex items-center gap-1 h-8 px-3 text-xs font-medium text-green-600 border border-green-200 rounded-lg hover:bg-green-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <FileText className="h-12 w-12 mx-auto text-gray-300 mb-3" />
              <p>No documents uploaded</p>
            </div>
          )}
        </div>
      )}

      {activeTab === "timeline" && (
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          {timeline.length > 0 ? (
            <div className="space-y-4">
              {timeline.map((item) => (
                <div key={item.id} className="flex gap-3">
                  <div
                    className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                      item.action === "APPROVED"
                        ? "bg-green-100 text-green-600"
                        : item.action === "REJECTED"
                          ? "bg-red-100 text-red-600"
                          : item.action === "PENDING"
                            ? "bg-amber-100 text-amber-600"
                            : "bg-blue-100 text-blue-600"
                    }`}
                  >
                    <History className="h-4 w-4" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-900">
                      {item.role} - {item.action}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {item.comment || `Action performed by ${item.actedBy?.name || "Unknown"}`}
                    </p>
                    <p className="text-xs text-gray-400 mt-1">{formatDateTime(item.actedAt)}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <History className="h-12 w-12 mx-auto text-gray-300 mb-3" />
              <p>No activity history available</p>
            </div>
          )}
        </div>
      )}

      {activeTab === "previous-employment" && candidate.previousEmployment && (
        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-1">
              <Briefcase className="h-5 w-5 text-gray-600" />
              <h3 className="text-lg font-semibold text-gray-900">Previous Employment Record</h3>
            </div>
            <p className="text-sm text-gray-500 mb-4">
              Full former-employment record for this rejoining candidate.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.entries(candidate.previousEmployment)
                .filter(([key]) => !PREVIOUS_EMPLOYMENT_HIDDEN_FIELDS.has(key))
                .map(([key, value]) => (
                  <div key={key} className="space-y-1">
                    <p className="text-sm text-gray-500">{formatFieldLabel(key)}</p>
                    <p className="font-medium text-gray-900 break-words">{formatFieldValue(value)}</p>
                  </div>
                ))}
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <FileText className="h-5 w-5 text-gray-600" />
              <h3 className="text-lg font-semibold text-gray-900">Previous Employment Documents</h3>
            </div>
            {candidate.previousEmployment.documents && candidate.previousEmployment.documents.length > 0 ? (
              <div className="space-y-3">
                {candidate.previousEmployment.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between p-3 border border-gray-200 rounded-lg"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-gray-900">{doc.documentType || "Document"}</p>
                      <p className="text-xs text-gray-500">{doc.fileName}</p>
                      {doc.uploadedAt && (
                        <p className="text-xs text-gray-400">Uploaded: {formatDateTime(doc.uploadedAt)}</p>
                      )}
                    </div>
                    {doc.fileUrl && (
                      <button
                        onClick={() => window.open(doc.fileUrl!, "_blank", "noopener,noreferrer")}
                        className="inline-flex items-center gap-1 h-8 px-3 text-xs font-medium text-blue-600 border border-blue-200 rounded-lg hover:bg-blue-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-gray-500">
                <FileText className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                <p>No documents on file for this employee</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
