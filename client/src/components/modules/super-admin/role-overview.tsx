"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getRoleById } from "@/api/super-admin";

export default function RoleOverview({ roleId }: { roleId: string }) {
  const [role, setRole] = useState("");
  const [description, setDescription] = useState("");

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!roleId) return;

    const loadRole = async () => {
      try {
        setLoading(true);

        const res = await getRoleById(roleId);

        if (!res?.success) {
          toast.error(res?.message || "Failed to load role");
          return;
        }

        setRole(res.data.role || "");
        setDescription(res.data.description || "");
      } catch (err: any) {
        toast.error(err?.message || "Something went wrong");
      } finally {
        setLoading(false);
      }
    };

    loadRole();
  }, [roleId]);

  if (loading) {
    return (
      <div className="bg-white rounded-xl shadow p-6 max-w-3xl">
        Loading role details...
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow p-6 space-y-4 max-w-3xl">
      <h2 className="text-lg font-semibold">Role Details</h2>

      <div>
        <label className="text-sm text-gray-500">Role Code</label>
        <input
          value={role}
          disabled
          className="w-full border rounded-lg px-4 py-2 mt-1 bg-gray-50 cursor-not-allowed"
        />
      </div>

      <div>
        <label className="text-sm text-gray-500">Description</label>
        <textarea
          value={description}
          disabled
          className="w-full border rounded-lg px-4 py-2 mt-1 bg-gray-50 cursor-not-allowed min-h-[120px]"
        />
      </div>

      <p className="text-xs text-gray-400">
        Editing is disabled because update API is not available.
      </p>
    </div>
  );
}
