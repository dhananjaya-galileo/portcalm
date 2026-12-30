"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useAuthMe } from "@/hooks/useAuthMe";
import { useAuthStore } from "@/store/auth/auth.store";
import { getCandidateByEmail } from "@/api/candidates";
import CandidateProfileCard from "@/components/modules/candidate/CandidateProfileCard";

export default function CandidateProfilePage() {
  const { data, loading, error } = useAuthMe(true);
  const auth = useAuthStore((s) => s.auth);
  const setAuthFromMe = useAuthStore((s) => s.setAuthFromMe);
  const [candidate, setCandidate] = useState<any>(null);
  const [candidateLoading, setCandidateLoading] = useState(true);

  useEffect(() => {
    if (data?.success && data?.data) setAuthFromMe(data.data);
  }, [data, setAuthFromMe]);

  useEffect(() => {
    setCandidateLoading(true);
    getCandidateByEmail()
      .then((res) => {
        if (res?.success && res?.data) {
          setCandidate(res.data);
        } else {
          setCandidate(null);
        }
      })
      .catch(() => setCandidate(null))
      .finally(() => setCandidateLoading(false));
  }, []);

  const user = data?.success ? data.data : auth?.user;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-50 p-6 sm:p-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Profile information
          </h1>
          <p className="mt-2 text-slate-600">
            Your candidate details and account information
          </p>
        </div>

        {loading && (
          <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-lg shadow-slate-200/30">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            <span className="text-slate-600">Loading profile…</span>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50/80 p-6 text-red-700">
            Failed to load profile. Please try again.
          </div>
        )}

        {!loading &&
          (candidate ? (
            <CandidateProfileCard candidate={candidate} showEditButton />
          ) : !candidateLoading ? (
            <CandidateProfileCard user={user} />
          ) : (
            <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-lg shadow-slate-200/30">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
              <span className="text-slate-600">Loading profile details…</span>
            </div>
          ))}
      </div>
    </div>
  );
}
