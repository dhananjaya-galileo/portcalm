"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  FileText,
  Loader2,
  Download,
  Eye,
  Search,
  PenLine,
  FileCheck,
  User,
  FileSignature,
  Upload,
  X,
  ClipboardList,
  AlertTriangle,
  Send,
} from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useVisaBasePath } from "@/contexts/VisaBasePathContext";
import { slugify } from "@/utils/slug-id";
import toast from "react-hot-toast";
import { ModalPortal } from "@/components/ui/modal-portal";
import {
  getCandidatesWithoutPoliceClearance,
  generatePoliceClearanceOfferLetter,
  signPoliceClearanceOfferLetter,
  requestPoliceClearanceCorrection,
  getDocumentViewBlob,
  getDocumentDownloadBlob,
} from "@/api/visa-head";
import {
  listUserDocuments,
  getUserDocumentViewUrl,
  type UserDocument,
} from "@/api/user-documents";

export type PoliceClearanceCandidate = {
  id: string;
  employeeId: string | null;
  employeeNo: string | null;
  fullName: string;
  nameWithInitials: string;
  email: string;
  positionAppliedFor: string;
  designation?: { id: string; title: string };
  candidateHasPoliceClearance: boolean;
  isOfferLetterSent: boolean;
  offerLetterFileKey?: string | null;
  pendingStepRole?: string | null;
  dependents: Array<{
    relation: string;
    fullName: string | null;
    passportNumber: string | null;
    hasPoliceClearance: boolean;
  }>;
};

const PENDING_ROLE_LABELS: Record<string, string> = {
  ONBOARDING_REVIEWER: "Onboarding Reviewer",
  ONBOARDING_APPROVER: "Onboarding Approver",
  // Police clearance is worked from the Team Head's page regardless of which
  // onboarding-workflow step the candidate is technically sitting at.
  POEA_VISA_PROCESSOR: "Visa Team Head",
  VISA_REVIEWER: "Visa Team Head",
  VISA_APPROVER: "Visa Approver",
  VISA_TEAM_HEAD: "Visa Team Head",
  DIVISION_HEAD: "Division Head",
  DIVISION_ER: "Division ER",
};

const formatPendingRole = (role?: string | null): string => {
  if (!role) return "—";
  return (
    PENDING_ROLE_LABELS[role] ??
    role
      .toLowerCase()
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ")
  );
};

interface PoliceClearancePageProps {
  /** When true, hides Generate and Sign – super admin can only view data. */
  readOnly?: boolean;
}

