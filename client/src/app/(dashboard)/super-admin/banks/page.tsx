"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getAllBanks } from "@/api/super-admin";
import type { Bank } from "@/types/bank";
import { Plus, Landmark, ChevronRight } from "lucide-react";
import { toast } from "react-hot-toast";

export default function BanksListPage() {
  const [banks, setBanks] = useState<Bank[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBanks = async () => {
    try {
      setLoading(true);
      const res = await getAllBanks(true);
      if (res?.data) {
        setBanks(Array.isArray(res.data) ? res.data : []);
      } else {
        setBanks([]);
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to load banks";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBanks();
  }, []);

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Manage Banks</h1>
          <p className="text-gray-600 mt-1">
            Create and manage banks and their branches
          </p>
        </div>
        <Link
          href="/super-admin/banks/create"
          className="inline-flex items-center px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors text-sm font-medium"
        >
          <Plus size={18} className="mr-2" />
          Add Bank
        </Link>
      </div>

      {loading && (
        <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">
          Loading banks...
        </div>
      )}

      {error && !loading && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700">
          {error}
        </div>
      )}

      {!loading && !error && banks.length === 0 && (
        <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">
          No banks yet. Create your first bank to get started.
          <Link
            href="/super-admin/banks/create"
            className="mt-4 inline-block text-blue-600 hover:underline"
          >
            Create Bank
          </Link>
        </div>
      )}

      {!loading && !error && banks.length > 0 && (
        <div className="bg-white rounded-xl shadow overflow-hidden">
          <ul className="divide-y divide-gray-200">
            {banks.map((bank) => (
              <li key={bank.id}>
                <Link
                  href={`/super-admin/banks/${bank.id}`}
                  className="flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center">
                      <Landmark className="text-gray-600" size={20} />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{bank.name}</p>
                      <p className="text-sm text-gray-500">
                        Code: {bank.code}
                        {bank.branches && bank.branches.length > 0 && (
                          <span className="ml-2">
                            · {bank.branches.length} branch
                            {bank.branches.length !== 1 ? "es" : ""}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="text-gray-400" size={20} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
