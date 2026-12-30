"use client";

import { useAuthStore } from "@/store/auth/auth.store";
import { AlertCircle } from "lucide-react";

export default function DivisionGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = useAuthStore((state) => state.auth);

  // Optional: loading state when auth is not ready
  if (!auth) {
    return null;
  }

  if (!auth.userExistInDivision) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="max-w-md w-full bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-xl bg-red-100">
              <AlertCircle className="h-6 w-6 text-red-600" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900">
              Access Blocked
            </h2>
          </div>

          <p className="text-sm text-gray-600">
            You are not assigned to any division. Please contact admin to get
            division access.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
