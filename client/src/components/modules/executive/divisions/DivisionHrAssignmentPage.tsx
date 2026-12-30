"use client";

import { useEffect, useState, useMemo, Fragment } from "react";
// import { extractLobNumber } from "@/utils/lob-code";
import Link from "next/link";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import { useParams, useRouter } from "next/navigation";
import {
  Building2,
  Users,
  Loader2,
  Mail,
  Briefcase,
  User,
  ArrowLeft,
  MapPin,
  Phone,
  FileText,
  Globe,
  DollarSign,
  Tag,
  LayoutDashboard,
  CreditCard,
  Hash,
  Save,
  Clock,
  FlaskConical,
  X,
  AlertTriangle,
} from "lucide-react";
import Select from "react-select";
import { toast } from "react-hot-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ModalPortal } from "@/components/ui/modal-portal";
import { getFinanceDivisionById } from "@/api/finance";
import { markDivisionAsTest, getDivisionTestImpact, DivisionTestImpact } from "@/api/super-admin";
import {
  ApiDivision,
  SubDivision,
  FeeStructure,
  DivisionFee,
  UserRef,
} from "@/types/division-data";
import {
  getExecutiveUsersByRole,
  bulkUpdateSubdivisions,
  SubDivisionBulkUpdateItem,
} from "@/api/executives";
import { updateSubDivisionEmployeeIdRange, updateSubDivisionShiftTime } from "@/api/super-admin";
import { extractId } from "@/utils/slug-id";

