"use client";

import { useEffect, useState } from "react";
// import { extractLobNumber } from "@/utils/lob-code";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from "@/components/ui/sheet";
import {
  Building2,
  Users,
  Loader2,
  ChevronDown,
  Mail,
  Briefcase,
  User,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { ApiDivision, SubDivision } from "@/types/division-data";
import {
  getExecutiveUsersByRole,
  bulkUpdateSubdivisions,
  SubDivisionBulkUpdateItem,
} from "@/api/executives";

const ROLES = [
  { key: "hrbp", label: "HRBP", apiRole: "HRBP" },
  { key: "hrbpHead", label: "HRBP Head", apiRole: "HRBP_HEAD" },
  { key: "divisionHead", label: "Division Head", apiRole: "DIVISION_HEAD" },
  { key: "divisionEr", label: "Division ER", apiRole: "DIVISION_ER" },
] as const;

type RoleKey = (typeof ROLES)[number]["key"];

/** Only Division Head & ER must be unique per sub-division; HRBP roles may repeat. */
const ROLES_UNIQUE_ACROSS_SUBDIVISIONS = new Set<RoleKey>([
  "divisionHead",
  "divisionEr",
]);

type UserOption = { id: string; name: string };

interface DivisionHrAssignmentSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  division: ApiDivision | null;
  loading: boolean;
  onSaved: () => void;
}

