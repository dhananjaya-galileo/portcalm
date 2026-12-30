"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Banknote,
  BookOpen,
  Download,
  FileCheck,
  FileText,
  GraduationCap,
  Home,
  Loader2,
  Upload,
  Users,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  getDependents,
  uploadCandidateDocuments,
  uploadEntryVisaEmbassyStamp,
  getCandidateDocuments,
  getCandidateByEmail,
  CANDIDATE_DOC_TYPES,
  viewCandidateFile,
  downloadCandidateFile,
  updateCandidateProfilePhoto
} from "@/api/candidates";
import { Button } from "@/components/ui/button";
import { policeClearanceLabel } from "@/utils/document-display";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Dependent = {
  id: string;
  relationWithCandidate: string;
  passportFullName: string | null;
  passportNumber: string | null;
};

type CandidateData = {
  id: string;
  fullName?: string;
  nameWithInitials?: string;
  email?: string;
  contactNumber?: string;
  employeeId?: string;
  employeeNo?: string;
  positionAppliedFor?: string;
  divisionCode?: string;
  subdivisionCode?: string;
  nationality?: string;
  employmentType?: string;
  commencementDate?: string;
  permanentAddress?: string;
  designation?: { id: string; title: string };
  isExpat?: boolean;
  entryType?: string;
  offerStatus?: string;
  [key: string]: unknown;
};

type DocumentItem = {
  id: string;
  documentType?: string;
  fileName?: string;
  fileSize?: number;
  fileUrl?: string | null;
  fileKey?: string;
  uploadedAt?: string;
  isApproved?: boolean;
  isRejected?: boolean;
  approvedBy?: string | null;
  approvedByRole?: string | null;
};

const DOC_SECTIONS = [
  { key: CANDIDATE_DOC_TYPES.BANK_DETAILS, label: "Bank Details", icon: Banknote },
  { key: CANDIDATE_DOC_TYPES.ADDRESS_PROOF, label: "Address Proof", icon: Home },
  { key: CANDIDATE_DOC_TYPES.POLICE_CLEARANCE, label: policeClearanceLabel(false), icon: FileCheck },
  { key: CANDIDATE_DOC_TYPES.BIRTH_CERTIFICATE, label: "Birth Certificate", icon: FileText },
  { key: CANDIDATE_DOC_TYPES.EDUCATION_CERTIFICATE, label: "Education Certificate (GCE O/L, GCE A/L & other)", icon: GraduationCap },
  { key: CANDIDATE_DOC_TYPES.GRAMASEVAKA, label: "Gramasevaka Report", icon: BookOpen },
  { key: CANDIDATE_DOC_TYPES.OTHER_DOCUMENTS, label: "Other Documents", icon: FileText },
] as const;

const RELATION_LABEL: Record<string, string> = {
  SPOUSE: "Spouse",
  CHILDREN: "Child",
  DEPENDENT: "Dependent",
};

const DOC_TYPE_LABEL: Record<string, string> = {
  PASSPORT: "Passport",
  "PASSPORT-PAGES": "Passport Pages",
  "PROFILE-PHOTO": "Profile Photo",
  "POL-CLEAR": "Police Clearance",
  "POL-CLEAR-SPOUSE": "Police Clearance (Spouse)",
  "POL-CLEAR-CHILD": "Police Clearance (Child)",
  "POL-CLEAR-DEP": "Police Clearance (Dependent)",
  NIC: "NIC",
  "BIO-DATA": "Bio Data",
  CV: "CV",
  "BIRTH-CERT": "Birth Certificate",
  AFFIDAVIT: "Affidavit",
  "MARRIAGE-CERT": "Marriage Certificate",
  "INVITE-LETTER": "Invitation Letter",
  "RECOM-LETTER": "Recommendation Letter",
  "VISA-PROC-CON": "Visa Processing Contract",
  "OFFER-EXPAT": "Offer Letter (Expat)",
  "PCEC-COVER-LETTER": "PCEC Cover Letter",
  "LE-COVER-LETTER": "LE Cover Letter",
  "LE-PAYMENT-SLIP": "LE Payment Slip",
  ENTRY_VISA_EMBASSY_STAMP: "Entry Visa Embassy Stamp",
  bankDetails: "Bank Details",
  addressProof: "Address Proof",
  policeClearance: "Police Clearance",
  otherDocuments: "Other Documents",
  birthCertificate: "Birth Certificate",
  educationCertificate: "Education Certificate",
  gramasevaka: "Gramasevaka Report",
  EC: "Education Certificate",
  "GRAMA-REPORT": "Gramasevaka Report",
};

