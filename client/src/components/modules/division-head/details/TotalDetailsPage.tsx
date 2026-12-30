"use client";

import { useEffect, useState } from "react";
import { getCandidateReviewById } from "@/api/onboarding-division";

export default function TotalDetailsPage({ id }: { id: string }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    const fetchDetails = async () => {
      setLoading(true);
      const res = await getCandidateReviewById(id);
      setData(res?.data || null);
      setLoading(false);
    };
    fetchDetails();
  }, [id]);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="p-6 space-y-4">
        <h2 className="text-xl font-bold">Candidate Details</h2>

        {loading ? (
          <div className="p-4 bg-white border rounded-xl">Loading...</div>
        ) : (
          <div className="p-5 bg-white border rounded-xl space-y-2">
            <p>
              <b>Employee ID:</b> {data?.employeeId}
            </p>
            <p>
              <b>Full Name:</b> {data?.fullName}
            </p>
            <p>
              <b>Email:</b> {data?.email}
            </p>
            <p>
              <b>Contact:</b> {data?.contactNumber}
            </p>
            <p>
              <b>Position:</b> {data?.positionAppliedFor}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
