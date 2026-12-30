"use client";

import { useEffect, useRef, useState } from "react";
import { X, User, Check, Upload, PenTool, Loader2, ImageIcon } from "lucide-react";
import { ModalPortal } from "@/components/ui/modal-portal";
import {
  listUserDocuments,
  uploadUserSign,
  updateUserDocument,
  getUserDocumentViewUrl,
  type UserDocument,
} from "@/api/user-documents";
import { toast } from "react-hot-toast";

export interface SignaturePayload {
  signatureBase64?: string;
  useProfileSignature?: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onConfirm: (payload: SignaturePayload) => void;
}

export default function SignatureModal({ open, onClose, onConfirm }: Props) {
  const [signDocs, setSignDocs] = useState<UserDocument[]>([]);
  const [signLoading, setSignLoading] = useState(false);
  const [signUploading, setSignUploading] = useState(false);
  const [signPreviewFailed, setSignPreviewFailed] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);

  const fetchSignDocs = async () => {
    setSignLoading(true);
    setSignPreviewFailed(false);
    try {
      const res: any = await listUserDocuments();
      const list: UserDocument[] = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.documents)
        ? res.documents
        : Array.isArray(res)
        ? res
        : [];

      if (list.length === 0) { setSignDocs([]); return; }

      const first = list[0];
      const directUrl = (first as any)?.fileUrl ?? (first as any)?.signedUrl ?? (first as any)?.url ?? null;
      if (directUrl) {
        setSignDocs(list.map((d, i) => i === 0 ? { ...d, fileUrl: directUrl } : d));
        return;
      }
      if (first?.id && first.id !== "user-sign") {
        const url = await getUserDocumentViewUrl(first.id).catch(() => null);
        setSignDocs(list.map((d, i) => i === 0 && url ? { ...d, fileUrl: url } : d));
      } else {
        setSignDocs(list);
      }
    } catch {
      setSignDocs([]);
    } finally {
      setSignLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    fetchSignDocs();
  }, [open]);

  const signUrl =
    (signDocs[0] as any)?.fileUrl ??
    (signDocs[0] as any)?.signedUrl ??
    (signDocs[0] as any)?.url ??
    null;

  const existingDocId = signDocs[0]?.id && signDocs[0].id !== "user-sign"
    ? signDocs[0].id
    : null;

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file");
      return;
    }
    if (file.size > 300 * 1024) {
      toast.error("Signature image must be less than 300 KB");
      return;
    }
    setSignUploading(true);
    setSignPreviewFailed(false);
    try {
      const res: any = existingDocId
        ? await updateUserDocument(existingDocId, file)
        : await uploadUserSign(file);

      // uploadUserSign returns { data, status } even on HTTP errors, so check status too
      const failed = res?.success === false || res?.status >= 400;
      if (failed) {
        toast.error(res?.data?.message ?? res?.message ?? "Upload failed");
      } else {
        toast.success("Signature saved to profile");
        await fetchSignDocs();
      }
    } catch (err) {
      toast.error((err as Error)?.message ?? "Failed to upload signature");
    } finally {
      setSignUploading(false);
      e.target.value = "";
    }
  };

  const handleConfirm = () => {
    if (!signUrl) { toast.error("No profile signature found"); return; }
    onConfirm({ useProfileSignature: true });
    onClose();
  };

  if (!open) return null;

  return (
    <ModalPortal>
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="text-base font-semibold text-gray-900">Add Signature</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5">
          <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={handleUpload} />

          {signLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-gray-400">
              <Loader2 size={16} className="animate-spin" /> Fetching your profile signature…
            </div>
          ) : signDocs.length > 0 ? (
            <div className="flex flex-wrap items-center gap-4 p-4 rounded-xl bg-gray-50 border border-gray-200">
              {signUrl && !signPreviewFailed ? (
                <img
                  src={signUrl}
                  alt="Profile signature"
                  className="h-20 w-auto max-w-[200px] object-contain bg-white rounded border border-gray-200"
                  onError={() => setSignPreviewFailed(true)}
                />
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <div className="flex h-20 w-20 items-center justify-center rounded bg-gray-200">
                    <ImageIcon size={28} className="text-gray-400" />
                  </div>
                  {signPreviewFailed && (
                    <button
                      onClick={() => { setSignPreviewFailed(false); fetchSignDocs(); }}
                      className="text-xs text-blue-600 hover:underline"
                    >
                      Retry preview
                    </button>
                  )}
                </div>
              )}
              <div>
                <p className="text-sm font-medium text-gray-800">{signDocs[0]?.fileName || "Signature"}</p>
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={signUploading}
                  className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors"
                >
                  {signUploading ? <Loader2 size={13} className="animate-spin" /> : <PenTool size={13} />}
                  Replace sign
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center py-4">
              <User size={36} className="mx-auto text-gray-200 mb-2" />
              <p className="text-sm text-gray-500">No signature found in your profile</p>
              <p className="text-xs text-gray-400 mt-1">Upload a signature to use it here.</p>
              <button
                onClick={() => fileRef.current?.click()}
                disabled={signUploading}
                className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-600 text-sm font-medium hover:bg-blue-100 disabled:opacity-50 transition-colors"
              >
                {signUploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                Upload signature
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 pb-5 flex items-center justify-end gap-2">
          <button onClick={onClose}
            className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors">
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={!signUrl || signLoading || signUploading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Check size={14} /> Confirm
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
