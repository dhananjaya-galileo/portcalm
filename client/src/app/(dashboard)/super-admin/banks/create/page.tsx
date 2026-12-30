"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createBank } from "@/api/super-admin";
import type { CreateBankInput } from "@/types/bank";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";

export default function CreateBankPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [branches, setBranches] = useState<
    { name: string; code: string; swiftCode: string }[]
  >([{ name: "", code: "", swiftCode: "" }]);
  const [submitting, setSubmitting] = useState(false);

  const addBranch = () => {
    setBranches((prev) => [...prev, { name: "", code: "", swiftCode: "" }]);
  };

  const removeBranch = (index: number) => {
    setBranches((prev) => prev.filter((_, i) => i !== index));
  };

  const updateBranch = (
    index: number,
    field: "name" | "code" | "swiftCode",
    value: string
  ) => {
    setBranches((prev) =>
      prev.map((b, i) => (i === index ? { ...b, [field]: value } : b))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) {
      toast.error("Bank name and code are required");
      return;
    }
    const payload: CreateBankInput = {
      name: name.trim(),
      code: code.trim().toUpperCase(),
      branches:
        branches.filter(
          (b) => b.name.trim() || b.code.trim() || b.swiftCode.trim()
        ).length > 0
          ? branches
              .filter(
                (b) => b.name.trim() && b.code.trim() && b.swiftCode.trim()
              )
              .map((b) => ({
                name: b.name.trim(),
                code: b.code.trim(),
                swiftCode: b.swiftCode.trim(),
              }))
          : undefined,
    };
    try {
      setSubmitting(true);
      const res = await createBank(payload);
      toast.success(res?.message || "Bank created successfully");
      router.push("/super-admin/banks");
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to create bank";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <Link
        href="/super-admin/banks"
        className="inline-flex items-center text-gray-600 hover:text-gray-900 mb-6 text-sm"
      >
        <ArrowLeft size={16} className="mr-1" />
        Back to Banks
      </Link>

      <h1 className="text-2xl font-bold text-gray-900 mb-6">Create Bank</h1>

      <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow p-6">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Bank Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-900 focus:border-gray-900"
              placeholder="e.g. Commercial Bank of Ceylon"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Bank Code *
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-900 focus:border-gray-900 uppercase"
              placeholder="e.g. CBC"
              required
            />
          </div>
        </div>

        <div className="mt-6">
          <div className="flex items-center justify-between mb-3">
            <label className="block text-sm font-medium text-gray-700">
              Branches (optional)
            </label>
            <button
              type="button"
              onClick={addBranch}
              className="text-sm text-gray-600 hover:text-gray-900 inline-flex items-center"
            >
              <Plus size={16} className="mr-1" />
              Add Branch
            </button>
          </div>
          <div className="space-y-3">
            {branches.map((branch, index) => (
              <div
                key={index}
                className="flex flex-wrap gap-3 items-start p-3 bg-gray-50 rounded-lg"
              >
                <input
                  type="text"
                  value={branch.name}
                  onChange={(e) => updateBranch(index, "name", e.target.value)}
                  className="flex-1 min-w-[120px] px-3 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-gray-900"
                  placeholder="Branch name"
                />
                <input
                  type="text"
                  value={branch.code}
                  onChange={(e) => updateBranch(index, "code", e.target.value)}
                  className="w-28 px-3 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-gray-900"
                  placeholder="Code"
                />
                <input
                  type="text"
                  value={branch.swiftCode}
                  onChange={(e) =>
                    updateBranch(index, "swiftCode", e.target.value)
                  }
                  className="w-32 px-3 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-gray-900"
                  placeholder="SWIFT code"
                />
                <button
                  type="button"
                  onClick={() => removeBranch(index)}
                  className="p-2 text-red-600 hover:bg-red-50 rounded"
                  title="Remove branch"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 flex gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 disabled:opacity-50"
          >
            {submitting ? "Creating..." : "Create Bank"}
          </button>
          <Link
            href="/super-admin/banks"
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
