"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth/auth.store";
import { useAuthMe } from "@/hooks/useAuthMe";
import {
  User,
  Mail,
  Phone,
  Calendar,
  Building,
  MapPin,
  Clock,
  XCircle,
  PenTool,
  Upload,
  Loader2,
  ImageIcon,
  KeyRound,
} from "lucide-react";
import AdminResetPasswordModal from "@/components/modules/super-admin/central-user/reset-password-modal";
import { isDirectPasswordResetEnabled } from "@/utils/featureFlags";
import { Role } from "@/constants/roles";
import {
  listUserDocuments,
  uploadUserSign,
  updateUserDocument,
  getUserDocumentViewUrl,
  type UserDocument,
} from "@/api/user-documents";
import toast from "react-hot-toast";

/** Roles that can upload user sign PNG in profile */
const SIGN_UPLOAD_ROLES = [
  Role.VISA_TEAM,
  Role.VISA_TEAM_HEAD,
  Role.COO,
  Role.CEO,
  Role.SENIOR_MANAGER_HR,
  Role.GM,
  Role.FINANCE_HEAD,
  Role.FINANCE_TEAM,
  Role.GENERAL_HR_MANAGER,
];

export default function ProfilePage() {
  const router = useRouter();
  const auth = useAuthStore((s) => s.auth);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data, loading, error, refetch } = useAuthMe(false);

  const [signDocs, setSignDocs] = useState<UserDocument[]>([]);
  const [signLoading, setSignLoading] = useState(false);
  const [signUploading, setSignUploading] = useState(false);
  const [signPreviewFailed, setSignPreviewFailed] = useState(false);
  const [showResetPasswordModal, setShowResetPasswordModal] = useState(false);

  const user = data?.data || auth?.user;
  const role = user?.role;
  const canUploadSign = role && SIGN_UPLOAD_ROLES.includes(role);

  useEffect(() => {
    if (!auth?.user) {
      router.replace("/");
      return;
    }

    refetch();
  }, [auth?.user]);

  // Get sign from: 1) user.signUrl/signatureUrl (auth/me), 2) /users/documents API
  useEffect(() => {
    if (!canUploadSign) return;

    // Check if user object has sign URL (from auth/me response)
    const userSignUrl =
      (user as { signUrl?: string })?.signUrl ??
      (user as { signatureUrl?: string })?.signatureUrl;
    if (userSignUrl) {
      setSignDocs([
        {
          id: "user-sign",
          fileUrl: userSignUrl,
          fileName: "Signature",
        },
      ] as UserDocument[]);
      setSignLoading(false);
      return;
    }

    setSignLoading(true);
    listUserDocuments()
      .then(async (res: { success?: boolean; data?: UserDocument[]; documents?: UserDocument[] }) => {
        const list =
          Array.isArray(res?.data)
            ? res.data
            : Array.isArray(res?.documents)
              ? res.documents
              : Array.isArray(res)
                ? res
                : [];
        if (list.length === 0) {
          setSignDocs([]);
          return;
        }
        const first = list[0];
        const urlFromList =
          first?.fileUrl ??
          (first as { signedUrl?: string; url?: string })?.signedUrl ??
          (first as { signedUrl?: string; url?: string })?.url;
        if (urlFromList) {
          setSignPreviewFailed(false);
          setSignDocs(
            list.map((d, i) =>
              i === 0 ? { ...d, fileUrl: urlFromList } : d
            )
          );
          return;
        }
        if (first?.id && first.id !== "user-sign") {
          try {
            const url = await getUserDocumentViewUrl(first.id);
            setSignPreviewFailed(false);
            setSignDocs(
              list.map((d, i) =>
                i === 0 && url ? { ...d, fileUrl: url } : d
              )
            );
          } catch {
            setSignDocs(list);
            setSignPreviewFailed(true);
          }
        } else {
          setSignDocs(list);
        }
      })
      .catch(() => {
        setSignDocs([]);
        setSignPreviewFailed(false);
      })
      .finally(() => setSignLoading(false));
  }, [canUploadSign, user]);

  const fetchSignDocs = () => {
    if (!canUploadSign) return;
    listUserDocuments()
      .then(async (res: { success?: boolean; data?: UserDocument[]; documents?: UserDocument[] }) => {
        const list =
          Array.isArray(res?.data)
            ? res.data
            : Array.isArray(res?.documents)
              ? res.documents
              : Array.isArray(res)
                ? res
                : [];
        if (list.length === 0) {
          setSignDocs([]);
          return;
        }
        const first = list[0];
        const urlFromList =
          first?.fileUrl ??
          (first as { signedUrl?: string; url?: string })?.signedUrl ??
          (first as { signedUrl?: string; url?: string })?.url;
        if (urlFromList) {
          setSignPreviewFailed(false);
          setSignDocs(
            list.map((d, i) =>
              i === 0 ? { ...d, fileUrl: urlFromList } : d
            )
          );
          return;
        }
        if (first?.id && first.id !== "user-sign") {
          try {
            const url = await getUserDocumentViewUrl(first.id);
            setSignPreviewFailed(false);
            setSignDocs(
              list.map((d, i) =>
                i === 0 && url ? { ...d, fileUrl: url } : d
              )
            );
          } catch {
            setSignDocs(list);
            setSignPreviewFailed(true);
          }
        } else {
          setSignDocs(list);
        }
      })
      .catch(() => setSignDocs([]));
  };

  if (loading)
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-gray-300 border-t-blue-600" />
      </div>
    );

  if (error)
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-lg border border-gray-200 p-8 max-w-sm w-full text-center shadow-sm">
          <XCircle className="h-10 w-10 text-red-500 mx-auto mb-4" />
          <h2 className="font-semibold text-gray-900 mb-2">
            Failed to load profile
          </h2>
          <p className="text-sm text-gray-600 mb-6">Please try again later.</p>
          <button
            onClick={() => refetch()}
            className="w-full py-2.5 px-4 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
          >
            Try again
          </button>
        </div>
      </div>
    );

  const handleSignUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== "image/png") {
      toast.error("Signature must be a PNG image");
      return;
    }
    if (file.size > 300 * 1024) {
      toast.error("Signature image must be less than 300KB");
      return;
    }
    setSignUploading(true);
    setSignPreviewFailed(false);
    try {
      const existingSign = signDocs[0];
      let res;
      if (existingSign?.id && existingSign.id !== "user-sign") {
        res = await updateUserDocument(existingSign.id, file);
      } else {
        res = await uploadUserSign(file);
      }
      if (res?.success !== false && (res?.data || res?.id)) {
        toast.success("Sign uploaded successfully");
        const doc = res?.data || res;
        if (doc && (doc.fileUrl || (doc as { signedUrl?: string })?.signedUrl)) {
          setSignDocs(Array.isArray(doc) ? doc : [doc]);
        }
        fetchSignDocs();
        refetch();
      } else {
        toast.error((res as { message?: string })?.message || "Upload failed");
      }
    } catch (err) {
      toast.error(
        (err as Error)?.message || "Failed to upload sign. Please try again."
      );
    } finally {
      setSignUploading(false);
      e.target.value = "";
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-6">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        {/* Simple header */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">My Profile</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {role?.replace(/_/g, " ")} •{" "}
              {user?.isActive ? "Active" : "Inactive"}
            </p>
          </div>
          {role === Role.SUPER_ADMIN && isDirectPasswordResetEnabled() && (
            <button
              onClick={() => setShowResetPasswordModal(true)}
              className="px-3.5 py-2 text-sm font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <KeyRound size={16} />
              Change Password
            </button>
          )}
        </div>

        <div className="space-y-6">
          {/* Personal info - compact single card */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-4">
              Personal Information
            </h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
              <div className="flex gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-100">
                  <User className="h-5 w-5 text-gray-500" />
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Full Name</dt>
                  <dd className="text-sm font-medium text-gray-900 mt-0.5">
                    {user?.name || "—"}
                  </dd>
                </div>
              </div>
              <div className="flex gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-100">
                  <Mail className="h-5 w-5 text-gray-500" />
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Email</dt>
                  <dd className="text-sm font-medium text-gray-900 mt-0.5 truncate">
                    {user?.email || "—"}
                  </dd>
                </div>
              </div>
              <div className="flex gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-100">
                  <Phone className="h-5 w-5 text-gray-500" />
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Phone</dt>
                  <dd className="text-sm font-medium text-gray-900 mt-0.5">
                    {user?.phone || "—"}
                  </dd>
                </div>
              </div>
              <div className="flex gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-100">
                  <Calendar className="h-5 w-5 text-gray-500" />
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Last Login</dt>
                  <dd className="text-sm font-medium text-gray-900 mt-0.5">
                    {user?.lastLoginAt
                      ? new Date(user.lastLoginAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })
                      : "Never"}
                  </dd>
                </div>
              </div>
            </dl>
          </div>

          {/* User Sign (for VISA_TEAM, VISA_TEAM_HEAD, COO, CEO, SENIOR_MANAGER_HR, GM, FINANCE_HEAD, FINANCE_TEAM) */}
          {canUploadSign && (
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-4">
                Signature
              </h2>
              <p className="text-sm text-gray-600 mb-4">
                Upload your signature image (PNG only, max 300KB) for use in documents. This will
                appear on letters and forms you approve.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png"
                className="hidden"
                onChange={handleSignUpload}
              />
              {signLoading ? (
                <div className="flex gap-3 py-4">
                  <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
                  <span className="text-sm text-gray-600">
                    Loading signature…
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-4">
                  {signDocs.length > 0 ? (
                    <>
                      <div className="flex items-center gap-4 p-4 rounded-lg bg-gray-50 border border-gray-200">
                        {(() => {
                          const signUrl =
                            signDocs[0]?.fileUrl ||
                            (signDocs[0] as { signedUrl?: string; url?: string })?.signedUrl ||
                            (signDocs[0] as { signedUrl?: string; url?: string })?.url;
                          return signUrl && !signPreviewFailed ? (
                            <img
                              src={signUrl}
                              alt="Your signature"
                              className="h-20 w-auto max-w-[200px] object-contain bg-white rounded border border-gray-200"
                              key={signDocs[0]?.id || signDocs[0]?.uploadedAt || ""}
                              referrerPolicy="no-referrer"
                              onError={() => setSignPreviewFailed(true)}
                            />
                          ) : (
                            <div className="flex flex-col items-center gap-2">
                              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded bg-gray-200">
                                <ImageIcon className="h-8 w-8 text-gray-500" />
                              </div>
                              {signPreviewFailed && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSignPreviewFailed(false);
                                    fetchSignDocs();
                                  }}
                                  className="text-xs text-blue-600 hover:underline"
                                >
                                  Retry preview
                                </button>
                              )}
                            </div>
                          );
                        })()}
                        <div>
                          <p className="text-sm font-medium text-gray-900">
                            {signDocs[0]?.fileName || "Signature"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={signUploading}
                        className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                      >
                        {signUploading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <PenTool className="h-4 w-4" />
                        )}
                        Replace sign
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={signUploading}
                      className="inline-flex items-center gap-2 px-4 py-3 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                    >
                      {signUploading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                      Upload sign (PNG)
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Division Details */}
          {user?.getDivisionDetails && user.getDivisionDetails.length > 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-4">
                Division Details
              </h2>
              <div className="space-y-4">
                {user.getDivisionDetails.map((division: any, idx: number) => (
                  <div
                    key={division.id || idx}
                    className="rounded-lg bg-gray-50 p-4 space-y-4"
                  >
                    <div className="flex flex-wrap gap-6">
                      <div>
                        <dt className="text-xs text-gray-500">Product Code</dt>
                        <dd className="text-sm font-medium text-gray-900">
                          {division.productCode || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-gray-500">User Role</dt>
                        <dd className="text-sm font-medium text-gray-900">
                          {division.userDetails?.replace(/_/g, " ") || "—"}
                        </dd>
                      </div>
                    </div>
                    {division.subdivisions &&
                      division.subdivisions.length > 0 && (
                        <div className="border-t border-gray-200 pt-4">
                          <h3 className="text-xs font-medium text-gray-500 mb-3">
                            Subdivisions
                          </h3>
                          <div className="grid gap-3 sm:grid-cols-2">
                            {division.subdivisions.map(
                              (sub: any, subIdx: number) => (
                                <div
                                  key={sub.id || subIdx}
                                  className="rounded border border-gray-100 bg-white p-3 text-sm"
                                >
                                  <p className="font-medium text-gray-900">
                                    {sub.lobName}
                                  </p>
                                  <p className="text-gray-500 mt-1 flex items-center gap-1.5">
                                    <MapPin className="h-3.5 w-3.5" />
                                    {Array.isArray(sub.location)
                                      ? sub.location.join(", ")
                                      : sub.location}
                                  </p>
                                  <p className="text-gray-500 mt-0.5 flex items-center gap-1.5">
                                    <Clock className="h-3.5 w-3.5" />
                                    {sub.shiftTime}
                                  </p>
                                </div>
                              )
                            )}
                          </div>
                        </div>
                      )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Status & timeline in one row */}
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-4">
                Account Status
              </h2>
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-600">Account</span>
                  <span
                    className={`text-xs font-medium px-2 py-1 rounded ${
                      user?.isActive
                        ? "bg-green-100 text-green-800"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {user?.isActive ? "Active" : "Inactive"}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-600">Invitation</span>
                  <span
                    className={`text-xs font-medium px-2 py-1 rounded ${
                      user?.isInvited
                        ? "bg-green-100 text-green-800"
                        : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    {user?.isInvited ? "Invited" : "Not Invited"}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-600">Acceptance</span>
                  <span
                    className={`text-xs font-medium px-2 py-1 rounded ${
                      user?.isAccepted
                        ? "bg-green-100 text-green-800"
                        : "bg-yellow-100 text-yellow-800"
                    }`}
                  >
                    {user?.isAccepted ? "Accepted" : "Pending"}
                  </span>
                </div>
                {user?.isDeleted && (
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">Status</span>
                    <span className="text-xs font-medium px-2 py-1 rounded bg-red-100 text-red-800">
                      Deleted
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-4">
                Timeline
              </h2>
              <div className="space-y-4">
                <div>
                  <dt className="text-xs text-gray-500">Created</dt>
                  <dd className="text-sm font-medium text-gray-900 mt-0.5">
                    {user?.createdAt
                      ? new Date(user.createdAt).toLocaleDateString()
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Last Updated</dt>
                  <dd className="text-sm font-medium text-gray-900 mt-0.5">
                    {user?.updatedAt
                      ? new Date(user.updatedAt).toLocaleDateString()
                      : "Never"}
                  </dd>
                </div>
                {user?.deletedAt && (
                  <div>
                    <dt className="text-xs text-gray-500">Deleted</dt>
                    <dd className="text-sm font-medium text-red-600 mt-0.5">
                      {new Date(user.deletedAt).toLocaleDateString()}
                    </dd>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Account IDs - minimal */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-4">
              Account IDs
            </h2>
            <div className="space-y-3">
              <div>
                <dt className="text-xs text-gray-500 mb-1">User ID</dt>
                <code className="block text-xs text-gray-700 bg-gray-100 px-3 py-2 rounded font-mono truncate">
                  {user?.id}
                </code>
              </div>
              {user?.publicId && (
                <div>
                  <dt className="text-xs text-gray-500 mb-1">Public ID</dt>
                  <code className="block text-xs text-gray-700 bg-gray-100 px-3 py-2 rounded font-mono truncate">
                    {user.publicId}
                  </code>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {showResetPasswordModal && user && (
        <AdminResetPasswordModal
          user={{
            id: user.id || "me",
            name: user.name,
            email: user.email,
            role: user.role,
          }}
          onClose={() => setShowResetPasswordModal(false)}
        />
      )}
    </div>
  );
}
