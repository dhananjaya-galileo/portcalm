"use client";

import { useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import DocumentSection, {
  type DocumentSectionHandle,
} from "@/components/modules/division-er/candidate-onboarding-edit/DocumentSection";
import { extractId } from "@/utils/slug-id";
import { resolveDocumentCorrection } from "@/api/onboarding-division";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Save, Loader2 } from "lucide-react";
import toast from "react-hot-toast";

export default function DocumentEditPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const name = searchParams.get("name") || "";
  const documentSectionRef = useRef<DocumentSectionHandle>(null);
  const [hasPendingDocuments, setHasPendingDocuments] = useState(false);
  const [saving, setSaving] = useState(false);

  const candidateId = extractId(id);

  const handleBack = () => {
    router.push(
      `/division-er/candidates/${candidateId}?name=${encodeURIComponent(name)}&editable=true`,
    );
  };

  const handleSave = async () => {
    if (!documentSectionRef.current) return;
    try {
      setSaving(true);
      if (hasPendingDocuments) {
        await documentSectionRef.current.commitPendingUploads();
      }
      const result = await resolveDocumentCorrection(candidateId);
      if (result?.alreadyAdvanced) {
        toast.success("Correction already resolved — no further action needed.");
      } else {
        toast.success("Documents saved and correction resolved successfully!");
      }
      router.push(
        `/division-er/candidates/${candidateId}?name=${encodeURIComponent(name)}&editable=true`,
      );
    } catch {
      toast.error("Failed to save documents. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={handleBack}
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <Button
          size="sm"
          className="gap-2 bg-blue-600 hover:bg-blue-700 text-white"
          disabled={saving}
          onClick={handleSave}
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              Save Changes
            </>
          )}
        </Button>
      </div>
      <DocumentSection
        ref={documentSectionRef}
        candidateId={candidateId}
        candidateName="Candidate"
        deferUpload={true}
        onPendingChange={setHasPendingDocuments}
      />
    </div>
  );
}
