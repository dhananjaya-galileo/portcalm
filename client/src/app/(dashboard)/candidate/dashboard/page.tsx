"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle, FileText, Loader2, XCircle } from "lucide-react";
import { useAuthMe } from "@/hooks/useAuthMe";
import { useAuthStore } from "@/store/auth/auth.store";
import CandidateProfileCard from "@/components/modules/candidate/CandidateProfileCard";
import { getCandidateByEmail } from "@/api/candidates";
import { Button } from "@/components/ui/button";
import OfferLetterChangeRequestCard from "@/components/modules/candidate/OfferLetterChangeRequestCard";

type OfferStatus = "PENDING" | "ACCEPTED" | "REJECTED";

type CandidateOffer = {
  id?: string;
  offerStatus?: OfferStatus;
  offerRespondedAt?: string | null;
  isExpat?: boolean;
  divisionErMarkJoined?: boolean;
  fullName?: string;
  nameWithInitials?: string;
  email?: string;
  contactNumber?: string;
  [key: string]: unknown;
};

export default function CandidateDashboardPage() {
  const { data, loading, error } = useAuthMe(true);
  const auth = useAuthStore((s) => s.auth);
  const setAuthFromMe = useAuthStore((s) => s.setAuthFromMe);
  const [candidate, setCandidate] = useState<CandidateOffer | null>(null);
  const [candidateLoading, setCandidateLoading] = useState(false);

  useEffect(() => {
    if (data?.success && data?.data) setAuthFromMe(data.data);
  }, [data, setAuthFromMe]);

  useEffect(() => {
    if (!data?.success || !data?.data) return;
    setCandidateLoading(true);
    getCandidateByEmail()
      .then((res) => {
        if (res?.success && res?.data) {
          setCandidate(res.data as CandidateOffer);
        } else {
          setCandidate(null);
        }
      })
      .catch(() => setCandidate(null))
      .finally(() => setCandidateLoading(false));
  }, [data?.success, data?.data]);

  const user = data?.success ? data.data : auth?.user;
  const offerStatus = candidate?.offerStatus;
  const offerData = candidate;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-50 p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Candidate Dashboard
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          View your profile, offer status, and manage your documents
        </p>
      </div>

      {loading && (
        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-sm flex items-center gap-3">
          <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
          <span className="text-sm text-slate-600">Loading your profile…</span>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-sm">
          Failed to load profile.
        </div>
      )}

      {!loading &&
        (candidate ? (
          <CandidateProfileCard candidate={candidate} />
        ) : candidateLoading ? (
          <div className="p-4 bg-white border border-slate-200 rounded-2xl flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
            <span className="text-sm text-slate-600">
              Loading profile details…
            </span>
          </div>
        ) : (
          user && <CandidateProfileCard user={user} />
        ))}

      {/* Offer status card */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-3">
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <FileText className="h-5 w-5 text-slate-600" />
            Offer status
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Your offer letter and response status
          </p>
        </div>
        <div className="p-5">
          {candidateLoading ? (
            <div className="flex items-center gap-3 text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-sm">Loading offer status…</span>
            </div>
          ) : offerStatus === "ACCEPTED" ? (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-emerald-800">
                <CheckCircle className="h-5 w-5 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-medium">Offer accepted</p>
                  <p className="text-sm text-emerald-700">
                    {offerData?.offerRespondedAt
                      ? `You accepted on ${new Date(offerData.offerRespondedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}`
                      : "Your acceptance has been recorded."}
                  </p>
                </div>
              </div>
              <Button
                asChild
                variant="outline"
                size="sm"
                className="shrink-0 rounded-xl"
              >
                <Link href="/candidate/offers">View offer letter</Link>
              </Button>
            </div>
          ) : offerStatus === "REJECTED" ? (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-3 rounded-xl bg-red-50 px-4 py-3 text-red-800">
                <XCircle className="h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <p className="font-medium">Offer declined</p>
                  <p className="text-sm text-red-700">
                    {offerData?.offerRespondedAt
                      ? `You declined on ${new Date(offerData.offerRespondedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}`
                      : "Your response has been recorded."}
                  </p>
                </div>
              </div>
              <Button
                asChild
                variant="outline"
                size="sm"
                className="shrink-0 rounded-xl"
              >
                <Link href="/candidate/offers">View offer letter</Link>
              </Button>
            </div>
          ) : offerData?.isExpat ? (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 text-slate-700">
                <FileText className="h-5 w-5 shrink-0 text-slate-500" />
                <div>
                  <p className="font-medium">Offer pending</p>
                  <p className="text-sm text-slate-600">
                    Expat candidates: Offer acceptance is handled through a
                    separate process. You can view your offer letter below.
                  </p>
                </div>
              </div>
              <Button
                asChild
                variant="outline"
                size="sm"
                className="shrink-0 rounded-xl"
              >
                <Link href="/candidate/offers">View offer letter</Link>
              </Button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 text-slate-700">
                <FileText className="h-5 w-5 shrink-0 text-slate-500" />
                <div>
                  <p className="font-medium">Offer pending</p>
                  <p className="text-sm text-slate-600">
                    Review and respond to your offer letter when ready.
                  </p>
                </div>
              </div>
              <Button
                asChild
                size="sm"
                className="shrink-0 rounded-xl bg-slate-900 hover:bg-slate-800"
              >
                <Link
                  href="/candidate/offers"
                  className="text-white bg-blue-500"
                >
                  View & respond to offer
                </Link>
              </Button>
            </div>
          )}
        </div>
      </div>

      {!candidateLoading && (
        <OfferLetterChangeRequestCard
          eligible={
            (offerStatus === "PENDING" || offerStatus === "ACCEPTED") &&
            !offerData?.isExpat &&
            !offerData?.divisionErMarkJoined
          }
        />
      )}

      {/* PFCA Account Note */}
      <div className="bg-blue-50 border border-blue-200 rounded-2xl shadow-sm p-5 flex gap-4">
        <div className="h-10 w-10 shrink-0 flex items-center justify-center rounded-xl bg-blue-100 text-blue-600">
          <FileText className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <h3 className="font-semibold text-blue-900">Personal Foreign Currency Account (PFCA) Requirement</h3>
          <p className="text-sm text-blue-800 leading-relaxed">
            You are required to open a Personal Foreign Currency Account (PFCA) within three (3) days of joining,
            using the Offer Letter as the supporting document. While Sampath Bank is preferred,
            any recognized bank is acceptable.
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6">
        <h2 className="text-lg font-semibold text-slate-900">Next steps</h2>
        <p className="text-sm text-slate-600 mt-1">
          Use the sidebar to view documents and review your application status.
        </p>
      </div>
    </div>
  );
}