export default function PoliceClearancePage({
  readOnly = false,
}: PoliceClearancePageProps = {}) {
  const router = useRouter();
  const basePath = useVisaBasePath();
  const [candidates, setCandidates] = useState<PoliceClearanceCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState("");
  const [designation, setDesignation] = useState("");
  const [offerLetterStatus, setOfferLetterStatus] = useState<
    "pending" | "approved" | "all"
  >("pending");
  const [actioningId, setActioningId] = useState<string | null>(null);
  const [signModalOpen, setSignModalOpen] = useState(false);
  const [signCandidateId, setSignCandidateId] = useState<string | null>(null);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [signLoading, setSignLoading] = useState(false);
  const [profileSignUrl, setProfileSignUrl] = useState<string | null>(null);
  const [profileSignLoading, setProfileSignLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [correctionModalOpen, setCorrectionModalOpen] = useState(false);
  const [correctionCandidateId, setCorrectionCandidateId] = useState<
    string | null
  >(null);
  const [correctionComment, setCorrectionComment] = useState("");
  const [correctionLoading, setCorrectionLoading] = useState(false);

  // Fetch profile signature when sign modal opens
  useEffect(() => {
    if (!signModalOpen) return;
    setProfileSignLoading(true);
    setProfileSignUrl(null);
    listUserDocuments()
      .then(
        async (res: {
          success?: boolean;
          data?: UserDocument[];
          documents?: UserDocument[];
        }) => {
          const list = Array.isArray(res?.data)
            ? res.data
            : Array.isArray(res?.documents)
              ? res.documents
              : [];
          const first = list[0];
          const urlFromList =
            first?.fileUrl ??
            (first as { signedUrl?: string; url?: string })?.signedUrl ??
            (first as { signedUrl?: string; url?: string })?.url;
          if (urlFromList) {
            setProfileSignUrl(urlFromList);
            return;
          }
          if (first?.id) {
            try {
              const url = await getUserDocumentViewUrl(first.id);
              setProfileSignUrl(url);
            } catch {
              setProfileSignUrl(null);
            }
          } else {
            setProfileSignUrl(null);
          }
        },
      )
      .catch(() => setProfileSignUrl(null))
      .finally(() => setProfileSignLoading(false));
  }, [signModalOpen]);

  /** Track documentKey for candidates who generated but not yet signed (no DB record yet) */
  const [generatedKeys, setGeneratedKeys] = useState<Record<string, string>>(
    {},
  );

  const fetchCandidates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getCandidatesWithoutPoliceClearance({
        page,
        limit,
        search: search.trim() || undefined,
        designation: designation.trim() || undefined,
        offerLetterStatus,
      });
      const data = res?.data ?? res;
      const items = data?.items ?? [];
      setCandidates(Array.isArray(items) ? items : []);
      setTotalCount(data?.totalCount ?? 0);
      setTotalPages(data?.totalPages ?? 1);
    } catch (err) {
      console.error("Failed to fetch police clearance candidates:", err);
      toast.error("Failed to load candidates");
      setCandidates([]);
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, designation, offerLetterStatus]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  const getOfferLetterKey = (c: PoliceClearanceCandidate): string | null => {
    if (c.offerLetterFileKey) return c.offerLetterFileKey;
    return generatedKeys[c.id] ?? null;
  };

  const hasOfferLetter = (c: PoliceClearanceCandidate): boolean => {
    return !!getOfferLetterKey(c);
  };

  const handleGenerate = async (candidateId: string) => {
    setActioningId(candidateId);
    try {
      const res = await generatePoliceClearanceOfferLetter(candidateId);
      const data = (res as { data?: { documentKey?: string } })?.data;
      const key = data?.documentKey;
      if (key) {
        setGeneratedKeys((prev) => ({ ...prev, [candidateId]: key }));
        toast.success("Offer letter generated. You can now sign it.");
      } else {
        toast.success("Offer letter generated.");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to generate offer letter");
    } finally {
      setActioningId(null);
    }
  };

  const openSignModal = (candidateId: string) => {
    setSignCandidateId(candidateId);
    setSignatureFile(null);
    fileInputRef.current && (fileInputRef.current.value = "");
    setSignModalOpen(true);
  };

  const closeSignModal = () => {
    setSignModalOpen(false);
    setSignCandidateId(null);
    setSignatureFile(null);
    setProfileSignUrl(null);
    fileInputRef.current && (fileInputRef.current.value = "");
  };

  const handleSignatureFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    setSignatureFile(file ?? null);
  };

  const handleSign = async () => {
    if (!signCandidateId) return;
    if (!signatureFile && !profileSignUrl) {
      toast.error(
        "Please upload your signature in Profile first, or upload a signature file",
      );
      return;
    }
    setSignLoading(true);
    try {
      const fileToSend = signatureFile ?? null;
      const res = await signPoliceClearanceOfferLetter(
        signCandidateId,
        fileToSend,
      );
      if (res?.success) {
        toast.success("Offer letter signed and sent to candidate.");
        setGeneratedKeys((prev) => {
          const next = { ...prev };
          delete next[signCandidateId];
          return next;
        });
        closeSignModal();
        fetchCandidates();
      } else {
        toast.error(res?.message ?? "Failed to sign offer letter");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to sign offer letter");
    } finally {
      setSignLoading(false);
    }
  };

  const openCorrectionModal = (candidateId: string) => {
    setCorrectionCandidateId(candidateId);
    setCorrectionComment("");
    setCorrectionModalOpen(true);
  };

  const closeCorrectionModal = () => {
    setCorrectionModalOpen(false);
    setCorrectionCandidateId(null);
    setCorrectionComment("");
  };

  const handleRequestCorrection = async () => {
    if (!correctionCandidateId || !correctionComment.trim()) return;
    setCorrectionLoading(true);
    try {
      const res = await requestPoliceClearanceCorrection(
        correctionCandidateId,
        correctionComment.trim(),
      );
      if (res?.success) {
        toast.success("Correction request sent to the division.");
        closeCorrectionModal();
        fetchCandidates();
      } else {
        toast.error(res?.message ?? "Failed to send correction request");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to send correction request");
    } finally {
      setCorrectionLoading(false);
    }
  };

  const handleViewProfile = (c: PoliceClearanceCandidate) => {
    const nameParam = c.fullName?.trim()
      ? `?name=${encodeURIComponent(slugify(c.fullName))}`
      : "";
    router.push(`${basePath}/total/${c.id}${nameParam}`);
  };

  const handleViewLetter = async (c: PoliceClearanceCandidate) => {
    const key = getOfferLetterKey(c);
    if (!key) {
      toast.error("No offer letter available");
      return;
    }
    setActioningId(c.id);
    try {
      const blob = await getDocumentViewBlob(key);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error("Failed to view offer letter");
    } finally {
      setActioningId(null);
    }
  };

  const handleDownload = async (c: PoliceClearanceCandidate) => {
    const key = getOfferLetterKey(c);
    if (!key) {
      toast.error("No offer letter available");
      return;
    }
    setActioningId(c.id);
    try {
      const blob = await getDocumentDownloadBlob(key);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `police-clearance-offer-${c.fullName?.replace(/\s+/g, "-") ?? c.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Download started");
    } catch (err) {
      toast.error("Failed to download offer letter");
    } finally {
      setActioningId(null);
    }
  };

  const handleTabChange = (value: string) => {
    setOfferLetterStatus(value as "pending" | "approved" | "all");
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">
          Police Clearance – Offer Letters
        </h2>
        <p className="text-sm text-gray-500 mt-0.5">
          {readOnly
            ? "View police clearance offer letter status for expat candidates."
            : "Generate, sign, view and download police clearance offer letters for expat candidates. Signature from Profile is used automatically when signing."}
        </p>
      </div>

      <Tabs
        value={offerLetterStatus}
        onValueChange={handleTabChange}
        className="w-full"
      >
        <TabsList className="mb-4">
          <TabsTrigger value="pending" className="gap-2">
            <ClipboardList className="h-4 w-4" />
            Pending
            {offerLetterStatus === "pending" && totalCount >= 0 && (
              <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                {totalCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="approved" className="gap-2">
            <FileCheck className="h-4 w-4" />
            Approved
            {offerLetterStatus === "approved" && totalCount >= 0 && (
              <span className="ml-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                {totalCount}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-0">
          <Card>
            <CardHeader className="pb-4">
              <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      placeholder="Search by name, email, employee ID..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && setPage(1)}
                      className="pl-9 w-64"
                    />
                  </div>
                  <Input
                    placeholder="Designation"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === "Enter" && (setPage(1), fetchCandidates())
                    }
                    className="w-40"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(1)}
                    className="gap-2"
                  >
                    Search
                  </Button>
                  <select
                    value={limit}
                    onChange={(e) => {
                      setLimit(Number(e.target.value));
                      setPage(1);
                    }}
                    className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value={5}>5 per page</option>
                    <option value={10}>10 per page</option>
                    <option value={20}>20 per page</option>
                    <option value={50}>50 per page</option>
                  </select>
                </div>
                <div className="text-sm text-gray-500">
                  {totalCount} candidate{totalCount !== 1 ? "s" : ""} found
                </div>
              </div>
            </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            </div>
          ) : candidates.length === 0 ? (
            <div className="py-12 text-center text-gray-500">
              <FileText className="h-12 w-12 mx-auto text-gray-300 mb-3" />
              <p>
                {offerLetterStatus === "pending"
                  ? "No candidates pending police clearance offer letter."
                  : offerLetterStatus === "approved"
                    ? "No approved offer letters found."
                    : "No candidates found."}
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border border-gray-200">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="p-3 text-left font-medium text-gray-700">
                        Name
                      </th>
                      <th className="p-3 text-left font-medium text-gray-700">
                        Employee ID
                      </th>
                      <th className="p-3 text-left font-medium text-gray-700">
                        Position
                      </th>
                      <th className="p-3 text-left font-medium text-gray-700">
                        Status
                      </th>
                      <th className="p-3 text-left font-medium text-gray-700">
                        Pending At
                      </th>
                      <th className="p-3 text-right font-medium text-gray-700">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidates.map((c) => {
                      const key = getOfferLetterKey(c);
                      const isPendingAtTeamHead =
                        formatPendingRole(c.pendingStepRole) ===
                        "Visa Team Head";
                      const canSign =
                        !readOnly &&
                        !!key &&
                        !c.isOfferLetterSent &&
                        isPendingAtTeamHead;
                      const canViewDownload = !!key;
                      const acting = actioningId === c.id;
                      return (
                        <tr
                          key={c.id}
                          className="border-b border-gray-100 last:border-none hover:bg-gray-50/50"
                        >
                          <td className="p-3">
                            <span className="font-medium text-gray-900">
                              {c.fullName}
                            </span>
                          </td>
                          <td className="p-3 text-gray-600">
                            {c.employeeId ?? c.employeeNo ?? "—"}
                          </td>
                          <td className="p-3 text-gray-600">
                            {c.designation?.title ??
                              c.positionAppliedFor ??
                              "—"}
                          </td>
                          <td className="p-3">
                            {c.isOfferLetterSent ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                <FileCheck className="h-3.5 w-3.5" />
                                Signed &amp; Sent
                              </span>
                            ) : key && isPendingAtTeamHead ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                                <PenLine className="h-3.5 w-3.5" />
                                Ready to Sign
                              </span>
                            ) : (
                              <span className="px-2 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                                Pending
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-gray-600">
                            {formatPendingRole(c.pendingStepRole)}
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleViewProfile(c)}
                                className="gap-1"
                                title="View full profile"
                              >
                                <User className="h-3.5 w-3.5" />
                                View
                              </Button>
                              {!readOnly && isPendingAtTeamHead && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openCorrectionModal(c.id)}
                                  className="gap-1 border-amber-200 text-amber-700 hover:bg-amber-50 hover:text-amber-800"
                                  title="Request correction from the division that onboarded this candidate"
                                >
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  Request Correction
                                </Button>
                              )}
                              {!readOnly && isPendingAtTeamHead && (
                                !key ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleGenerate(c.id)}
                                  disabled={acting}
                                  className="gap-1"
                                >
                                  {acting ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <FileText className="h-3.5 w-3.5" />
                                  )}
                                  Generate
                                </Button>
                              ) : (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleGenerate(c.id)}
                                    disabled={acting || c.isOfferLetterSent}
                                    className={
                                      c.isOfferLetterSent
                                        ? "gap-1 opacity-60 cursor-not-allowed"
                                        : "gap-1"
                                    }
                                    title={
                                      c.isOfferLetterSent
                                        ? undefined
                                        : "Regenerate the offer letter"
                                    }
                                  >
                                    {acting ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <FileCheck className="h-3.5 w-3.5" />
                                    )}
                                    {c.isOfferLetterSent
                                      ? "Generated"
                                      : "Regenerate"}
                                  </Button>
                                  {canSign && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => openSignModal(c.id)}
                                      className="gap-1 border-amber-300 text-amber-700 hover:bg-amber-50"
                                    >
                                      <PenLine className="h-3.5 w-3.5" />
                                      Sign
                                    </Button>
                                  )}
                                </>
                              ))}
                              {canViewDownload && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleViewLetter(c)}
                                    disabled={acting}
                                    className="gap-1"
                                    title="View offer letter"
                                  >
                                    {acting ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Eye className="h-3.5 w-3.5" />
                                    )}
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleDownload(c)}
                                    disabled={acting}
                                    className="gap-1"
                                    title="Download"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-4">
                  <span className="text-sm text-gray-500">
                    Page {page} of {totalPages}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page <= 1}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setPage((p) => Math.min(totalPages, p + 1))
                      }
                      disabled={page >= totalPages}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="approved" className="mt-0">
          <Card>
            <CardHeader className="pb-4">
              <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      placeholder="Search by name, email, employee ID..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && setPage(1)}
                      className="pl-9 w-64"
                    />
                  </div>
                  <Input
                    placeholder="Designation"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === "Enter" && (setPage(1), fetchCandidates())
                    }
                    className="w-40"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(1)}
                    className="gap-2"
                  >
                    Search
                  </Button>
                  <select
                    value={limit}
                    onChange={(e) => {
                      setLimit(Number(e.target.value));
                      setPage(1);
                    }}
                    className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value={5}>5 per page</option>
                    <option value={10}>10 per page</option>
                    <option value={20}>20 per page</option>
                    <option value={50}>50 per page</option>
                  </select>
                </div>
                <div className="text-sm text-gray-500">
                  {totalCount} candidate{totalCount !== 1 ? "s" : ""} found
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                </div>
              ) : candidates.length === 0 ? (
                <div className="py-12 text-center text-gray-500">
                  <FileText className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                  <p>No approved offer letters found.</p>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto rounded-lg border border-gray-200">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                          <th className="p-3 text-left font-medium text-gray-700">
                            Name
                          </th>
                          <th className="p-3 text-left font-medium text-gray-700">
                            Employee ID
                          </th>
                          <th className="p-3 text-left font-medium text-gray-700">
                            Position
                          </th>
                          <th className="p-3 text-left font-medium text-gray-700">
                            Status
                          </th>
                          <th className="p-3 text-right font-medium text-gray-700">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {candidates.map((c) => {
                          const key = getOfferLetterKey(c);
                          const canViewDownload = !!key;
                          const acting = actioningId === c.id;
                          return (
                            <tr
                              key={c.id}
                              className="border-b border-gray-100 last:border-none hover:bg-gray-50/50"
                            >
                              <td className="p-3">
                                <span className="font-medium text-gray-900">
                                  {c.fullName}
                                </span>
                              </td>
                              <td className="p-3 text-gray-600">
                                {c.employeeId ?? c.employeeNo ?? "—"}
                              </td>
                              <td className="p-3 text-gray-600">
                                {c.designation?.title ??
                                  c.positionAppliedFor ??
                                  "—"}
                              </td>
                              <td className="p-3">
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                  <FileCheck className="h-3.5 w-3.5" />
                                  Signed &amp; Sent
                                </span>
                              </td>
                              <td className="p-3 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleViewProfile(c)}
                                    className="gap-1"
                                    title="View full profile"
                                  >
                                    <User className="h-3.5 w-3.5" />
                                    View
                                  </Button>
                                  {canViewDownload && (
                                    <>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => handleViewLetter(c)}
                                        disabled={acting}
                                        className="gap-1"
                                        title="View offer letter"
                                      >
                                        {acting ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                          <Eye className="h-3.5 w-3.5" />
                                        )}
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => handleDownload(c)}
                                        disabled={acting}
                                        className="gap-1"
                                        title="Download"
                                      >
                                        <Download className="h-3.5 w-3.5" />
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {totalPages > 1 && (
                    <div className="flex items-center justify-between mt-4">
                      <span className="text-sm text-gray-500">
                        Page {page} of {totalPages}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setPage((p) => Math.max(1, p - 1))
                          }
                          disabled={page <= 1}
                        >
                          Previous
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setPage((p) => Math.min(totalPages, p + 1))
                          }
                          disabled={page >= totalPages}
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Sign Modal – hidden in read-only mode */}
      {!readOnly && signModalOpen && signCandidateId && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full mx-4 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              Sign Offer Letter
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              Signature from Profile is used automatically. It will be placed on
              the offer letter.
            </p>

            <div className="space-y-3 mb-6">
              <p className="text-sm font-medium text-gray-700 flex items-center gap-2">
                <FileSignature className="h-4 w-4" />
                Your Signature
                {!profileSignUrl && !signatureFile ? (
                  <span className="text-red-500">*</span>
                ) : null}
              </p>
              {profileSignLoading ? (
                <div className="flex items-center gap-3 py-4 rounded-lg bg-gray-50 border border-gray-200">
                  <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
                  <span className="text-sm text-gray-600">
                    Fetching your signature from Profile…
                  </span>
                </div>
              ) : profileSignUrl ? (
                <div className="flex items-center gap-4 p-4 rounded-lg bg-blue-50 border border-blue-200">
                  <img
                    src={profileSignUrl}
                    alt="Your signature from Profile"
                    className="h-16 w-auto max-w-[160px] object-contain bg-white rounded border border-blue-200"
                    referrerPolicy="no-referrer"
                  />
                  <div>
                    <p className="text-sm font-medium text-blue-800">
                      Signature from Profile
                    </p>
                    <p className="text-xs text-blue-600">
                      This will be placed on the offer letter
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Upload your signature in the Profile section first. It will be
                  used automatically for signing.
                </p>
              )}
              {profileSignUrl && (
                <p className="text-xs text-gray-500">
                  To use a different signature, upload below.
                </p>
              )}
              {!signatureFile ? (
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center hover:border-blue-500 transition-colors">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/jpg"
                    onChange={handleSignatureFileChange}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className="gap-2 border-blue-200 text-blue-700 hover:bg-blue-50"
                  >
                    <Upload className="h-4 w-4" />
                    Override with different signature (optional)
                  </Button>
                </div>
              ) : (
                <div className="border border-blue-200 bg-blue-50 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <FileCheck className="h-5 w-5 text-blue-600" />
                      <div>
                        <p className="text-sm font-medium text-blue-800">
                          {signatureFile.name}
                        </p>
                        <p className="text-xs text-blue-600">
                          {(signatureFile.size / 1024).toFixed(1)} KB
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSignatureFile(null);
                        fileInputRef.current &&
                          (fileInputRef.current.value = "");
                      }}
                      className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={closeSignModal}
                className="flex-1"
                disabled={signLoading}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSign}
                disabled={
                  signLoading ||
                  (profileSignLoading && !signatureFile) ||
                  (!profileSignLoading && !profileSignUrl && !signatureFile)
                }
                className="flex-1 gap-2 bg-blue-600 hover:bg-blue-700 text-white"
              >
                {signLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : null}
                Sign &amp; Send
              </Button>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Request Correction Modal */}
      {!readOnly && correctionModalOpen && correctionCandidateId && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-white rounded-xl shadow-xl max-w-md w-full mx-4 p-6">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 rounded-lg bg-amber-50">
                  <AlertTriangle className="h-5 w-5 text-amber-600" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Request Correction
                </h3>
              </div>
              <p className="text-sm text-gray-500 mb-4">
                This sends the candidate's onboarding form back to the
                division that onboarded them, along with your comment.
              </p>

              <div className="space-y-2 mb-6">
                <label className="text-sm font-medium text-gray-700">
                  What needs to be corrected?{" "}
                  <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={correctionComment}
                  onChange={(e) => setCorrectionComment(e.target.value)}
                  placeholder="Describe the issue with the police clearance document..."
                  className="w-full min-h-[120px] rounded-md border border-gray-300 p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-amber-500"
                  disabled={correctionLoading}
                />
              </div>

              <div className="flex gap-3">
                <Button
                  variant="outline"
                  onClick={closeCorrectionModal}
                  className="flex-1"
                  disabled={correctionLoading}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleRequestCorrection}
                  disabled={correctionLoading || !correctionComment.trim()}
                  className="flex-1 gap-2 bg-amber-600 hover:bg-amber-700 text-white"
                >
                  {correctionLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Send Request
                </Button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