const ATTESTED_NOTE =
  "Please obtain the attested Police Clearance from the Sri Lankan Embassy in your country.";

function formatDocType(type: string | undefined, isExpat = false): string {
  if (!type) return "Document";
  const label = DOC_TYPE_LABEL[type] ?? type.replace(/-/g, " ").replace(/_/g, " ");
  return isExpat && (type.startsWith("POL-CLEAR") || type === "policeClearance")
    ? label.replace(/^Police Clearance/, policeClearanceLabel(true))
    : label;
}

const ACCEPT_TYPES = ".pdf,application/pdf";

function formatFileSize(bytes: number | undefined): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function CandidateDocumentsPage() {
  const [candidate, setCandidate] = useState<CandidateData | null>(null);
  const [dependents, setDependents] = useState<Dependent[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [files, setFiles] = useState<Record<string, File>>({});
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [embassyFiles, setEmbassyFiles] = useState<Record<string, File>>({});
  const [embassyUploading, setEmbassyUploading] = useState(false);

  const [editingDocumentId, setEditingDocumentId] = useState<string | null>(null);
  const [editingProfilePhoto, setEditingProfilePhoto] = useState(false);
  const [showAttestNote, setShowAttestNote] = useState(false);
  const attestNoteSeen = useRef(false);
  const pendingPoliceInput = useRef<HTMLInputElement | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [candRes, depsRes] = await Promise.all([
        getCandidateByEmail(),
        getDependents(),
      ]);
      if (candRes?.success && candRes?.data) {
        const c = candRes.data as CandidateData;
        setCandidate(c);
        if (c.id) {
          const docsRes = await getCandidateDocuments(c.id);
          if (docsRes?.success && docsRes?.data?.documents) {
            setDocuments(docsRes.data.documents);
          } else {
            setDocuments([]);
          }
        }
      } else {
        setCandidate(null);
        setDocuments([]);
      }
      if (depsRes?.success && Array.isArray(depsRes?.data?.dependents)) {
        setDependents(depsRes.data.dependents);
      } else {
        setDependents([]);
      }
    } catch (err) {
      console.error("Failed to load data:", err);
      toast.error("Failed to load your details");
      setCandidate(null);
      setDocuments([]);
      setDependents([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const isExpat = !!candidate?.isExpat;

  // Expat candidates see the attestation note once per visit before the file chooser opens
  // for any Police Clearance upload (own or dependant). OK then opens the chooser.
  const handlePoliceLabelClick = (e: React.MouseEvent<HTMLLabelElement>) => {
    if (!isExpat || attestNoteSeen.current) return;
    e.preventDefault();
    pendingPoliceInput.current = e.currentTarget.querySelector("input[type=file]");
    setShowAttestNote(true);
  };

  const handleAttestNoteOk = () => {
    attestNoteSeen.current = true;
    setShowAttestNote(false);
    const input = pendingPoliceInput.current;
    pendingPoliceInput.current = null;
    if (input) setTimeout(() => input.click(), 0);
  };
  const dependentPcToShow = isExpat ? dependents : [];
  // Local candidates upload Police Clearance only after accepting the offer letter
  const docSectionsToShow = DOC_SECTIONS.filter(
    ({ key }) =>
      key !== CANDIDATE_DOC_TYPES.POLICE_CLEARANCE ||
      isExpat ||
      candidate?.offerStatus === "ACCEPTED",
  );

  const RELATION_TO_EMBASSY_FIELD: Record<string, string> = {
    SPOUSE: "entryVisaEmbassyStamp_SPOUSE",
    CHILDREN: "entryVisaEmbassyStamp_CHILD",
    DEPENDENT: "entryVisaEmbassyStamp_DEPENDENT",
  };

  const handleEmbassyFileChange = (fieldKey: string, file: File | null) => {
    if (file) {
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        toast.error("Only PDF files are allowed");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error(`"${file.name}" exceeds the 5MB size limit`);
        return;
      }
    }
    setEmbassyFiles((prev) => {
      const next = { ...prev };
      if (file) next[fieldKey] = file;
      else delete next[fieldKey];
      return next;
    });
  };

  const handleEmbassyUpload = async () => {
    if (!embassyFiles["entryVisaEmbassyStamp"]) {
      toast.error("Please select your Entry Visa Embassy Stamp file");
      return;
    }
    const missingDependentStamp = dependents.find((dep) => {
      const fieldKey = RELATION_TO_EMBASSY_FIELD[dep.relationWithCandidate?.toUpperCase() ?? ""];
      return fieldKey && !embassyFiles[fieldKey];
    });
    if (missingDependentStamp) {
      toast.error(`Please select Entry Visa Embassy Stamp for ${missingDependentStamp.passportFullName ?? "dependent"}`);
      return;
    }
    setEmbassyUploading(true);
    try {
      const res = await uploadEntryVisaEmbassyStamp(embassyFiles);
      const status = (res as { status?: number })?.status;
      const data = res as { data?: { message?: string }; message?: string };
      if (status && status >= 200 && status < 300) {
        toast.success(data?.data?.message ?? data?.message ?? "Entry Visa Embassy Stamp uploaded successfully");
        setEmbassyFiles({});
        fetchData();
      } else {
        toast.error(
          (data?.data as { message?: string })?.message ?? data?.message ?? "Upload failed"
        );
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setEmbassyUploading(false);
    }
  };

  const handleFileChange = (fieldKey: string, file: File | null) => {
    if (file) {
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        toast.error("Only PDF files are allowed");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error(`"${file.name}" exceeds the 5MB size limit`);
        return;
      }
    }
    setFiles((prev) => {
      const next = { ...prev };
      if (file) next[fieldKey] = file;
      else delete next[fieldKey];
      return next;
    });
  };

  const handleUpload = async () => {
    const entries = Object.entries(files);
    if (entries.length === 0) {
      toast.error("Please select at least one file to upload");
      return;
    }
    setUploading(true);
    try {
      const RELATION_TO_FIELD: Record<string, string> = {
        SPOUSE: CANDIDATE_DOC_TYPES.POLICE_CLEARANCE_SPOUSE,
        CHILDREN: CANDIDATE_DOC_TYPES.POLICE_CLEARANCE_CHILD,
        DEPENDENT: CANDIDATE_DOC_TYPES.POLICE_CLEARANCE_DEPENDENT,
      };

      const fileMap: Record<string, File> = {};
      const bodyFields: Record<string, string> = {};

      if (candidate?.id) bodyFields.candidateId = candidate.id;

      for (const [key, file] of entries) {
        const dep = dependents.find((d) => d.id === key);
        if (dep) {
          // dep.id is the visaImmigrationId — translate to the multer field name
          const fieldName = RELATION_TO_FIELD[dep.relationWithCandidate?.toUpperCase() ?? ""] ?? key;
          fileMap[fieldName] = file;
          // Send visaImmigrationId alongside so the backend can use it directly
          bodyFields[`${fieldName}_visaId`] = dep.id;
        } else {
          fileMap[key] = file;
        }
      }

      const res = await uploadCandidateDocuments(fileMap, bodyFields);
      const status = (res as { status?: number })?.status;
      const data = res as { data?: { message?: string }; message?: string };
      if (status && status >= 200 && status < 300) {
        toast.success(data?.data?.message ?? data?.message ?? "Documents uploaded successfully");
        setFiles({});
        fetchData();
      } else {
        toast.error(
          (data?.data as { message?: string })?.message ?? data?.message ?? "Upload failed"
        );
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleView = async (d: DocumentItem) => {
    if (!d.fileKey) return;
    setViewingId(d.id);
    try {
      const blob = await viewCandidateFile(d.fileKey);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      toast.error("Failed to open file");
    } finally {
      setViewingId(null);
    }
  };

  const handleDownload = async (d: DocumentItem) => {
    if (!d.fileKey) return;
    setDownloadingId(d.id);
    try {
      const blob = await downloadCandidateFile(d.fileKey);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = d.fileName || "document";
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Download started");
    } catch {
      toast.error("Failed to download");
    } finally {
      setDownloadingId(null);
    }
  };


  const handleProfilePhotoChange = async (
  e: React.ChangeEvent<HTMLInputElement>,
) => {
  const file = e.target.files?.[0];

  if (!file || !editingDocumentId) return;

  setEditingProfilePhoto(true);

  try {
    const res = await updateCandidateProfilePhoto(
      editingDocumentId,
      file,
    );

    const status = (res as { status?: number })?.status;

    if (status && status >= 200 && status < 300) {
      toast.success("Profile photo updated successfully");
      fetchData();
    } else {
      toast.error("Failed to update profile photo");
    }
  } catch (err: any) {
  toast.error(
    err?.response?.data?.message ??
      err?.message ??
      "Failed to update profile photo"
  );
}finally {
    setEditingProfilePhoto(false);
    setEditingDocumentId(null);
    e.target.value = "";
  }
};

  const formatDate = (d: string | undefined) =>
    d ? new Date(d).toLocaleDateString(undefined, { dateStyle: "medium" }) : "—";

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-6 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          <p className="text-sm text-gray-600">Loading…</p>
        </div>
      </div>
    );
  }

  const hasAnyFiles = Object.keys(files).length > 0;
  const APPROVAL_GATED_TYPES = new Set(["OFFER-LOCAL", "OFFER-EXPAT", "VISA-PROC-CON", "INVITE-LETTER", "CONTRACT-GEN"]);

  const canEditProfilePhoto = documents.some(
  (doc) =>
    (doc.documentType === "OFFER-LOCAL" ||
      doc.documentType === "OFFER-EXPAT") &&
    doc.isApproved
);

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Documents</h1>
        <p className="text-sm text-gray-600 mt-1">
          View and upload your documents
        </p>
      </div>

      {/* AH Form Download */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <Download className="h-5 w-5 text-gray-600" />
            EPF Form A &amp; H
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Download the Employees&apos; Provident Fund – Employees&apos; Record
            Card (Form A &amp; H)
          </p>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4 p-4 rounded-xl border border-gray-200 bg-gray-50/50">
            <FileText className="h-10 w-10 shrink-0 text-gray-500" />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-gray-900">New AH Form</p>
              <p className="text-xs text-gray-500 mt-0.5">
                Employees&apos; Record Card – Form A &amp; H (PDF)
              </p>
            </div>
            <a href="/ah-form.pdf" download="AH-Form.pdf">
              <Button size="sm" variant="outline" className="gap-2">
                <Download className="h-4 w-4" />
                Download
              </Button>
            </a>
          </div>
        </CardContent>
      </Card>

      {/* Documents - View */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <FileText className="h-5 w-5 text-gray-600" />
            Your Documents
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            View and download your uploaded documents
          </p>
        </CardHeader>
        <CardContent>
          {documents.length === 0 ? (
            <div className="py-12 text-center">
              <FileText className="h-12 w-12 text-gray-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-gray-600">
                No documents on file
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Upload documents below to add them here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {documents
                .filter(
                  (d) =>
                    !APPROVAL_GATED_TYPES.has(d.documentType ?? "") ||
                    d.isApproved,
                )
                .map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center gap-4 p-4 rounded-xl border border-gray-200 bg-gray-50/50 hover:bg-gray-50"
                  >
                    <FileText className="h-10 w-10 shrink-0 text-gray-500" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-gray-900 truncate">
                        {d.documentType === "OFFER-EXPAT" &&
                        d.approvedByRole === "VISA_TEAM_HEAD"
                          ? "Police Clearance Request Letter"
                          : formatDocType(d.documentType, isExpat)}
                      </p>
                      <div className="flex flex-wrap gap-3 mt-1 text-xs text-gray-500">
                        {d.fileName && (
                          <span className="truncate max-w-xs">
                            {d.fileName}
                          </span>
                        )}
                        {d.fileSize != null && (
                          <span>{formatFileSize(d.fileSize)}</span>
                        )}
                        {d.uploadedAt && (
                          <span>Uploaded {formatDate(d.uploadedAt)}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {d.isApproved ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700 border border-emerald-200">
                          <FileCheck className="h-3 w-3" /> Approved
                        </span>
                      ) : d.isRejected ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700 border border-red-200">
                          <X className="h-3 w-3" /> Rejected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-700 border border-amber-200">
                          Pending
                        </span>
                      )}
                      {d.fileKey && (
                        <>
                          {d.documentType === "PROFILE-PHOTO" &&
                            canEditProfilePhoto && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={editingProfilePhoto}
                                onClick={() => {
                                  setEditingDocumentId(d.id);
                                  document
                                    .getElementById("profile-photo-input")
                                    ?.click();
                                }}
                              >
                                {editingProfilePhoto &&
                                editingDocumentId === d.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  "Edit"
                                )}
                              </Button>
                            )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleView(d)}
                            disabled={viewingId === d.id}
                          >
                            {viewingId === d.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              "View"
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDownload(d)}
                            disabled={downloadingId === d.id}
                          >
                            {downloadingId === d.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              "Download"
                            )}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </CardContent>
      </Card>

      <input
        id="profile-photo-input"
        type="file"
        accept=".png,.jpg,.jpeg,image/png,image/jpeg"
        className="hidden"
        onChange={handleProfilePhotoChange}
      />

      {/* Upload section */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <Upload className="h-5 w-5 text-gray-600" />
            Upload Documents
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Add new documents. PDF only, max 5MB per file.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {docSectionsToShow.map(({ key, label, icon: Icon }) => (
            <div
              key={key}
              className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-xl border border-gray-200 bg-gray-50/50"
            >
              <Icon className="h-5 w-5 text-gray-500 shrink-0" />
              <div className="flex-1">
                <p className="font-medium text-gray-900">
                  {key === CANDIDATE_DOC_TYPES.POLICE_CLEARANCE ? policeClearanceLabel(isExpat) : label}
                </p>
                <p className="text-xs text-gray-400 mt-0.5">
                  PDF only · max 5MB
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label
                  onClick={key === CANDIDATE_DOC_TYPES.POLICE_CLEARANCE ? handlePoliceLabelClick : undefined}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 cursor-pointer text-sm"
                >
                  <Upload className="h-4 w-4" />
                  {files[key] ? files[key].name : "Choose file"}
                  <input
                    type="file"
                    className="hidden"
                    accept={ACCEPT_TYPES}
                    onChange={(e) =>
                      handleFileChange(key, e.target.files?.[0] ?? null)
                    }
                  />
                </label>
                {files[key] && (
                  <>
                    <span className="text-xs text-gray-400">
                      {formatFileSize(files[key].size)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleFileChange(key, null)}
                      className="p-1 rounded-full hover:bg-gray-200 text-gray-500 hover:text-red-500 transition"
                      title="Remove file"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
          {dependentPcToShow.map((dep) => {
            const fileKey = dep.id;
            const relationLabel =
              RELATION_LABEL[dep.relationWithCandidate?.toUpperCase() ?? ""] ??
              dep.relationWithCandidate;
            const label = `${policeClearanceLabel(isExpat)} – ${dep.passportFullName ?? "Dependent"} (${relationLabel})`;
            return (
              <div
                key={fileKey}
                className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-xl border border-gray-200 bg-gray-50/50"
              >
                <Users className="h-5 w-5 text-gray-500 shrink-0" />
                <div className="flex-1">
                  <p className="font-medium text-gray-900">{label}</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    PDF only · max 5MB
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label
                    onClick={handlePoliceLabelClick}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 cursor-pointer text-sm"
                  >
                    <Upload className="h-4 w-4" />
                    {files[fileKey] ? files[fileKey].name : "Choose file"}
                    <input
                      type="file"
                      className="hidden"
                      accept={ACCEPT_TYPES}
                      onChange={(e) =>
                        handleFileChange(fileKey, e.target.files?.[0] ?? null)
                      }
                    />
                  </label>
                  {files[fileKey] && (
                    <>
                      <span className="text-xs text-gray-400">
                        {formatFileSize(files[fileKey].size)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleFileChange(fileKey, null)}
                        className="p-1 rounded-full hover:bg-gray-200 text-gray-500 hover:text-red-500 transition"
                        title="Remove file"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
          <div className="flex justify-end pt-2">
            <Button
              onClick={handleUpload}
              disabled={uploading || !hasAnyFiles}
              className="gap-2"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              Upload
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Entry Visa Embassy Stamp upload — only for isExpat + ENTRY_VISA / POEA candidates */}
      {candidate?.isExpat &&
        (candidate?.entryType === "ENTRY_VISA" ||
          candidate?.entryType === "POEA") && (
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <FileCheck className="h-5 w-5 text-gray-600" />
                Entry Visa with Embassy Stamp
              </h2>
              <p className="text-sm text-gray-500 mt-0.5">
                Upload your entry visa with embassy stamp. Available for POEA /
                Entry Visa candidates or Invitation Letter holders. Must be
                uploaded within 30 days of Invitation Letter generation.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Candidate's own file */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-xl border border-gray-200 bg-gray-50/50">
                <FileCheck className="h-5 w-5 text-gray-500 shrink-0" />
                <div className="flex-1">
                  <p className="font-medium text-gray-900">
                    Entry Visa Embassy Stamp
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    PDF only · max 5MB
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 cursor-pointer text-sm">
                    <Upload className="h-4 w-4" />
                    {embassyFiles["entryVisaEmbassyStamp"]
                      ? embassyFiles["entryVisaEmbassyStamp"].name
                      : "Choose file"}
                    <input
                      type="file"
                      className="hidden"
                      accept={ACCEPT_TYPES}
                      onChange={(e) =>
                        handleEmbassyFileChange(
                          "entryVisaEmbassyStamp",
                          e.target.files?.[0] ?? null,
                        )
                      }
                    />
                  </label>
                  {embassyFiles["entryVisaEmbassyStamp"] && (
                    <>
                      <span className="text-xs text-gray-400">
                        {formatFileSize(
                          embassyFiles["entryVisaEmbassyStamp"].size,
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleEmbassyFileChange("entryVisaEmbassyStamp", null)
                        }
                        className="p-1 rounded-full hover:bg-gray-200 text-gray-500 hover:text-red-500 transition"
                        title="Remove file"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Dependent files */}
              {dependents.map((dep) => {
                const fieldKey =
                  RELATION_TO_EMBASSY_FIELD[
                    dep.relationWithCandidate?.toUpperCase() ?? ""
                  ];
                if (!fieldKey) return null;
                const relationLabel =
                  RELATION_LABEL[
                    dep.relationWithCandidate?.toUpperCase() ?? ""
                  ] ?? dep.relationWithCandidate;
                const label = `Entry Visa Embassy Stamp – ${dep.passportFullName ?? "Dependent"} (${relationLabel})`;
                return (
                  <div
                    key={dep.id}
                    className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-xl border border-gray-200 bg-gray-50/50"
                  >
                    <Users className="h-5 w-5 text-gray-500 shrink-0" />
                    <div className="flex-1">
                      <p className="font-medium text-gray-900">{label}</p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        PDF only · max 5MB
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 cursor-pointer text-sm">
                        <Upload className="h-4 w-4" />
                        {embassyFiles[fieldKey]
                          ? embassyFiles[fieldKey].name
                          : "Choose file"}
                        <input
                          type="file"
                          className="hidden"
                          accept={ACCEPT_TYPES}
                          onChange={(e) =>
                            handleEmbassyFileChange(
                              fieldKey,
                              e.target.files?.[0] ?? null,
                            )
                          }
                        />
                      </label>
                      {embassyFiles[fieldKey] && (
                        <>
                          <span className="text-xs text-gray-400">
                            {formatFileSize(embassyFiles[fieldKey].size)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleEmbassyFileChange(fieldKey, null)
                            }
                            className="p-1 rounded-full hover:bg-gray-200 text-gray-500 hover:text-red-500 transition"
                            title="Remove file"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              <div className="flex justify-end pt-2">
                <Button
                  onClick={handleEmbassyUpload}
                  disabled={
                    embassyUploading ||
                    !embassyFiles["entryVisaEmbassyStamp"] ||
                    dependents.some((dep) => {
                      const fk =
                        RELATION_TO_EMBASSY_FIELD[
                          dep.relationWithCandidate?.toUpperCase() ?? ""
                        ];
                      return fk && !embassyFiles[fk];
                    })
                  }
                  className="gap-2"
                >
                  {embassyUploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  Upload Embassy Stamp
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      <AlertDialog open={showAttestNote} onOpenChange={(open) => !open && handleAttestNoteOk()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Attested Police Clearance</AlertDialogTitle>
            <AlertDialogDescription>{ATTESTED_NOTE}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={handleAttestNoteOk}>OK</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
