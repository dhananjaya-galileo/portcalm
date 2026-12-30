"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import {
  getDepartments,
  getCandidatesByDepartment,
  assignSupervisor,
} from "@/api/onboarding-division";
import { UserPlus, Users, Search, ChevronDown, X } from "lucide-react";
import toast from "react-hot-toast";
import DepartmentDropdown from "@/components/common/DepartmentDropdown";
import { formatDepartmentName } from "@/utils/slug-id";

type Department = { id: string; name: string };
type DesignationObj = { id?: string; title?: string; level?: string };
type Candidate = {
  id: string;
  employeeId?: string;
  fullName?: string;
  employeeNo?: string;
  email?: string;
  workEmail?: string;
  designation?: string | DesignationObj;
  activeCarder?: boolean;
  isExpat?: boolean;
  isSupervisor?: boolean;
  subordinateMappings?: { id: string, supervisor?: { name: string, email: string } }[];
};

function getCandidateEmail(c: Candidate): string {
  return c.email ?? c.workEmail ?? "";
}

function getDesignationLabel(d: Candidate["designation"]): string {
  if (!d) return "—";
  if (typeof d === "string") return d;
  return (d as DesignationObj)?.title ?? "—";
}

export default function AssignSupervisorPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loadingDepts, setLoadingDepts] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState("");
  const [selectedSupervisor, setSelectedSupervisor] =
    useState<Candidate | null>(null);
  const [supervisorSearchQuery, setSupervisorSearchQuery] = useState("");
  const [supervisorDropdownOpen, setSupervisorDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDesignationId, setSelectedDesignationId] = useState("");
  const [selectedSubordinateIds, setSelectedSubordinateIds] = useState<
    Set<string>
  >(new Set());
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const supervisorDropdownRef = useRef<HTMLDivElement>(null);

  const supervisorEmail = selectedSupervisor
    ? getCandidateEmail(selectedSupervisor)
    : "";

  const potentialSupervisors = useMemo(() => {
    return candidates.filter((c) => {
      const email = getCandidateEmail(c);
      return email && !selectedSubordinateIds.has(c.id);
    });
  }, [candidates, selectedSubordinateIds]);

  const filteredSupervisors = useMemo(() => {
    if (!supervisorSearchQuery.trim()) return potentialSupervisors;
    const q = supervisorSearchQuery.trim().toLowerCase();
    return potentialSupervisors.filter(
      (c) =>
        (c.fullName ?? "").toLowerCase().includes(q) ||
        (c.employeeId ?? "").toLowerCase().includes(q) ||
        (c.employeeNo ?? "").toLowerCase().includes(q) ||
        getCandidateEmail(c).toLowerCase().includes(q),
    );
  }, [potentialSupervisors, supervisorSearchQuery]);

  const designations = useMemo(() => {
    const seen = new Map<string, string>();
    candidates.forEach((c) => {
      const label = getDesignationLabel(c.designation);
      const des = c.designation as DesignationObj | undefined;
      const id = des?.id ?? label;
      if (id && !seen.has(id)) seen.set(id, label);
    });
    return Array.from(seen.entries())
      .map(([id, title]) => ({ id, title }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    let list = [...candidates];

    // 🛡️ Always remove the selected supervisor from the subordinate list
    if (selectedSupervisor) {
      list = list.filter((c) => c.id !== selectedSupervisor.id);
    }

    // 🛡️ Assignment filter:
    // - No supervisor selected  → only show employees with NO supervisor
    // - Supervisor A selected   → show unassigned + those already under Supervisor A
    //                           → HIDE anyone assigned to a different supervisor
    list = list.filter((c) => {
      const mappings = c.subordinateMappings || [];
      if (mappings.length === 0) return true; // unassigned — always show

      if (!selectedSupervisor) return false; // no supervisor chosen — hide assigned ones

      // supervisor chosen — only show if assigned to THIS supervisor
      return mappings.some(
        (m) => m.supervisor?.email === getCandidateEmail(selectedSupervisor)
      );
    });

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (c) =>
          (c.fullName ?? "").toLowerCase().includes(q) ||
          (c.employeeId ?? "").toLowerCase().includes(q) ||
          (c.employeeNo ?? "").toLowerCase().includes(q) ||
          getDesignationLabel(c.designation).toLowerCase().includes(q),
      );
    }
    if (selectedDesignationId) {
      list = list.filter((c) => {
        const des = c.designation as DesignationObj | undefined;
        const id = des?.id ?? getDesignationLabel(c.designation);
        return id === selectedDesignationId;
      });
    }
    return list;
  }, [candidates, searchQuery, selectedDesignationId, selectedSupervisor]);


  useEffect(() => {
    const fetchDepts = async () => {
      setLoadingDepts(true);
      try {
        const res = await getDepartments();
        const data = res?.data ?? res;
        const list = Array.isArray(data) ? data : (data?.departments ?? []);
        setDepartments(
          list
            .map((d: any) => ({
              id: d.id,
              name: formatDepartmentName(d.name ?? d.id) || d.id,
            }))
            .filter((d: any) => d.name.toLowerCase() !== "not available"),
        );
      } catch (err) {
        toast.error("Failed to load departments");
      } finally {
        setLoadingDepts(false);
      }
    };
    fetchDepts();
  }, []);

  useEffect(() => {
    if (!selectedDeptId) {
      setCandidates([]);
      setSelectedSubordinateIds(new Set());
      setSelectedSupervisor(null);
      setSearchQuery("");
      setSelectedDesignationId("");
      return;
    }
    const fetch = async () => {
      setLoadingCandidates(true);
      try {
        const res = await getCandidatesByDepartment(selectedDeptId);
        const data = res?.data ?? res;
        const list = Array.isArray(data) ? data : [];
        setCandidates(list);
        setSelectedSubordinateIds(new Set());
        setSelectedSupervisor(null);
        setSearchQuery("");
        setSelectedDesignationId("");
      } catch (err) {
        toast.error("Failed to load candidates");
        setCandidates([]);
      } finally {
        setLoadingCandidates(false);
      }
    };
    fetch();
  }, [selectedDeptId]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        supervisorDropdownRef.current &&
        !supervisorDropdownRef.current.contains(e.target as Node)
      ) {
        setSupervisorDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const toggleSubordinate = (id: string) => {
    setSelectedSubordinateIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectableCandidates = useMemo(() => {
    return filteredCandidates.filter(c => {
      const isAlreadyAssigned = (c.subordinateMappings || []).length > 0;
      const isInactive = !c.activeCarder;
      return !isAlreadyAssigned && !isInactive && !c.isSupervisor;
    });
  }, [filteredCandidates]);

  const selectAll = () => {
    if (selectedSubordinateIds.size === selectableCandidates.length && selectableCandidates.length > 0) {
      setSelectedSubordinateIds(new Set());
    } else {
      setSelectedSubordinateIds(new Set(selectableCandidates.map((c) => c.id)));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supervisorEmail.trim()) {
      toast.error("Please select a supervisor");
      return;
    }
    if (selectedSubordinateIds.size === 0) {
      toast.error("Select at least one subordinate");
      return;
    }
    if (!selectedDeptId) {
      toast.error("Select a department");
      return;
    }
    setSubmitting(true);
    try {
      const res = await assignSupervisor({
        supervisorEmail: supervisorEmail.trim(),
        subordinateIds: Array.from(selectedSubordinateIds),
        departmentId: selectedDeptId,
      });
      if (res?.success) {
        toast.success(res?.message ?? "Supervisor assigned successfully");
        setSelectedSupervisor(null);
        setSelectedSubordinateIds(new Set());
      } else {
        toast.error(res?.message ?? "Failed to assign supervisor");
      }
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to assign supervisor");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6 space-y-6">
      <div>
        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-medium border border-blue-100 mb-2">
          <UserPlus className="h-3 w-3" />
          Division ER
        </span>
        <h1 className="text-2xl font-bold text-gray-900">Assign Supervisor</h1>
        <p className="text-sm text-gray-600 mt-1">
          Assign a supervisor to subordinates by department.
        </p>
        <a
          href="/division-er/assigned-supervisors"
          className="inline-flex items-center gap-1 mt-2 text-sm text-blue-600 hover:text-blue-700 font-medium"
        >
          View employees who already have a supervisor →
        </a>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5 space-y-4">
          <h2 className="text-base font-semibold text-gray-900">
            Configuration
          </h2>

          <DepartmentDropdown
            departments={departments}
            value={selectedDeptId}
            onChange={setSelectedDeptId}
            label="Department"
            placeholder="Select department"
            loading={loadingDepts}
            showRequiredIndicator={false}
            className="w-full max-w-md rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
          />

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Supervisor
            </label>
            <div className="relative max-w-md" ref={supervisorDropdownRef}>
              <div
                className="flex items-center gap-2 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 cursor-text"
                onClick={() => setSupervisorDropdownOpen(true)}
              >
                <Search className="h-4 w-4 text-gray-400 shrink-0" />
                <input
                  type="text"
                  value={
                    supervisorDropdownOpen
                      ? supervisorSearchQuery
                      : selectedSupervisor
                        ? `${selectedSupervisor.fullName ?? ""} (${getCandidateEmail(selectedSupervisor)})`
                        : ""
                  }
                  onChange={(e) => {
                    setSupervisorSearchQuery(e.target.value);
                    setSupervisorDropdownOpen(true);
                  }}
                  onFocus={() => setSupervisorDropdownOpen(true)}
                  placeholder="Search by name, email, or ID..."
                  className="flex-1 min-w-0 border-0 bg-transparent p-0 focus:ring-0 focus:outline-none"
                />
                {selectedSupervisor && !supervisorDropdownOpen ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedSupervisor(null);
                    }}
                    className="shrink-0 p-0.5 rounded hover:bg-gray-100 text-gray-500"
                    aria-label="Clear supervisor"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : (
                  <ChevronDown
                    className={`h-4 w-4 text-gray-400 shrink-0 transition-transform ${supervisorDropdownOpen ? "rotate-180" : ""}`}
                  />
                )}
              </div>
              {supervisorDropdownOpen && (
                <div className="absolute z-10 mt-1 w-full max-h-60 overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg">
                  {!selectedDeptId || loadingCandidates ? (
                    <div className="px-3 py-4 text-sm text-gray-500">
                      Select a department first
                    </div>
                  ) : potentialSupervisors.length === 0 ? (
                    <div className="px-3 py-4 text-sm text-gray-500">
                      No employees with email in this department
                    </div>
                  ) : filteredSupervisors.length === 0 ? (
                    <div className="px-3 py-4 text-sm text-gray-500">
                      No matches
                    </div>
                  ) : (
                    filteredSupervisors.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        disabled={!c.activeCarder}
                        onClick={() => {
                          setSelectedSupervisor(c);
                          setSupervisorSearchQuery("");
                          setSupervisorDropdownOpen(false);
                          // 🛡️ If they were checked as a subordinate, uncheck them
                          setSelectedSubordinateIds((prev) => {
                            const next = new Set(prev);
                            next.delete(c.id);
                            return next;
                          });
                        }}
                        className={`w-full text-left px-3 py-2 text-sm flex flex-col gap-0.5 border-b border-gray-50 last:border-0 ${!c.activeCarder
                            ? "opacity-60 cursor-not-allowed bg-gray-50"
                            : "hover:bg-blue-50"
                          }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="font-medium text-gray-900">
                            {c.fullName ?? "—"}
                          </span>
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${c.activeCarder ? "bg-green-500" : "bg-red-500"
                              }`}
                            title={c.activeCarder ? "Active" : "Inactive"}
                          />
                        </div>
                        <span className="text-xs text-gray-500">
                          {getCandidateEmail(c)} • {c.employeeNo ?? ""}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Select from employees in this department
            </p>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="text-base font-semibold text-gray-900">
              Subordinates
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by name, ID..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-gray-300 text-sm w-48 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <select
                value={selectedDesignationId}
                onChange={(e) => setSelectedDesignationId(e.target.value)}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm w-40 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              >
                <option value="">All designations</option>
                {designations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
              {selectableCandidates.length > 0 && (
                <button
                  type="button"
                  onClick={selectAll}
                  className="text-sm text-blue-600 hover:text-blue-700 font-medium"
                >
                  {selectedSubordinateIds.size === selectableCandidates.length
                    ? "Deselect all"
                    : "Select all"}
                </button>
              )}
            </div>
          </div>

          {!selectedDeptId ? (
            <p className="text-sm text-gray-500">
              Select a department to load candidates.
            </p>
          ) : loadingCandidates ? (
            <p className="text-sm text-gray-500">Loading candidates...</p>
          ) : candidates.length === 0 ? (
            <p className="text-sm text-gray-500">
              No candidates in this department.
            </p>
          ) : filteredCandidates.length === 0 ? (
            <p className="text-sm text-gray-500">
              No matches for your search or filter.
            </p>
          ) : (
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="w-10 px-4 py-3 text-left"></th>
                    <th className="px-4 py-3 text-left font-medium">
                      Employee
                    </th>
                    <th className="px-4 py-3 text-left font-medium">
                      Employee No
                    </th>
                    <th className="px-4 py-3 text-left font-medium">
                      Employee Status
                    </th>
                    <th className="px-4 py-3 text-left font-medium">
                      Employee Type
                    </th>
                    <th className="px-4 py-3 text-left font-medium">
                      Designation
                    </th>
                    <th className="px-4 py-3 text-left font-medium">
                      Supervisor Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                   {filteredCandidates.map((c) => {
                    // Check if this employee is specifically assigned to the currently selected supervisor
                    const isAlreadyAssigned = selectedSupervisor
                      ? (c.subordinateMappings || []).some(
                          (m) => m.supervisor?.email === getCandidateEmail(selectedSupervisor)
                        )
                      : false;
                    const isInactive = !c.activeCarder;
                    const disabled = isAlreadyAssigned || isInactive || !!c.isSupervisor;
                    return (
                      <tr
                        key={c.id}
                        className={`border-t border-gray-100 ${disabled ? "bg-gray-50 opacity-60" : "hover:bg-gray-50"}`}
                      >
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selectedSubordinateIds.has(c.id) || isAlreadyAssigned}
                            disabled={disabled}
                            onChange={() => toggleSubordinate(c.id)}
                            className="rounded border-gray-300"
                          />
                        </td>
                        <td className="px-4 py-3 font-medium text-gray-900">
                          {c.fullName ?? "—"}
                          {isAlreadyAssigned && (
                            <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-100 text-blue-700">
                              Already assigned
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-700">
                          {c.employeeNo ?? "—"}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${c.activeCarder
                                ? "bg-green-100 text-green-800"
                                : "bg-red-100 text-red-800"
                              }`}
                          >
                            {c.activeCarder ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-700">
                          {c.isExpat ? "Expat" : "Local"}
                        </td>
                        <td className="px-4 py-3 text-gray-700">
                          {getDesignationLabel(c.designation)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${c.isSupervisor
                                ? "bg-purple-100 text-purple-800"
                                : "bg-gray-100 text-gray-500"
                              }`}
                          >
                            {c.isSupervisor ? "Yes" : "No"}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={
              submitting ||
              selectedSubordinateIds.size === 0 ||
              !supervisorEmail
            }
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Users className="h-4 w-4" />
            {submitting ? "Assigning..." : "Assign Supervisor"}
          </button>
        </div>
      </form>
    </div>
  );
}