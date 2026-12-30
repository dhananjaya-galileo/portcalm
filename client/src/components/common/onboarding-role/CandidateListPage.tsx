"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, RefreshCw } from "lucide-react";
import { getAllCandidateByOnboardingTeam } from "@/api/onboarding-team";
import { CandidateOnboardingStatus } from "@/types/candidate-onboarding-status";

type Candidate = {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  contactNumber: string;
  positionAppliedFor: string;
  divisionCode: string;
};

interface Props {
  title: string;
  description: string;
  status?: CandidateOnboardingStatus;
  baseRoute: string; // reviewer / approver
}

export default function CandidateListPage({
  title,
  description,
  status,
  baseRoute,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<Candidate[]>([]);
  const [error, setError] = useState("");

  const fetchData = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await getAllCandidateByOnboardingTeam(status);
      if (res?.success) setData(res.data || []);
      else setError("Failed to fetch candidates");
    } catch (err: any) {
      setError(err?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [status]);

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="text-sm text-gray-600">{description}</p>
        </div>

        <button
          onClick={fetchData}
          className="flex items-center gap-2 px-4 py-2 rounded-lg border bg-white"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {/* Table */}
      <div className="bg-white border rounded-2xl overflow-hidden">
        {loading && <div className="p-5 text-sm">Loading...</div>}
        {error && <div className="p-5 text-red-600">{error}</div>}

        {!loading && !error && (
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-5 py-3 text-left">Employee ID</th>
                <th className="px-5 py-3 text-left">Name</th>
                <th className="px-5 py-3 text-left">Email</th>
                <th className="px-5 py-3 text-left">Position</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>

            <tbody>
              {data.map((c) => (
                <tr
                  key={c.id}
                  className="border-t hover:bg-gray-50 cursor-pointer"
                  onClick={() => router.push(`${baseRoute}/${c.id}`)}
                >
                  <td className="px-5 py-4">{c.employeeId}</td>
                  <td className="px-5 py-4">{c.fullName}</td>
                  <td className="px-5 py-4">{c.email}</td>
                  <td className="px-5 py-4">{c.positionAppliedFor}</td>
                  <td className="px-5 py-4 text-right">
                    <Eye className="h-4 w-4 inline text-gray-500" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