const ROLES = [
  { key: "hrbp", label: "HRBP (multiple)", apiRole: "HRBP" },
  { key: "hrbpHead", label: "HRBP Head", apiRole: "HRBP_HEAD" },
  {
    key: "clientServiceHead",
    label: "Client Service Head",
    apiRole: "CLIENT_SERVICE_HEAD",
  },
  {
    key: "clientServiceTeam",
    label: "Client Service Team (multiple)",
    apiRole: "CLIENT_SERVICE_TEAM",
  },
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

/** Roles with several people per sub-division, and where their list is kept. */
const MULTI_ROLE_FIELDS = {
  hrbp: "hrbpIds",
  clientServiceTeam: "clientServiceTeamIds",
} as const;
type MultiRoleKey = keyof typeof MULTI_ROLE_FIELDS;
const isMultiRole = (key: RoleKey): key is MultiRoleKey => key in MULTI_ROLE_FIELDS;

/** Current Client Service Team: the member list plus the legacy single field. */
function currentTeamIds(sub: SubDivision): string[] {
  return [
    ...new Set([
      ...(sub.clientServiceTeamMembers ?? []).map((m) => m.userId),
      ...(sub.clientServiceTeamId ? [sub.clientServiceTeamId] : []),
    ]),
  ];
}

/** Current HRBPs: the primary (hrbpId) first, then the additional members. */
function currentHrbpIds(sub: SubDivision): string[] {
  return [
    ...new Set([
      ...(sub.hrbpId ? [sub.hrbpId] : []),
      ...(sub.hrbpMembers ?? []).map((m) => m.userId),
    ]),
  ];
}

// Convert "HH:MM" (24h) to "H:MM AM/PM"
function toAmPm(time: string): string {
  const [hStr, mStr] = time.split(":");
  const h = parseInt(hStr, 10);
  const m = mStr ?? "00";
  const period = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${m} ${period}`;
}

// Convert "HH:MM-HH:MM" (or "HH:MM – HH:MM", "HH:MM - HH:MM") to "H:MM AM - H:MM PM"
function formatShiftRange(shift: string): string {
  const match = shift.match(/^(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})$/);
  if (!match) return shift;
  const pad = (t: string) => t.length === 4 ? `0${t}` : t; // ensure HH:MM for toAmPm
  return `${toAmPm(pad(match[1]))} - ${toAmPm(pad(match[2]))}`;
}

// Format shiftTime (API may return string or string[])
function formatShiftTime(shiftTime: string | string[] | undefined): string {
  if (!shiftTime) return "—";
  if (Array.isArray(shiftTime))
    return shiftTime.length ? shiftTime.join(", ") : "—";
  return shiftTime;
}

function parseShiftTime(shiftStr: string | undefined): { start: string; end: string } {
  if (!shiftStr) return { start: "09:00", end: "18:00" };
  const match = shiftStr.match(/^(\d{2}:\d{2})-(\d{2}:\d{2})$/);
  if (match) return { start: match[1], end: match[2] };
  return { start: "09:00", end: "18:00" };
}

/** Normalize any thrown value to a single string for display (avoids "[object Object]"). */
function getErrorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  if (e && typeof e === "object" && "message" in e) {
    const m = (e as { message?: unknown }).message;
    if (typeof m === "string") return m;
  }
  if (Array.isArray(e)) {
    return e
      .map((x) => (typeof x === "string" ? x : getErrorMessage(x)))
      .join("; ");
  }
  return "An unexpected error occurred. Please try again.";
}

// Searchable select styles (user-friendly, matches page theme)
const selectStyles = {
  control: (base: object, state: { isFocused: boolean }) => ({
    ...base,
    minHeight: 40,
    borderRadius: "0.5rem",
    borderColor: state.isFocused ? "#6366f1" : "#e2e8f0",
    boxShadow: state.isFocused ? "0 0 0 2px rgba(99, 102, 241, 0.2)" : "none",
    "&:hover": { borderColor: "#cbd5e1" },
  }),
  menu: (base: object) => ({
    ...base,
    borderRadius: "0.5rem",
    boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
    zIndex: 50,
  }),
  option: (
    base: object,
    state: { isFocused: boolean; isSelected: boolean }
  ) => ({
    ...base,
    fontSize: "0.875rem",
    padding: "0.5rem 0.75rem",
    backgroundColor: state.isSelected
      ? "#eef2ff"
      : state.isFocused
        ? "#f1f5f9"
        : "white",
    color: state.isSelected ? "#4338ca" : "#334155",
    cursor: "pointer",
  }),
  singleValue: (base: object) => ({ ...base, color: "#1e293b" }),
  placeholder: (base: object) => ({ ...base, color: "#94a3b8" }),
  input: (base: object) => ({ ...base, margin: 0, padding: 0 }),
  indicatorSeparator: () => ({ display: "none" }),
};

type DivisionHrAssignmentPageProps = {
  /** Division ID (from query param ?id= or path param). When provided, used instead of route params. */
  divisionId?: string;
  /** Back link href. Default: "/executive/divisions". Use "/super-admin/divisions" for super admin. */
  backHref?: string;
  /** When true, shows the Employee ID Range tab for super admin management. */
  isSuperAdmin?: boolean;
};

export default function DivisionHrAssignmentPage({
  divisionId: divisionIdProp,
  backHref = "/executive/divisions",
  isSuperAdmin = false,
}: DivisionHrAssignmentPageProps = {}) {
  const params = useParams();
  const router = useRouter();
  const idFromParams = typeof params?.id === "string" ? params.id : "";
  const id = divisionIdProp ?? idFromParams;
  const rawId = extractId(id) || id;

  const [division, setDivision] = useState<ApiDivision | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
        /** HRBPs — multiple per sub-division; the first is the primary. */
        hrbpIds: string[];
        hrbpHeadId: string;
        clientServiceHeadId: string;
        /** Client Service Team — multiple members per sub-division. */
        clientServiceTeamIds: string[];
        divisionHeadId: string;
        divisionErId: string;
        shiftTime: string[];
      }
    >
  >({});
  const [saving, setSaving] = useState(false);

  // Employee ID Range state (super admin only)
  const [empIdInputs, setEmpIdInputs] = useState<
    Record<string, { start: string; end: string }>
  >({});
  const [empIdSaving, setEmpIdSaving] = useState<Record<string, boolean>>({});

  // Shift Time state (super admin only)
  const [shiftTimeInputs, setShiftTimeInputs] = useState<
    Record<string, { shifts: string[]; newStart: string; newEnd: string }>
  >({});
  const [shiftTimeSaving, setShiftTimeSaving] = useState<Record<string, boolean>>({});

  // Mark as Test Division (super admin only)
  const [showTestWarning, setShowTestWarning] = useState(false);
  const [markingTest, setMarkingTest] = useState(false);
  const [testImpact, setTestImpact] = useState<DivisionTestImpact | null>(null);
  const [loadingImpact, setLoadingImpact] = useState(false);

  // Pagination & filter for "Sub-divisions & HR" (assigned supervisors section)
  const [subSearch, setSubSearch] = useState("");
  const [subStatusFilter, setSubStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [subPage, setSubPage] = useState(1);
  const SUB_PAGE_SIZE = 10;

  useEffect(() => {
    if (!rawId) {
      setLoading(false);
      setError("Division ID is missing");
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    getFinanceDivisionById(rawId)
      .then((res) => {
        if (cancelled) return;
        const data = res?.data;
        if (data) setDivision(data as ApiDivision);
        else {
          setError(
            "Division not found. It may have been removed or you don't have access."
          );
          toast.error("Division not found");
        }
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const err = e as Error & { status?: number };
        const message =
          err?.message ||
          (err?.status === 404
            ? "Division not found"
            : err?.status === 403
              ? "You don't have permission to view this division"
              : "Failed to load division. Please try again.");
        setError(message);
        toast.error(message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [rawId]);

  const userRole = useAuthStore((s) => s.auth?.user?.role);
  const canEdit =
    userRole === Role.SENIOR_MANAGER_HR ||
    (isSuperAdmin && userRole === Role.SUPER_ADMIN);

  useEffect(() => {
    if (!division || !canEdit) return;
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
  }, [division?.id, canEdit]);

  useEffect(() => {
    if (!division?.subDivisions?.length) {
      setAssignments({});
      return;
    }
    const next: typeof assignments = {};
    division.subDivisions.forEach((sub: SubDivision) => {
      const raw: string | string[] | undefined = (
        sub as SubDivision & { shiftTime?: string | string[] }
      ).shiftTime;
      const shiftTime: string[] = Array.isArray(raw) && raw.length > 0
        ? raw
        : typeof raw === "string" && raw
          ? [raw]
          : ["09:00-18:00"];
      next[sub.id] = {
        hrbpIds: currentHrbpIds(sub),
        hrbpHeadId: sub.hrbpHeadId ?? "",
        clientServiceHeadId: sub.clientServiceHeadId ?? "",
        clientServiceTeamIds: currentTeamIds(sub),
        divisionHeadId: sub.divisionHeadId ?? "",
        divisionErId: sub.divisionErId ?? "",
        shiftTime,
      };
    });
    setAssignments(next);
  }, [division?.id, division?.subDivisions]);

  // Initialize employee ID inputs when division loads (super admin only)
  useEffect(() => {
    if (!isSuperAdmin || !division?.subDivisions?.length) return;
    const next: Record<string, { start: string; end: string }> = {};
    division.subDivisions.forEach((sub: SubDivision) => {
      next[sub.id] = {
        start: sub.employeeNoStart != null ? String(sub.employeeNoStart) : "",
        end: sub.employeeNoEnd != null ? String(sub.employeeNoEnd) : "",
      };
    });
    setEmpIdInputs(next);
  }, [division?.id, division?.subDivisions, isSuperAdmin]);

  // Initialize shift time inputs when division loads (super admin only)
  useEffect(() => {
    if (!isSuperAdmin || !division?.subDivisions?.length) return;
    const next: Record<string, { shifts: string[]; newStart: string; newEnd: string }> = {};
    division.subDivisions.forEach((sub: SubDivision) => {
      const raw = (sub as SubDivision & { shiftTime?: string | string[] }).shiftTime;
      const shifts = Array.isArray(raw) && raw.length > 0
        ? raw
        : typeof raw === "string" && raw
          ? [raw]
          : ["09:00-18:00"];
      next[sub.id] = { shifts, newStart: "", newEnd: "" };
    });
    setShiftTimeInputs(next);
  }, [division?.id, division?.subDivisions, isSuperAdmin]);

  // Reset pagination when filters or division change
  useEffect(() => {
    setSubPage(1);
  }, [subSearch, subStatusFilter, division?.id]);

  const handleSaveEmployeeIdRange = async (subId: string) => {
    const input = empIdInputs[subId];
    if (!input) return;
    const start = parseInt(input.start, 10);
    const end = parseInt(input.end, 10);
    if (!input.start || !input.end || isNaN(start) || isNaN(end)) {
      toast.error("Please enter valid start and end values.");
      return;
    }
    if (start <= 0 || end <= 0) {
      toast.error("Values must be positive integers.");
      return;
    }
    if (end < start) {
      toast.error("End value must be greater than or equal to start.");
      return;
    }
    setEmpIdSaving((prev) => ({ ...prev, [subId]: true }));
    try {
      await updateSubDivisionEmployeeIdRange(subId, start, end);
      // Update local division state so the display reflects saved values
      setDivision((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          subDivisions: prev.subDivisions.map((s) =>
            s.id === subId
              ? { ...s, employeeNoStart: start, employeeNoEnd: end }
              : s
          ),
        };
      });
      toast.success("Employee ID range saved.");
    } catch (e: unknown) {
      toast.error(getErrorMessage(e));
    } finally {
      setEmpIdSaving((prev) => ({ ...prev, [subId]: false }));
    }
  };

  const handleSaveShiftTime = async (subId: string) => {
    const input = shiftTimeInputs[subId];
    if (!input) return;
    if (input.shifts.length === 0) {
      toast.error("At least one shift time is required.");
      return;
    }
    setShiftTimeSaving((prev) => ({ ...prev, [subId]: true }));
    try {
      await updateSubDivisionShiftTime(subId, input.shifts);
      setDivision((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          subDivisions: prev.subDivisions.map((s) =>
            s.id === subId
              ? ({ ...s, shiftTime: input.shifts } as unknown as SubDivision)
              : s
          ),
        };
      });
      toast.success("Shift times saved.");
    } catch (e: unknown) {
      toast.error(getErrorMessage(e));
    } finally {
      setShiftTimeSaving((prev) => ({ ...prev, [subId]: false }));
    }
  };

  const fieldToIdKey: Record<
    RoleKey,
    | "hrbpId"
    | "hrbpHeadId"
    | "clientServiceHeadId"
    | "clientServiceTeamId"
    | "divisionHeadId"
    | "divisionErId"
  > = {
    hrbp: "hrbpId",
    hrbpHead: "hrbpHeadId",
    clientServiceHead: "clientServiceHeadId",
    clientServiceTeam: "clientServiceTeamId",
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
          hrbpIds: [],
          hrbpHeadId: "",
          clientServiceHeadId: "",
          clientServiceTeamIds: [],
          divisionHeadId: "",
          divisionErId: "",
          shiftTime: "09:00-18:00",
        }),
        [idKey]: value,
      },
    }));
  };

  const handleShiftTimeChange = (subId: string, value: string) => {
    setAssignments((prev) => {
      const current = prev[subId]?.shiftTime ?? [];
      const next = current.includes(value)
        ? current.filter((s) => s !== value)
        : [...current, value];
      return {
        ...prev,
        [subId]: {
          ...(prev[subId] ?? {
            hrbpIds: [],
            hrbpHeadId: "",
            clientServiceHeadId: "",
            clientServiceTeamIds: [],
            divisionHeadId: "",
            divisionErId: "",
            shiftTime: [],
          }),
          shiftTime: next,
        },
      };
    });
  };

  const getAssignment = (subId: string, field: RoleKey) => {
    // HRBP and the Client Service Team are lists — see getMultiAssignment.
    if (isMultiRole(field)) return "";
    const idKey = fieldToIdKey[field] as Exclude<
      (typeof fieldToIdKey)[RoleKey],
      "clientServiceTeamId" | "hrbpId"
    >;
    return assignments[subId]?.[idKey] ?? "";
  };

  const getMultiAssignment = (subId: string, field: MultiRoleKey): string[] =>
    assignments[subId]?.[MULTI_ROLE_FIELDS[field]] ?? [];

  const handleMultiChange = (subId: string, field: MultiRoleKey, ids: string[]) => {
    setAssignments((prev) => {
      const current = prev[subId];
      if (!current) return prev;
      return { ...prev, [subId]: { ...current, [MULTI_ROLE_FIELDS[field]]: ids } };
    });
  };

  const getShiftTime = (subId: string): string[] =>
    assignments[subId]?.shiftTime ?? ["09:00-18:00"];

  const getAssignedIdsForRole = (field: RoleKey) => {
    const idKey = fieldToIdKey[field];
    return Object.values(assignments)
      .map((a) => (a ? (a as any)[idKey] : ""))
      .filter((id): id is string => !!id);
  };

  // Filtered & paginated sub-divisions for "assigned supervisors" section
  const filteredSubDivisions = useMemo(() => {
    const all = division?.subDivisions ?? [];
    const term = subSearch.trim().toLowerCase();

    return all.filter((sub) => {
      // Status filter
      if (subStatusFilter === "active" && !sub.isActive) return false;
      if (subStatusFilter === "inactive" && sub.isActive) return false;

      // Text search (name, code, location)
      if (!term) return true;
      const haystack = [
        sub.lobName ?? "",
        sub.lobCode ?? "",
        Array.isArray(sub.location)
          ? sub.location.join(" ")
          : ((sub.location as string | undefined) ?? ""),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(term);
    });
  }, [division?.subDivisions, subSearch, subStatusFilter]);

  const totalSubPages = Math.max(
    1,
    Math.ceil((filteredSubDivisions?.length ?? 0) / SUB_PAGE_SIZE),
  );

  const paginatedSubDivisions = useMemo(() => {
    const start = (subPage - 1) * SUB_PAGE_SIZE;
    const end = start + SUB_PAGE_SIZE;
    return filteredSubDivisions.slice(start, end);
  }, [filteredSubDivisions, subPage]);

  const getSavedShiftTime = (sub: SubDivision): string[] => {
    const raw = (sub as SubDivision & { shiftTime?: string | string[] }).shiftTime;
    if (Array.isArray(raw) && raw.length > 0) return raw;
    if (typeof raw === "string" && raw) return [raw];
    return ["09:00-18:00"];
  };

  const handleSave = async () => {
    if (!division?.subDivisions?.length) return;
    setSaving(true);
    try {
      const subdivisions: SubDivisionBulkUpdateItem[] =
        division.subDivisions.map((sub: SubDivision) => {
          const shifts = isSuperAdmin
            ? getSavedShiftTime(sub)
            : getShiftTime(sub.id);
          return {
            id: sub.id,
            lobCode: sub.lobCode,
            // The first HRBP is stored as the primary HRBP.
            hrbpId: getMultiAssignment(sub.id, "hrbp")[0] ?? null,
            hrbpIds: getMultiAssignment(sub.id, "hrbp"),
            hrbpHeadId: getAssignment(sub.id, "hrbpHead") || null,
            clientServiceHeadId:
              getAssignment(sub.id, "clientServiceHead") || null,
            clientServiceTeamIds: getMultiAssignment(sub.id, "clientServiceTeam"),
            divisionHeadId: getAssignment(sub.id, "divisionHead") || null,
            divisionErId: getAssignment(sub.id, "divisionEr") || null,
            shiftTime: shifts,
          };
        });
      const res = await bulkUpdateSubdivisions({ subdivisions });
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

      if (totalUpdated > 0) {
        const updated = await getFinanceDivisionById(rawId);
        const nextDivision = updated?.data as ApiDivision | undefined;
        if (nextDivision) setDivision(nextDivision);
      }

      if (failed.length === 0) {
        toast.success(
          data?.message ??
          `HR assignments updated for ${totalUpdated} sub-division(s). Data is updated in Finance division view as well.`
        );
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
          `Some assignments could not be saved. ${reasons}${totalUpdated > 0
            ? ` ${totalUpdated} sub-division(s) were updated.`
            : ""
          }`
        );
        return;
      }

      toast.error(
        typeof data?.message === "string"
          ? data.message
          : "Update failed. Please try again."
      );
    } catch (e: unknown) {
      const err = e as Error & { status?: number };
      const msg =
        getErrorMessage(e) ||
        (err?.status === 403
          ? "You don't have permission to update HR assignments"
          : err?.status === 400
            ? "Invalid data. Please check the assignments and try again."
            : "Failed to save HR assignments. Please try again.");
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const isTestDivision = division?.tags?.includes("TEST") ?? false;

  const handleOpenTestWarning = async () => {
    if (!division) return;
    setShowTestWarning(true);
    setTestImpact(null);
    setLoadingImpact(true);
    try {
      const impact = await getDivisionTestImpact(division.id);
      setTestImpact(impact);
    } catch {
      setTestImpact(null);
    } finally {
      setLoadingImpact(false);
    }
  };

  const confirmMarkTest = async () => {
    if (!division) return;
    setMarkingTest(true);
    try {
      await markDivisionAsTest(division.id, !isTestDivision);
      setDivision({
        ...division,
        tags: isTestDivision ? [] : ["TEST"],
      });
      toast.success(
        isTestDivision
          ? "Division unmarked as test"
          : "Division marked as test"
      );
      setShowTestWarning(false);
    } catch (e: unknown) {
      toast.error(getErrorMessage(e) || "Failed to update division test status");
    } finally {
      setMarkingTest(false);
    }
  };

  if (!rawId) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-800">
        <p className="font-medium">Invalid link</p>
        <p className="mt-1 text-sm">Division ID is missing.</p>
        <Link
          href={backHref}
          className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-amber-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to divisions
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
        <p className="mt-4 text-sm text-slate-500">Loading division...</p>
      </div>
    );
  }

  if (error || !division) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800">
          <p className="font-medium">Unable to load division</p>
          <p className="mt-1 text-sm">{error ?? "Division not found."}</p>
        </div>
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to divisions
        </Link>
      </div>
    );
  }

  const subCount = division.subDivisions?.length ?? 0;
  const divWithCountry = division as ApiDivision & { countryName?: string };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Division details & HR assignment
              </h1>
              <p className="text-sm text-slate-500">
                {division.companyName}
                {subCount > 0 &&
                  ` · ${subCount} sub-division${subCount !== 1 ? "s" : ""}`}
              </p>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {isSuperAdmin && (
            <button
              type="button"
              onClick={handleOpenTestWarning}
              className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold shadow-sm transition ${isTestDivision
                ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
            >
              <FlaskConical className="h-4 w-4" />
              {isTestDivision ? "Unmark Test Division" : "Mark as Test Division"}
            </button>
          )}
          {subCount > 0 && canEdit && (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save HR assignments
            </button>
          )}
        </div>
      </div>

      {/* Tabs: Overview | Fee structure | Sub-divisions & HR */}
      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="mb-4 h-11 w-full justify-start rounded-xl border border-slate-200 bg-slate-50/80 p-1 sm:w-auto">
          <TabsTrigger
            value="overview"
            className="rounded-lg px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <LayoutDashboard className="mr-2 h-4 w-4" />
            Overview
          </TabsTrigger>
          <TabsTrigger
            value="fees"
            className="rounded-lg px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <CreditCard className="mr-2 h-4 w-4" />
            Fee structure
          </TabsTrigger>
          <TabsTrigger
            value="hr"
            className="rounded-lg px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <Users className="mr-2 h-4 w-4" />
            Sub-divisions & HR
          </TabsTrigger>
          {isSuperAdmin && (
            <TabsTrigger
              value="employee-ids"
              className="rounded-lg px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <Hash className="mr-2 h-4 w-4" />
              Employee ID Range
            </TabsTrigger>
          )}
          {isSuperAdmin && (
            <TabsTrigger
              value="shift-times"
              className="rounded-lg px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <Clock className="mr-2 h-4 w-4" />
              Shift Times
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="overview" className="mt-0">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-600">
              <Building2 className="h-4 w-4 text-indigo-600" />
              Company & division details
            </h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              <DetailItem
                icon={<Building2 className="h-4 w-4 text-slate-400" />}
                label="Company name"
                value={division.companyName}
              />
              <DetailItem
                icon={<Briefcase className="h-4 w-4 text-slate-400" />}
                label="Product code"
                value={division.productCode}
              />
              <DetailItem
                icon={<User className="h-4 w-4 text-slate-400" />}
                label="Owner"
                value={division.ownerName}
              />
              <DetailItem
                icon={<Mail className="h-4 w-4 text-slate-400" />}
                label="Email"
                value={division.email}
              />
              <DetailItem
                icon={<Phone className="h-4 w-4 text-slate-400" />}
                label="Phone"
                value={division.phone}
              />
              <DetailItem
                icon={<FileText className="h-4 w-4 text-slate-400" />}
                label="Registration number"
                value={division.registrationNumber}
              />
              <DetailItem
                icon={<MapPin className="h-4 w-4 text-slate-400" />}
                label="Address"
                value={division.address || "—"}
                className="sm:col-span-2"
              />
              {divWithCountry?.countryName && (
                <DetailItem
                  icon={<Globe className="h-4 w-4 text-slate-400" />}
                  label="Country"
                  value={divWithCountry.countryName}
                />
              )}
              <DetailItem
                label="Status"
                value={
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${division.isActive
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-100 text-slate-600"
                      }`}
                  >
                    {division.isActive ? "Active" : "Inactive"}
                  </span>
                }
              />
              <DetailItem
                label="Type"
                value={
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${isTestDivision
                      ? "bg-amber-100 text-amber-800"
                      : "bg-blue-100 text-blue-800"
                      }`}
                  >
                    <FlaskConical className="h-3 w-3" />
                    {isTestDivision ? "Test" : "Live"}
                  </span>
                }
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="fees" className="mt-0">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-600">
              <DollarSign className="h-4 w-4 text-indigo-600" />
              Fee structure
            </h2>
            {division.feeStructure?.length ? (
              <FeeStructureDetail
                fee={division.feeStructure[0] as FeeStructure}
              />
            ) : (
              <div className="py-12 text-center text-slate-500">
                <CreditCard className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 font-medium">No fee structure</p>
                <p className="mt-1 text-sm">
                  Fee configuration has not been set for this division.
                </p>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="hr" className="mt-0">
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            {subCount === 0 ? (
              <div className="px-6 py-12 text-center text-slate-500">
                <Users className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 font-medium">No sub-divisions</p>
                <p className="mt-1 text-sm">
                  This division has no sub-divisions. HR assignment is not
                  needed.
                </p>
              </div>
            ) : (
              <>
                {/* Filter & search bar */}
                <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Assigned supervisors
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Showing{" "}
                      <span className="font-semibold">
                        {filteredSubDivisions.length === 0
                          ? 0
                          : (subPage - 1) * SUB_PAGE_SIZE + 1}
                      </span>
                      {"–"}
                      <span className="font-semibold">
                        {Math.min(
                          subPage * SUB_PAGE_SIZE,
                          filteredSubDivisions.length,
                        )}
                      </span>{" "}
                      of{" "}
                      <span className="font-semibold">
                        {filteredSubDivisions.length}
                      </span>{" "}
                      sub-division
                      {filteredSubDivisions.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-medium text-slate-600">
                        Status
                      </label>
                      <select
                        value={subStatusFilter}
                        onChange={(e) =>
                          setSubStatusFilter(e.target.value as
                            | "all"
                            | "active"
                            | "inactive")
                        }
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
                      >
                        <option value="all">All</option>
                        <option value="active">Active only</option>
                        <option value="inactive">Inactive only</option>
                      </select>
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        value={subSearch}
                        onChange={(e) => setSubSearch(e.target.value)}
                        placeholder="Search by name, code, location..."
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 pr-8 text-xs text-slate-700 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/40 sm:w-64"
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-slate-400">
                        🔍
                      </span>
                    </div>
                  </div>
                </div>

                {/* List */}
                {paginatedSubDivisions.length === 0 ? (
                  <div className="px-6 py-10 text-center text-slate-500">
                    <Users className="mx-auto h-10 w-10 text-slate-300" />
                    <p className="mt-3 font-medium">
                      No sub-divisions match your filters
                    </p>
                    <p className="mt-1 text-sm">
                      Try adjusting the search text or status filter.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {paginatedSubDivisions.map((sub: SubDivision, idx: number) => (
                      <SubDivisionRow
                        key={sub.id}
                        sub={sub}
                        idx={idx + (subPage - 1) * SUB_PAGE_SIZE}
                        usersByRole={usersByRole}
                        roleLoading={roleLoading}
                        getAssignment={getAssignment}
                        getAssignedIdsForRole={getAssignedIdsForRole}
                        getMultiAssignment={getMultiAssignment}
                        handleMultiChange={handleMultiChange}
                        handleAssignmentChange={handleAssignmentChange}
                        getShiftTime={getShiftTime}
                        handleShiftTimeChange={handleShiftTimeChange}
                        selectStyles={selectStyles}
                        readOnly={!canEdit}
                        hideShiftEditor={isSuperAdmin}
                      />
                    ))}
                  </div>
                )}

                {/* Pagination controls */}
                {filteredSubDivisions.length > SUB_PAGE_SIZE && (
                  <div className="flex items-center justify-between border-t border-slate-100 bg-white px-5 py-3 text-xs text-slate-600">
                    <div>
                      Page{" "}
                      <span className="font-semibold">
                        {subPage}
                      </span>{" "}
                      of{" "}
                      <span className="font-semibold">
                        {totalSubPages}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSubPage((p) => Math.max(1, p - 1))}
                        disabled={subPage === 1}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSubPage((p) => Math.min(totalSubPages, p + 1))
                        }
                        disabled={subPage === totalSubPages}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </TabsContent>

        {isSuperAdmin && (
          <TabsContent value="employee-ids" className="mt-0">
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              {!division.subDivisions?.length ? (
                <div className="px-6 py-12 text-center text-slate-500">
                  <Hash className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-3 font-medium">No sub-divisions</p>
                  <p className="mt-1 text-sm">
                    Add sub-divisions to assign employee ID ranges.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {division.subDivisions.map((sub: SubDivision) => {
                    const input = empIdInputs[sub.id] ?? { start: "", end: "" };
                    const isSavingThis = empIdSaving[sub.id] ?? false;
                    const hasRange =
                      sub.employeeNoStart != null && sub.employeeNoEnd != null;
                    return (
                      <div key={sub.id} className="p-5 hover:bg-slate-50/40 transition">
                        {/* Sub-division header */}
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
                              <Tag className="h-4 w-4" />
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {sub.lobName}
                              </p>
                              <p className="text-xs text-slate-500">
                                {sub.lobCode}
                                {sub.location &&
                                  ` · ${Array.isArray(sub.location) ? sub.location.join(", ") : sub.location}`}
                              </p>
                            </div>
                          </div>
                          {/* Current range badge */}
                          <div className="flex items-center gap-2">
                            {hasRange ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
                                <Hash className="h-3 w-3" />
                                {sub.employeeNoStart} – {sub.employeeNoEnd}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 border border-amber-200">
                                Not set
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Input row */}
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                          <div className="flex-1">
                            <label className="mb-1 block text-xs font-semibold text-slate-600">
                              Start ID
                            </label>
                            <input
                              type="number"
                              min={1}
                              placeholder="e.g. 1001"
                              value={input.start}
                              onChange={(e) =>
                                setEmpIdInputs((prev) => ({
                                  ...prev,
                                  [sub.id]: { ...input, start: e.target.value },
                                }))
                              }
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition"
                            />
                          </div>
                          <div className="flex-1">
                            <label className="mb-1 block text-xs font-semibold text-slate-600">
                              End ID
                            </label>
                            <input
                              type="number"
                              min={1}
                              placeholder="e.g. 1999"
                              value={input.end}
                              onChange={(e) =>
                                setEmpIdInputs((prev) => ({
                                  ...prev,
                                  [sub.id]: { ...input, end: e.target.value },
                                }))
                              }
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSaveEmployeeIdRange(sub.id)}
                            disabled={isSavingThis || !input.start || !input.end}
                            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50 shrink-0"
                          >
                            {isSavingThis ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Save className="h-4 w-4" />
                            )}
                            Save
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </TabsContent>
        )}
        {isSuperAdmin && (
          <TabsContent value="shift-times" className="mt-0">
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              {!division.subDivisions?.length ? (
                <div className="px-6 py-12 text-center text-slate-500">
                  <Clock className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-3 font-medium">No sub-divisions</p>
                  <p className="mt-1 text-sm">
                    Add sub-divisions to configure shift times.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {division.subDivisions.map((sub: SubDivision) => {
                    const input = shiftTimeInputs[sub.id] ?? { shifts: [], newStart: "", newEnd: "" };
                    const isSavingThis = shiftTimeSaving[sub.id] ?? false;

                    const handleAddShift = () => {
                      if (!input.newStart || !input.newEnd) return;
                      const value = `${input.newStart}-${input.newEnd}`;
                      if (input.shifts.includes(value)) return;
                      setShiftTimeInputs((prev) => ({
                        ...prev,
                        [sub.id]: { ...input, shifts: [...input.shifts, value], newStart: "", newEnd: "" },
                      }));
                    };

                    const handleRemoveShift = (shift: string) => {
                      setShiftTimeInputs((prev) => ({
                        ...prev,
                        [sub.id]: { ...input, shifts: input.shifts.filter((s) => s !== shift) },
                      }));
                    };

                    return (
                      <div key={sub.id} className="p-5 hover:bg-slate-50/40 transition">
                        {/* Sub-division header */}
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between mb-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
                              <Clock className="h-4 w-4" />
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {sub.lobName}
                              </p>
                              <p className="text-xs text-slate-500">
                                {sub.lobCode}
                                {sub.location &&
                                  ` · ${Array.isArray(sub.location) ? sub.location.join(", ") : sub.location}`}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSaveShiftTime(sub.id)}
                            disabled={isSavingThis || input.shifts.length === 0}
                            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
                          >
                            {isSavingThis ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Save className="h-4 w-4" />
                            )}
                            Save
                          </button>
                        </div>

                        {/* Current shift badges */}
                        {input.shifts.length > 0 ? (
                          <div className="mb-4 flex flex-wrap gap-2">
                            {input.shifts.map((shift) => (
                              <span
                                key={shift}
                                className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 border border-indigo-200"
                              >
                                {formatShiftRange(shift)}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveShift(shift)}
                                  className="ml-0.5 rounded-full p-0.5 hover:bg-indigo-100 transition"
                                  aria-label={`Remove ${shift}`}
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="mb-4 text-xs text-amber-600 font-medium">No shift times set</p>
                        )}

                        {/* Add new shift */}
                        <div className="flex flex-wrap items-center gap-3">
                          <input
                            type="time"
                            value={input.newStart}
                            onChange={(e) =>
                              setShiftTimeInputs((prev) => ({
                                ...prev,
                                [sub.id]: { ...input, newStart: e.target.value },
                              }))
                            }
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition"
                          />
                          <span className="text-sm text-slate-500">to</span>
                          <input
                            type="time"
                            value={input.newEnd}
                            onChange={(e) =>
                              setShiftTimeInputs((prev) => ({
                                ...prev,
                                [sub.id]: { ...input, newEnd: e.target.value },
                              }))
                            }
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition"
                          />
                          <button
                            type="button"
                            onClick={handleAddShift}
                            disabled={!input.newStart || !input.newEnd}
                            className="rounded-lg bg-slate-700 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            + Add
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </TabsContent>
        )}
      </Tabs>

      {showTestWarning && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
              <div className="flex items-start justify-between border-b border-slate-100 p-6">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {isTestDivision ? "Unmark Test Division" : "Mark as Test Division"}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      {isTestDivision
                        ? "This division will be treated as live again."
                        : "This division will be excluded from live billing and reports."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTestWarning(false)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-3 p-6">
                {!isTestDivision && (
                  <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
                    If you mark this division as Test, every employee, candidate, and
                    subdivision under it will also be treated as test data — they will
                    be excluded from billing and billing reports.
                  </p>
                )}
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  {loadingImpact ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Calculating affected accounts…
                    </>
                  ) : testImpact ? (
                    <span>
                      This will {isTestDivision ? "unmark" : "mark"}{" "}
                      <strong>{testImpact.employeeCount}</strong> employee account
                      {testImpact.employeeCount !== 1 ? "s" : ""} and{" "}
                      <strong>{testImpact.candidateCount}</strong> candidate account
                      {testImpact.candidateCount !== 1 ? "s" : ""} as test.
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 p-6">
                <button
                  type="button"
                  onClick={() => setShowTestWarning(false)}
                  disabled={markingTest}
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmMarkTest}
                  disabled={markingTest}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-amber-700 disabled:opacity-50"
                >
                  {markingTest ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {isTestDivision ? "Unmark as Test" : "Mark as Test"}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}

function DetailItem({
  icon,
  label,
  value,
  className = "",
}: {
  icon?: React.ReactNode;
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 flex items-center gap-2 text-slate-800">
        {icon}
        <span className="truncate">{value}</span>
      </p>
    </div>
  );
}

function formatFee(fee: DivisionFee | undefined): string {
  if (!fee) return "—";
  const parts = [
    fee.currencyType && fee.amount != null
      ? `${fee.currencyType} ${fee.amount}`
      : fee.amount,
    fee.periodicity,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "—";
}

function FeeStructureDetail({ fee }: { fee: FeeStructure }) {
  return (
    <div className="space-y-6">
      {fee.fixedFees && (
        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Fixed fees
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FeeRow label="Registration" f={fee.fixedFees.registration} />
            <FeeRow label="Service fee" f={fee.fixedFees.serviceFee} />
            <FeeRow
              label="Security deposit"
              f={fee.fixedFees.securityDeposit}
            />
            {fee.fixedFees.customFees?.length
              ? fee.fixedFees.customFees.map((cf) => (
                <FeeRow
                  key={cf.id}
                  label={cf.feeName ?? "Custom fee"}
                  f={cf}
                />
              ))
              : null}
          </div>
        </div>
      )}
      {fee.localEmployeeFees && (
        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Local employee fees
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FeeRow
              label="Onboarding"
              f={fee.localEmployeeFees.onboardingFee}
            />
            <FeeRow
              label="HR management"
              f={fee.localEmployeeFees.hrManagement}
            />
          </div>
        </div>
      )}
      {fee.expatEmployeeFees && (
        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Expat employee fees
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FeeRow
              label="Onboarding"
              f={fee.expatEmployeeFees.onboardingFee}
            />
            <FeeRow
              label="HR management"
              f={fee.expatEmployeeFees.hrManagement}
            />
            {fee.expatEmployeeFees.visaProcessing && (
              <FeeRow
                label="Visa processing"
                f={fee.expatEmployeeFees.visaProcessing}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function FeeRow({ label, f }: { label: string; f: DivisionFee | undefined }) {
  if (!f) return null;
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50/50 px-4 py-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-semibold text-slate-800">
        {formatFee(f)}
      </p>
    </div>
  );
}

function SubDivisionRow({
  sub,
  idx,
  usersByRole,
  roleLoading,
  getAssignment,
  getAssignedIdsForRole,
  getMultiAssignment,
  handleMultiChange,
  handleAssignmentChange,
  getShiftTime,
  handleShiftTimeChange,
  selectStyles,
  readOnly = false,
  hideShiftEditor = false,
}: {
  sub: SubDivision;
  idx: number;
  usersByRole: Partial<Record<RoleKey, UserOption[]>>;
  roleLoading: Partial<Record<RoleKey, boolean>>;
  getAssignment: (subId: string, field: RoleKey) => string;
  getAssignedIdsForRole: (field: RoleKey) => string[];
  getMultiAssignment: (subId: string, field: MultiRoleKey) => string[];
  handleMultiChange: (subId: string, field: MultiRoleKey, ids: string[]) => void;
  handleAssignmentChange: (
    subId: string,
    field: RoleKey,
    value: string
  ) => void;
  getShiftTime: (subId: string) => string[];
  handleShiftTimeChange: (subId: string, value: string) => void;
  selectStyles: object;
  readOnly?: boolean;
  hideShiftEditor?: boolean;
}) {
  const optionsByRole = useMemo(() => {
    const out: Partial<Record<RoleKey, { value: string; label: string }[]>> =
      {};

    const roleRefs: { key: RoleKey; ref: UserRef | undefined }[] = [
      { key: "hrbp", ref: sub.hrbp },
      { key: "hrbpHead", ref: sub.hrbpHead },
      { key: "clientServiceHead", ref: sub.clientServiceHead ?? undefined },
      { key: "clientServiceTeam", ref: sub.clientServiceTeam ?? undefined },
      { key: "divisionHead", ref: sub.divisionHead },
      { key: "divisionEr", ref: sub.divisionEr },
    ];

    ROLES.forEach(({ key }) => {
      const currentId = getAssignment(sub.id, key);
      const takenIds = ROLES_UNIQUE_ACROSS_SUBDIVISIONS.has(key)
        ? getAssignedIdsForRole(key).filter((id) => id && id !== currentId)
        : [];

      const list = (usersByRole[key] ?? []).filter(
        (u) => !takenIds.includes(u.id),
      );

      const options = list.map((u) => ({
        value: u.id,
        label: u.name,
      }));

      if (currentId && !options.some((o) => o.value === currentId)) {
        const ref = roleRefs.find((r) => r.key === key)?.ref;
        options.push({
          value: currentId,
          label: ref?.name ?? currentId,
        });
      }

      if (isMultiRole(key)) {
        // Keep already-assigned people selectable even if the user list is stale.
        const known = new Map<string, string | undefined>(
          key === "hrbp"
            ? (sub.hrbpMembers ?? []).map((m) => [m.userId, m.user?.name])
            : (sub.clientServiceTeamMembers ?? []).map((m) => [m.userId, m.user?.name]),
        );
        if (key === "hrbp" && sub.hrbpId && sub.hrbp?.name) {
          known.set(sub.hrbpId, sub.hrbp.name);
        }
        if (key === "clientServiceTeam" && sub.clientServiceTeamId && sub.clientServiceTeam?.name) {
          known.set(sub.clientServiceTeamId, sub.clientServiceTeam.name);
        }
        getMultiAssignment(sub.id, key).forEach((id) => {
          if (!options.some((o) => o.value === id)) {
            options.push({ value: id, label: known.get(id) ?? id });
          }
        });
      }

      out[key] = options;
    });

    return out;
  }, [
    usersByRole,
    sub.id,
    sub.hrbp,
    sub.hrbpHead,
    sub.clientServiceHead,
    sub.clientServiceTeam,
    sub.clientServiceTeamMembers,
    sub.clientServiceTeamId,
    sub.hrbpMembers,
    sub.hrbpId,
    sub.divisionHead,
    sub.divisionEr,
    getAssignment,
    getMultiAssignment,
  ]);

  const currentShifts = getShiftTime(sub.id);

  return (
    <div className="border-b border-slate-100 bg-white p-5 transition hover:bg-slate-50/40">
      {/* ================= HEADER ================= */}
      <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Left Section */}
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 shadow-sm">
            <Tag className="h-5 w-5" />
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {sub.lobName}
            </h3>

            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span className="font-medium text-slate-600">
                {sub.lobCode}
              </span>

              {sub.location &&
                (Array.isArray(sub.location) ? sub.location.length > 0 : true) && (
                <span className="flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {Array.isArray(sub.location)
                    ? sub.location.join(", ")
                    : sub.location}
                </span>
              )}

              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${sub.isActive
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-slate-100 text-slate-500"
                  }`}
              >
                {sub.isActive ? "Active" : "Inactive"}
              </span>

              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700 font-medium">
                Shift: {currentShifts.length > 0 ? currentShifts.map(formatShiftRange).join(", ") : "—"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ================= CURRENT ASSIGNMENTS ================= */}
      <div className="mb-6 flex flex-wrap gap-2">
        {ROLES.map(({ key, label }) => {
          const currentId = getAssignment(sub.id, key);
          const name =
            isMultiRole(key)
              ? getMultiAssignment(sub.id, key)
                  .map(
                    (id) =>
                      (optionsByRole[key] ?? []).find((o) => o.value === id)?.label ?? id,
                  )
                  .join(", ") || "—"
              : ((usersByRole[key] ?? []).find((u) => u.id === currentId)?.name ??
                sub[key]?.name ??
                "—");

          return (
            <span
              key={key}
              className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
            >
              {label}: {name}
            </span>
          );
        })}
      </div>

      {/* ================= ASSIGNMENT CONTROLS (hidden when read-only) ================= */}
      {!readOnly && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* Shift Time (Senior Manager HR only; super admin uses Shift Times tab) */}
          {!hideShiftEditor && (
            <ShiftTimeEditor
              subId={sub.id}
              currentShifts={currentShifts}
              onToggle={handleShiftTimeChange}
            />
          )}

          {/* HR Role Selects */}
          {ROLES.map(({ key, label }) => (
            <div key={key}>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                {label}
              </label>

              {roleLoading[key] ? (
                <div className="flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500">
                  Loading...
                </div>
              ) : isMultiRole(key) ? (
                <Select
                  isMulti
                  isClearable
                  isSearchable
                  placeholder={`Add ${label} members`}
                  // Selection order is kept: the first HRBP is the primary one.
                  value={getMultiAssignment(sub.id, key)
                    .map((id) => (optionsByRole[key] ?? []).find((o) => o.value === id))
                    .filter((o): o is { value: string; label: string } => !!o)}
                  options={optionsByRole[key] ?? []}
                  onChange={(opts) =>
                    handleMultiChange(sub.id, key, (opts ?? []).map((o) => o.value))
                  }
                  noOptionsMessage={() => `No ${label} found`}
                  menuPortalTarget={typeof window !== "undefined" ? document.body : null}
                  menuPosition="fixed"
                  menuShouldScrollIntoView={false}
                  styles={{
                    ...selectStyles,
                    menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                  }}
                />
              ) : (
                <Select
                  isClearable
                  isSearchable
                  placeholder={`Search ${label}`}
                  value={
                    (optionsByRole[key] ?? []).find(
                      (o) => o.value === getAssignment(sub.id, key)
                    ) ?? null
                  }
                  options={optionsByRole[key] ?? []}
                  onChange={(opt) =>
                    handleAssignmentChange(sub.id, key, opt?.value ?? "")
                  }
                  noOptionsMessage={() => `No ${label} found`}
                  menuPortalTarget={typeof window !== "undefined" ? document.body : null}
                  menuPosition="fixed"
                  menuShouldScrollIntoView={false}
                  styles={{
                    ...selectStyles,
                    menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                  }}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ShiftTimeEditor({
  subId,
  currentShifts,
  onToggle,
}: {
  subId: string;
  currentShifts: string[];
  onToggle: (subId: string, value: string) => void;
}) {
  const [newStart, setNewStart] = useState("");
  const [newEnd, setNewEnd] = useState("");

  const handleAdd = () => {
    const value = `${newStart}-${newEnd}`;
    if (!currentShifts.includes(value)) {
      onToggle(subId, value);
    }
  };

  return (
    <div className="sm:col-span-2 lg:col-span-3">
      <label className="mb-2 block text-xs font-semibold text-slate-600">
        Shift Time
      </label>

      {/* Existing shifts as removable badges */}
      {currentShifts.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {currentShifts.map((shift) => (
            <span
              key={shift}
              className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 border border-indigo-200"
            >
              {formatShiftRange(shift)}
              <button
                type="button"
                onClick={() => onToggle(subId, shift)}
                className="ml-0.5 rounded-full p-0.5 hover:bg-indigo-100 transition"
                aria-label={`Remove ${shift}`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Add new shift time */}
      <div className="flex items-center gap-3">
        <input
          type="time"
          value={newStart}
          onChange={(e) => setNewStart(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition"
        />
        <span className="text-sm text-slate-500">to</span>
        <input
          type="time"
          value={newEnd}
          onChange={(e) => setNewEnd(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition"
        />
        <button
          type="button"
          onClick={handleAdd}
          disabled={!newStart || !newEnd}
          className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Add
        </button>
      </div>
    </div>
  );
}

