"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Search, Users, Mail, Pencil, Loader2, AlertCircle } from "lucide-react";
import { getCentralEmployeeList } from "@/api/central-employee";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function EmployeeMasterSearchPage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const handleSearch = useCallback(async () => {
    const q = query.trim();
    if (!q) return;
    setLoading(true);
    setError(null);
    setSearched(true);
    try {
      const res = await getCentralEmployeeList({ search: q, limit: 20, page: 1 });
      setResults(res?.data?.employees ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed");
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, [query]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <div className="space-y-6">
        {/* Header */}
        <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-lg shadow-slate-200/50">
          <div className="absolute inset-0 bg-gradient-to-br from-slate-800/5 via-transparent to-blue-500/5" />
          <div className="relative p-6 sm:p-8">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-700 to-slate-800 shadow-lg">
                <Users className="h-7 w-7 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                  Employee Master — Search & Edit
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  Search by email address or passport / NIC number, then edit the employee record
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Search bar */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="text"
                placeholder="Search by email or passport / NIC number..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                className="h-11 pl-10 border-slate-200 focus-visible:ring-slate-400"
              />
            </div>
            <Button
              onClick={handleSearch}
              disabled={loading || !query.trim()}
              className="h-11 px-6 bg-blue-700 hover:bg-blue-800 text-white"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
            </Button>
          </div>
        </div>

        {/* Results */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          {error && (
            <div className="m-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center py-20">
              <Loader2 className="h-10 w-10 animate-spin text-slate-400" />
              <p className="mt-3 text-sm text-slate-500">Searching...</p>
            </div>
          ) : results.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80">
                    <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Employee</th>
                    <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Email</th>
                    <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Passport / NIC</th>
                    <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Status</th>
                    <th className="px-6 py-4 text-right text-xs font-semibold uppercase tracking-wider text-slate-600">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {results.map((emp) => (
                    <tr key={emp.id} className="transition-colors hover:bg-slate-50/60">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-100 to-slate-200/80">
                            <Users className="h-5 w-5 text-slate-600" />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">
                              {emp.fullName ?? emp.nameWithInitials ?? "—"}
                            </p>
                            <p className="text-xs text-slate-500">
                              {emp.employeeNo ?? emp.employeeId ?? "—"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2 text-sm text-slate-700">
                          <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          {emp.email ?? "—"}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-700">
                        {emp.nicOrPassport ?? "—"}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                            emp.employeeStatus === "ACTIVE"
                              ? "bg-emerald-100 text-emerald-800"
                              : emp.employeeStatus === "INACTIVE" || emp.employeeStatus === "TERMINATED"
                              ? "bg-red-100 text-red-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {emp.employeeStatus ?? "—"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-2 border-slate-300 hover:bg-slate-50"
                          onClick={() =>
                            router.push(`/super-admin/employee-master/${emp.id}/edit`)
                          }
                        >
                          <Pencil className="h-4 w-4" />
                          Edit
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : searched && !loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <Users className="h-14 w-14 text-slate-300" />
              <p className="mt-4 text-base font-medium text-slate-700">No employees found</p>
              <p className="mt-1 text-sm text-slate-500">Try a different email or passport number</p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <Search className="h-14 w-14 text-slate-300" />
              <p className="mt-4 text-base font-medium text-slate-700">Search for an employee</p>
              <p className="mt-1 text-sm text-slate-500">Enter an email or passport / NIC number above</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