export default function DivisionHrAssignmentSheet({
  open,
  onOpenChange,
  division,
  loading,
  onSaved,
}: DivisionHrAssignmentSheetProps) {
  const [usersByRole, setUsersByRole] = useState<
    Partial<Record<RoleKey, UserOption[]>>
  >({});
  const [roleLoading, setRoleLoading] = useState<
    Partial<Record<RoleKey, boolean>>
  >({});
  const [assignments, setAssignments] = useState<
    Record<
      string,
      {
        hrbpId: string;
        hrbpHeadId: string;
        divisionHeadId: string;
        divisionErId: string;
      }
    >
  >({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const fetch = async () => {
      for (const { key, apiRole } of ROLES) {
        setRoleLoading((prev) => ({ ...prev, [key]: true }));
        try {
          const res = await getExecutiveUsersByRole(apiRole);
          const list = Array.isArray(res?.data) ? res.data : [];
          setUsersByRole((prev) => ({
            ...prev,
            [key]: list.map((u: { id: string; name: string }) => ({
              id: u.id,
              name: u.name,
            })),
          }));
        } catch {
          setUsersByRole((prev) => ({ ...prev, [key]: [] }));
        } finally {
          setRoleLoading((prev) => ({ ...prev, [key]: false }));
        }
      }
    };
    fetch();
  }, [open]);

  useEffect(() => {
    if (!division?.subDivisions?.length) {
      setAssignments({});
      return;
    }
    const next: typeof assignments = {};
    division.subDivisions.forEach((sub: SubDivision) => {
      next[sub.id] = {
        hrbpId: sub.hrbpId ?? "",
        hrbpHeadId: sub.hrbpHeadId ?? "",
        divisionHeadId: sub.divisionHeadId ?? "",
        divisionErId: sub.divisionErId ?? "",
      };
    });
    setAssignments(next);
  }, [division?.id, division?.subDivisions]);

  const fieldToIdKey: Record<
    RoleKey,
    "hrbpId" | "hrbpHeadId" | "divisionHeadId" | "divisionErId"
  > = {
    hrbp: "hrbpId",
    hrbpHead: "hrbpHeadId",
    divisionHead: "divisionHeadId",
    divisionEr: "divisionErId",
  };

  const handleAssignmentChange = (
    subId: string,
    field: RoleKey,
    value: string
  ) => {
    const idKey = fieldToIdKey[field];
    setAssignments((prev) => ({
      ...prev,
      [subId]: {
        ...(prev[subId] ?? {
          hrbpId: "",
          hrbpHeadId: "",
          divisionHeadId: "",
          divisionErId: "",
        }),
        [idKey]: value,
      },
    }));
  };

  const getAssignment = (subId: string, field: RoleKey) => {
    const idKey = fieldToIdKey[field];
    return assignments[subId]?.[idKey] ?? "";
  };

  const getAssignedIdsForRole = (field: RoleKey) => {
    const idKey = fieldToIdKey[field];
    return Object.values(assignments)
      .map((a) => (a ? (a as any)[idKey] : ""))
      .filter((id): id is string => !!id);
  };

  const handleSave = async () => {
    if (!division?.subDivisions?.length) return;
    setSaving(true);
    try {
      const subdivisions: SubDivisionBulkUpdateItem[] =
        division.subDivisions.map((sub: SubDivision) => ({
          id: sub.id,
          lobCode: sub.lobCode,
          hrbpId: getAssignment(sub.id, "hrbp") || null,
          hrbpHeadId: getAssignment(sub.id, "hrbpHead") || null,
          divisionHeadId: getAssignment(sub.id, "divisionHead") || null,
          divisionErId: getAssignment(sub.id, "divisionEr") || null,
        }));

      const res = await bulkUpdateSubdivisions({ subdivisions });

      // Align handling with full-page DivisionHrAssignmentPage
      const data = res as {
        success?: boolean;
        message?: string;
        data?: {
          totalUpdated?: number;
          failed?: Array<{ lobCode?: string; reason?: string }>;
        };
      };

      const totalUpdated = data?.data?.totalUpdated ?? 0;
      const failed = data?.data?.failed ?? [];

      if (failed.length === 0) {
        toast.success(
          data?.message ??
            `HR assignments updated for ${totalUpdated} sub-division(s).`
        );
        // Let parent refresh division list/details
        onSaved();
        return;
      }

      if (failed.length > 0) {
        const reasonStr = (r: unknown): string =>
          typeof r === "string"
            ? r
            : r && typeof r === "object"
            ? JSON.stringify(r)
            : "Failed";
        const reasons = failed
          .map((f) => `${f.lobCode ?? "Sub-division"}: ${reasonStr(f.reason)}`)
          .join("; ");
        toast.error(
          `Some assignments could not be saved. ${reasons}${
            totalUpdated > 0
              ? ` ${totalUpdated} sub-division(s) were updated.`
              : ""
          }`
        );
        // If we updated at least one subdivision, also notify parent to refresh
        if (totalUpdated > 0) {
          onSaved();
        }
        return;
      }

      toast.error(data?.message ?? "Update failed. Please try again.");
    } catch (e: unknown) {
      const msg =
        e instanceof Error
          ? e.message
          : typeof e === "object" && e !== null && "message" in e
          ? String((e as { message?: unknown }).message)
          : "Failed to save HR assignments";
      toast.error(
        typeof msg === "string" ? msg : "Failed to save HR assignments"
      );
    } finally {
      setSaving(false);
    }
  };

  const subCount = division?.subDivisions?.length ?? 0;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col border-slate-200 bg-slate-50/30 p-0 sm:max-w-3xl"
      >
        <SheetHeader className="shrink-0 border-b border-slate-200 bg-white px-6 py-5">
          <SheetTitle className="flex items-center gap-3 text-left">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-lg font-semibold text-slate-900">
                Division details & HR assignment
              </span>
              {division && (
                <span className="mt-0.5 block text-sm font-normal text-slate-500">
                  {subCount} sub-division{subCount !== 1 ? "s" : ""}
                </span>
              )}
            </div>
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-24">
              <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
              <p className="mt-4 text-sm text-slate-500">
                Loading division details...
              </p>
            </div>
          ) : !division ? (
            <div className="flex flex-col items-center justify-center py-24 text-center">
              <p className="text-slate-600">
                Select a division to view details.
              </p>
            </div>
          ) : (
            <div className="space-y-6 p-6">
              {/* Company card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-600">
                  <Building2 className="h-4 w-4 text-indigo-600" />
                  Company
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Company name
                    </p>
                    <p className="mt-0.5 font-semibold text-slate-900">
                      {division.companyName}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Product code
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-slate-800">
                      <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                      {division.productCode}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">Owner</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-slate-800">
                      <User className="h-3.5 w-3.5 text-slate-400" />
                      {division.ownerName}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">Email</p>
                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-slate-800">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      {division.email}
                    </p>
                  </div>
                </div>
              </div>

              {/* Sub-divisions table */}
              <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                <div className="border-b border-slate-100 bg-slate-50/80 px-4 py-3 sm:px-5">
                  <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-600">
                    <Users className="h-4 w-4 text-indigo-600" />
                    Assign HR to sub-divisions
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/50">
                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 sm:px-5">
                          LOB / Name
                        </th>
                        {ROLES.map(({ label }) => (
                          <th
                            key={label}
                            className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 sm:px-4"
                          >
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {division.subDivisions?.map(
                        (sub: SubDivision, idx: number) => (
                          <tr
                            key={sub.id}
                            className={
                              idx % 2 === 0 ? "bg-white" : "bg-slate-50/50"
                            }
                          >
                            <td className="px-4 py-3 sm:px-5">
                              <p className="font-medium text-slate-900">
                                {sub.lobCode}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {sub.lobName}
                              </p>
                            </td>
                            {ROLES.map(({ key, label }) => {
                              const currentId = getAssignment(sub.id, key);
                              const takenIds = ROLES_UNIQUE_ACROSS_SUBDIVISIONS.has(
                                key,
                              )
                                ? getAssignedIdsForRole(key).filter(
                                    (id) => id && id !== currentId,
                                  )
                                : [];

                              const baseList = (usersByRole[key] ?? []).filter(
                                (u) => !takenIds.includes(u.id)
                              );
                              const ref =
                                key === "hrbp"
                                  ? sub.hrbp
                                  : key === "hrbpHead"
                                  ? sub.hrbpHead
                                  : key === "divisionHead"
                                  ? sub.divisionHead
                                  : sub.divisionEr;
                              const options =
                                currentId &&
                                !baseList.some((u) => u.id === currentId)
                                  ? [
                                      ...baseList,
                                      {
                                        id: currentId,
                                        name: ref?.name ?? currentId,
                                      },
                                    ]
                                  : baseList;
                              return (
                                <td key={key} className="px-3 py-3 sm:px-4">
                                  <div className="relative">
                                    <select
                                      value={getAssignment(sub.id, key)}
                                      onChange={(e) =>
                                        handleAssignmentChange(
                                          sub.id,
                                          key,
                                          e.target.value
                                        )
                                      }
                                      className="min-h-[38px] w-full appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-9 text-slate-800 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                    >
                                      <option value="">
                                        {roleLoading[key]
                                          ? "Loading..."
                                          : `Select ${label}`}
                                      </option>
                                      {options.map((u) => (
                                        <option key={u.id} value={u.id}>
                                          {u.name}
                                        </option>
                                      ))}
                                    </select>
                                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {division && subCount > 0 && (
          <SheetFooter className="shrink-0 border-t border-slate-200 bg-white px-6 py-4">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50 sm:w-auto"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save HR assignment
            </button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
