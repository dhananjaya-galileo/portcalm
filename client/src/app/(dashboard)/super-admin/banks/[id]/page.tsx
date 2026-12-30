"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { getBankById, updateBank } from "@/api/super-admin";
import type { Bank, UpdateBankInput } from "@/types/bank";
import { ArrowLeft, Landmark, Plus, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";

export default function BankDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = typeof params.id === "string" ? params.id : "";
  const [bank, setBank] = useState<Bank | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [branches, setBranches] = useState<
    { id?: string; name: string; code: string; swiftCode: string }[]
  >([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!id || id.trim() === "") {
      setError("Invalid bank ID");
      setLoading(false);
      return;
    }
    const fetchBank = async () => {
      try {
        setLoading(true);
        const res = await getBankById(id);
        if (res?.data) {
          const b = res.data as Bank;
          setBank(b);
          setName(b.name);
          setCode(b.code);
          setBranches(
            b.branches?.map((br) => ({
              id: br.id,
              name: br.name,
              code: br.code,
              swiftCode: br.swiftCode ?? "",
            })) ?? []
          );
        } else {
          setError("Bank not found");
        }
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Failed to load bank";
        setError(message);
        toast.error(message);
      } finally {
        setLoading(false);
      }
    };
    fetchBank();
  }, [id]);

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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bank || !name.trim() || !code.trim()) {
      toast.error("Bank name and code are required");
      return;
    }
    const payload: UpdateBankInput = {
      name: name.trim(),
      code: code.trim().toUpperCase(),
      branches: branches
        .filter((b) => b.name.trim() && b.code.trim() && b.swiftCode.trim())
        .map((b) => ({
          ...(b.id && { id: b.id }),
          name: b.name.trim(),
          code: b.code.trim(),
          swiftCode: b.swiftCode.trim(),
        })),
    };
    try {
      setSubmitting(true);
      const res = await updateBank(bank.id, payload);
      toast.success(res?.message || "Bank updated successfully");
      setBank(res?.data ?? bank);
      setEditing(false);
      setBranches(
        (res?.data?.branches ?? []).map(
          (br: {
            id: string;
            name: string;
            code: string;
            swiftCode?: string;
          }) => ({
            id: br.id,
            name: br.name,
            code: br.code,
            swiftCode: br.swiftCode ?? "",
          })
        )
      );
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to update bank";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto py-8 text-center text-gray-500">
        Loading...
      </div>
    );
  }

  if (error || !bank) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700">
          {error || "Bank not found"}
        </div>
        <Link
          href="/super-admin/banks"
          className="mt-4 inline-block text-gray-600 hover:underline"
        >
          Back to Banks
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <Link
        href="/super-admin/banks"
        className="inline-flex items-center text-gray-600 hover:text-gray-900 mb-6 text-sm"
      >
        <ArrowLeft size={16} className="mr-1" />
        Back to Banks
      </Link>

      <div className="bg-white rounded-xl shadow overflow-hidden">
        <div className="p-6 border-b border-gray-200 flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-gray-100 flex items-center justify-center">
            <Landmark className="text-gray-600" size={24} />
          </div>
          <div className="flex-1">
            {editing ? (
              <form onSubmit={handleSave} className="space-y-3">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="text-xl font-bold w-full px-3 py-1 border border-gray-300 rounded"
                  required
                />
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  className="text-gray-500 w-full px-3 py-1 border border-gray-300 rounded uppercase"
                  required
                />
              </form>
            ) : (
              <>
                <h1 className="text-xl font-bold text-gray-900">{bank.name}</h1>
                <p className="text-gray-500">Code: {bank.code}</p>
              </>
            )}
          </div>
          {!editing ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
            >
              Edit
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setName(bank.name);
                  setCode(bank.code);
                  setBranches(
                    bank.branches?.map((br) => ({
                      id: br.id,
                      name: br.name,
                      code: br.code,
                      swiftCode: br.swiftCode ?? "",
                    })) ?? []
                  );
                  setEditing(false);
                }}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={submitting}
                className="px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 disabled:opacity-50 text-sm"
              >
                {submitting ? "Saving..." : "Save"}
              </button>
            </div>
          )}
        </div>

        <div className="p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-medium text-gray-700">Branches</h2>
            {editing && (
              <button
                type="button"
                onClick={addBranch}
                className="text-sm text-gray-600 hover:text-gray-900 inline-flex items-center"
              >
                <Plus size={16} className="mr-1" />
                Add Branch
              </button>
            )}
          </div>

          {editing ? (
            <div className="space-y-3">
              {branches.map((branch, index) => (
                <div
                  key={branch.id ?? index}
                  className="flex flex-wrap gap-3 items-start p-3 bg-gray-50 rounded-lg"
                >
                  <input
                    type="text"
                    value={branch.name}
                    onChange={(e) =>
                      updateBranch(index, "name", e.target.value)
                    }
                    className="flex-1 min-w-[120px] px-3 py-2 border border-gray-300 rounded"
                    placeholder="Branch name"
                  />
                  <input
                    type="text"
                    value={branch.code}
                    onChange={(e) =>
                      updateBranch(index, "code", e.target.value)
                    }
                    className="w-28 px-3 py-2 border border-gray-300 rounded"
                    placeholder="Code"
                  />
                  <input
                    type="text"
                    value={branch.swiftCode}
                    onChange={(e) =>
                      updateBranch(index, "swiftCode", e.target.value)
                    }
                    className="w-32 px-3 py-2 border border-gray-300 rounded"
                    placeholder="SWIFT code"
                  />
                  <button
                    type="button"
                    onClick={() => removeBranch(index)}
                    className="p-2 text-red-600 hover:bg-red-50 rounded"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {bank.branches && bank.branches.length > 0 ? (
                bank.branches.map((br) => (
                  <li
                    key={br.id}
                    className="py-2 flex flex-wrap justify-between items-center gap-2"
                  >
                    <span className="text-gray-900">{br.name}</span>
                    <span className="text-gray-500 text-sm">
                      {br.code}
                      {br.swiftCode && (
                        <span className="ml-2">· SWIFT: {br.swiftCode}</span>
                      )}
                    </span>
                  </li>
                ))
              ) : (
                <li className="py-2 text-gray-500 text-sm">No branches</li>
              )}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
