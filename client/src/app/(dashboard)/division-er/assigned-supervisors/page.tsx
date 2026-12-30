"use client";

import { useEffect, useMemo, useState } from "react";
import { getAssignedSupervisors } from "@/api/onboarding-division";
import { formatDepartmentName } from "@/utils/slug-id";
import { Users, Search } from "lucide-react";
import PaginationComponent from "@/components/modules/hrbp/ui/PaginationComponent";

type AssignedMapping = {
  id: string;
  supervisorId: string;
  subordinateId: string;
  divisionCode: string;
  subdivisionCode: string;
  departmentId: string;
  createdAt: string;
  supervisor: {
    id: string;
    email: string;
    name: string | null;
  };
  subordinate: {
    id: string;
    fullName: string;
    employeeId: string;
    employeeNo?: string | null;
    email: string;
    isExpat?: boolean | null;
    designation?: { id: string; title: string };
    department?: { id: string; name: string };
  };
};

export default function AssignedSupervisorsPage() {
  const [data, setData] = useState<AssignedMapping[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [designationFilter, setDesignationFilter] = useState("all");

  // Fetch all assigned supervisors once
  useEffect(() => {
    const fetch = async () => {
      setLoading(true);
      try {
        const res = await getAssignedSupervisors();
        const raw = res?.data ?? res ?? [];
        setData(Array.isArray(raw) ? raw : []);
      } catch (err) {
        console.error(err);
        setData([]);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, []);

  // Derived filter options
  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    data.forEach((m) => {
      const name = m.subordinate?.department?.name;
      if (name) set.add(name);
    });
    return ["all", ...Array.from(set).filter(n => n.toLowerCase() !== "not available").sort()];
  }, [data]);

  const designationOptions = useMemo(() => {
    const set = new Set<string>();
    data.forEach((m) => {
      const title = m.subordinate?.designation?.title;
      if (title) set.add(title);
    });
    return ["all", ...Array.from(set).sort()];
  }, [data]);

  // Apply search + department + designation filters
  const filteredData = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.filter((m) => {
      if (
        departmentFilter !== "all" &&
        (m.subordinate?.department?.name ?? "") !== departmentFilter
      ) {
        return false;
      }

      if (
        designationFilter !== "all" &&
        (m.subordinate?.designation?.title ?? "") !== designationFilter
      ) {
        return false;
      }

      if (!q) return true;

      return (
        (m.subordinate?.fullName ?? "").toLowerCase().includes(q) ||
        (m.subordinate?.employeeId ?? "").toLowerCase().includes(q) ||
        (m.subordinate?.employeeNo ?? "").toLowerCase().includes(q) ||
        (m.subordinate?.email ?? "").toLowerCase().includes(q) ||
        (m.supervisor?.name ?? "").toLowerCase().includes(q) ||
        (m.supervisor?.email ?? "").toLowerCase().includes(q) ||
        (m.subordinate?.designation?.title ?? "").toLowerCase().includes(q) ||
        (m.subordinate?.department?.name ?? "").toLowerCase().includes(q)
      );
    });
  }, [data, searchQuery, departmentFilter, designationFilter]);

  // Pagination over filtered data
  const total = filteredData.length;
  const totalPages = useMemo(
    () => (limit > 0 ? Math.max(1, Math.ceil(total / limit)) : 1),
    [total, limit]
  );
  const paginatedData = useMemo(() => {
    const start = (page - 1) * limit;
    return filteredData.slice(start, start + limit);
  }, [filteredData, page, limit]);

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-6">
      <div>
        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-medium border border-blue-100 mb-2">
          <Users className="h-3 w-3" />
          Division ER
        </span>
        <h1 className="text-2xl font-bold text-gray-900">
          Assigned Supervisors
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          Employees who already have a supervisor assigned.
        </p>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5">
        <div className="flex flex-col gap-4 mb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-gray-900">
              Assigned Employees ({total})
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setPage(1);
                  setSearchQuery(e.target.value);
                }}
                placeholder="Search by name, email, ID..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-gray-300 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Department
              </label>
              <select
                value={departmentFilter}
                onChange={(e) => {
                  setPage(1);
                  setDepartmentFilter(e.target.value);
                }}
                className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                {departmentOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt === "all" ? "All Departments" : opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Designation
              </label>
              <select
                value={designationFilter}
                onChange={(e) => {
                  setPage(1);
                  setDesignationFilter(e.target.value);
                }}
                className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                {designationOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt === "all" ? "All Designations" : opt}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="py-8 text-center text-gray-500">Loading...</div>
        ) : paginatedData.length === 0 ? (
          <div className="py-8 text-center text-gray-500">
            {total === 0
              ? "No assigned supervisors yet."
              : "No matches for your search."}
          </div>
        ) : (
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Employee No</th>
                  <th className="px-4 py-3 text-left font-medium">Employee Name</th>
                  <th className="px-4 py-3 text-left font-medium">Type</th>
                  <th className="px-4 py-3 text-left font-medium">
                    Designation
                  </th>
                  <th className="px-4 py-3 text-left font-medium">
                    Department
                  </th>
                  <th className="px-4 py-3 text-left font-medium">
                    Supervisor
                  </th>
                  <th className="px-4 py-3 text-left font-medium">
                    Supervisor Email
                  </th>
                </tr>
              </thead>
              <tbody>
                {paginatedData.map((m) => (
                  <tr
                    key={m.id}
                    className="border-t border-gray-100 hover:bg-gray-50"
                  >
                    <td className="px-4 py-3 font-semibold text-gray-900">
                      {m.subordinate?.employeeNo ?? m.subordinate?.employeeId ?? "—"}
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-700">
                      {m.subordinate?.fullName ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      {m.subordinate?.isExpat ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100 shadow-xs">
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                          Expat
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100 shadow-xs">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Local
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {m.subordinate?.designation?.title ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {formatDepartmentName(m.subordinate?.department?.name) ||
                        "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {m.supervisor?.name ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {m.supervisor?.email ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <PaginationComponent
        currentPage={page}
        totalPages={totalPages}
        itemsPerPage={limit}
        totalItems={total}
        onPageChange={setPage}
        onItemsPerPageChange={(value) => {
          setPage(1);
          setLimit(value);
        }}
        itemsPerPageOptions={[5, 10, 20, 50]}
        showItemsPerPage={true}
        showInfo={true}
        className="mt-4 border border-gray-200 bg-white rounded-2xl"
      />
    </div>
  );
}
