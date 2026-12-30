"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useBackNavigation } from "@/hooks/useBackNavigation";

import { getCandidateReviewById } from "@/api/onboarding-division";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { AlertTriangle, CheckCircle } from "lucide-react";
import CandidateHeader from "./CandidateHeader";
import CandidateTabs from "./CandidateTabs";
import ActionButtons from "./ActionButtons";
import { extractId } from "@/utils/slug-id";
import CancelOrWithdrawSection from "@/components/common/onboarding-role/CancelOrWithdrawSection";
import RestoreApplicationSection from "@/components/common/onboarding-role/RestoreApplicationSection";

type CandidateDetails = any;

interface DetailPageProps {
  id: string;
  backPath?: string;
}

export default function DetailPage({
  id,
  backPath = "/division-head/pending",
}: DetailPageProps) {
  const router = useRouter();
  const handleBack = useBackNavigation(backPath);

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<CandidateDetails | null>(null);
  const [error, setError] = useState("");

  const [showSuccessAlert, setShowSuccessAlert] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const fetchDetails = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await getCandidateReviewById(extractId(id));

      if (res?.success && res?.data) {
        setData(res.data);
      } else if (res?.id) {
        setData(res);
      } else {
        setData(null);
        setError("Failed to load candidate details");
      }
    } catch (err: any) {
      setError(err?.message || "Something went wrong");
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, [id]);

  const handleSuccess = (message: string) => {
    setSuccessMessage(message);
    setShowSuccessAlert(true);
    setTimeout(() => {
      handleBack();
      router.refresh();
    }, 2000);
  };

  if (loading && !data) {
    return (
      <div
      className={
        backPath.includes("/corrections")
          ? "min-h-screen bg-gray-50"
          : "min-h-screen bg-gradient-to-b from-gray-50 to-white"
      }
    >
        <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
          <Skeleton className="h-64 w-full rounded-xl bg-gray-200" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Skeleton className="h-96 rounded-xl bg-gray-200" />
            <Skeleton className="h-96 rounded-xl bg-gray-200" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        backPath.includes("/corrections")
          ? "min-h-screen bg-gray-50"
          : "min-h-screen bg-gradient-to-b from-gray-50 to-white"
      }
    >
      {/* Success Alert */}
      <AlertDialog open={showSuccessAlert} onOpenChange={setShowSuccessAlert}>
        <AlertDialogContent className="sm:max-w-md bg-white">
          <AlertDialogHeader>
            <div className="mx-auto w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mb-4">
              <CheckCircle className="h-8 w-8 text-green-600" />
            </div>
            <AlertDialogTitle className="text-center text-xl font-semibold text-gray-900">
              Success!
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center text-gray-600">
              {successMessage}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-center">
            <AlertDialogAction
              onClick={handleBack}
              className="bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white"
            >
              Go Back
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6 pb-32">
        {/* Error State */}
        {error && (
          <Alert variant="destructive" className="bg-red-50 border-red-200">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle className="text-red-800">Error Loading Data</AlertTitle>
            <AlertDescription className="text-red-700">
              {error}
            </AlertDescription>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchDetails}
              className="mt-2 text-red-700 border-red-200 hover:bg-red-50"
            >
              Retry
            </Button>
          </Alert>
        )}

        {/* Content */}
        {!loading && !error && data && (
          <>
            <CandidateHeader
              data={data}
              onRefresh={fetchDetails}
              backPath={backPath}
              hideEmployeeId={backPath.includes("/corrections")}
              hideStatus={backPath.includes("/corrections")}
            />

            <CancelOrWithdrawSection
              candidateId={String(data.id ?? extractId(id))}
              candidateName={String(data.fullName ?? "")}
              status={String(data.status ?? "")}
              onSuccess={fetchDetails}
              redirectOnSuccess={backPath}
            />

            <RestoreApplicationSection
              candidateId={String(data.id ?? extractId(id))}
              candidateName={String(data.fullName ?? "")}
              status={String(data.status ?? "")}
              isExpat={Boolean(data.isExpat ?? data.passportNumber)}
              pendingRequest={data.pendingCancelWithdrawRequest}
              onSuccess={fetchDetails}
              redirectOnSuccess={backPath}
            />

            <CandidateTabs
              data={data}
              allowDocumentEdit={false}
            />
          </>
        )}
      </div>

      {/* Action Buttons - Show when candidate is actionable (ActionButtons hides itself for non-actionable) */}
      {!loading && !error && data && (
        <ActionButtons
          id={id}
          data={data}
          onSuccess={handleSuccess}
          onRefresh={fetchDetails}
          backPath={backPath}
        />
      )}
    </div>
  );
}
