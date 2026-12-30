"use client";

import { Loader2 } from "lucide-react";
import { useAuthStore } from "@/store/auth/auth.store";

export function LogoutOverlay() {
  const isLoggingOut = useAuthStore((state) => state.isLoggingOut);

  if (!isLoggingOut) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-4 rounded-2xl bg-white px-10 py-8 shadow-2xl">
        <Loader2 className="h-12 w-12 animate-spin text-blue-600" />
        <p className="text-lg font-medium text-gray-900">Logging out...</p>
        <p className="text-sm text-gray-500">Redirecting to login</p>
      </div>
    </div>
  );
}
