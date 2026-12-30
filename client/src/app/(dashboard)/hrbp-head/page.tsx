// app/(dashboard)/hrbp-head/page.tsx
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function HRBPHeadRedirect() {
  const router = useRouter();
  
  useEffect(() => {
    router.replace("/hrbp-head/dashboard");
  }, [router]);
  
  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
        <p className="mt-4">Redirecting to dashboard...</p>
      </div>
    </div>
  );
}