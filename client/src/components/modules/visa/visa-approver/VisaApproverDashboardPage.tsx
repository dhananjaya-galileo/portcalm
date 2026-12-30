"use client";

export type VisaApproverFilterType =
  | "total"
  | "pending"
  | "approved"
  | "reverted";

interface VisaApproverDashboardPageProps {
  filter: VisaApproverFilterType;
  children: React.ReactNode;
}

export default function VisaApproverDashboardPage({
  children,
}: VisaApproverDashboardPageProps) {
  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
      <div className="p-6 space-y-6">
        {children}
      </div>
    </div>
  );
}
