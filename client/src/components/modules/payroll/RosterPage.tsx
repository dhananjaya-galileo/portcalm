"use client";

import { useCallback, useEffect, useState } from "react";
// import { extractLobNumber } from "@/utils/lob-code";
import { Save, Clock, RefreshCw } from "lucide-react";
import { useAuthStore } from "@/store/auth/auth.store";
import { Role } from "@/constants/roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  getPayrollSubdivisions,
  getRoster,
  upsertRoster,
  SubdivisionOption,
  Roster,
} from "@/api/payroll";
import toast from "react-hot-toast";

const DAYS = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 7, label: "Sun" },
];

// const PH_TREATMENTS = [
//   { value: "PAID", label: "Paid Holiday" },
//   { value: "OT_RATE", label: "Worked at PH / OT Rate" },
//   { value: "UNPAID", label: "No Work No Pay (Unpaid)" },
// ];

interface Props {
  readOnly?: boolean;
}

export default function RosterPage({ readOnly = false }: Props) {
  const auth = useAuthStore((s) => s.auth);
  const userRole = auth?.user?.role as Role;

  const subdivisionFromUser: string | undefined =
    userRole === Role.DIVISION_HEAD || userRole === Role.DIVISION_ER
      ? auth?.user?.getDivisionDetails?.[0]?.subdivisions?.[0]?.lobCode
      : undefined;

  const [subdivisions, setSubdivisions] = useState<SubdivisionOption[]>([]);
  const [selectedSubdivision, setSelectedSubdivision] = useState(subdivisionFromUser ?? "");
  const [roster, setRoster] = useState<Roster | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [shiftStart, setShiftStart] = useState("08:00");
  const [shiftEnd, setShiftEnd] = useState("17:00");
  const [selectedShift, setSelectedShift] = useState("");
  const [subdivisionShiftOptions, setSubdivisionShiftOptions] = useState<string[]>([]);
  const [workingDays, setWorkingDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [phTreatment, setPhTreatment] = useState("OT_RATE");
  const [brandName, setBrandName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");

  const isAdminRole = [
    Role.SUPER_ADMIN,
    Role.PAYROLL_HEAD,
    Role.PAYROLL_ADMINISTRATOR,
  ].includes(userRole);

  const canEdit = !readOnly;

  useEffect(() => {
    getPayrollSubdivisions()
      .then((res) => { if (res?.data) setSubdivisions(res.data); })
      .catch(() => {});
  }, []);

  // Parse "HH:MM - HH:MM" or "HH:MM – HH:MM" into [start, end]
  const parseShiftRange = (shift: string): [string, string] => {
    const parts = shift.split(/\s*[–\-]\s*/);
    return [parts[0]?.trim() ?? "", parts[1]?.trim() ?? ""];
  };

  const applyShift = (shift: string) => {
    setSelectedShift(shift);
    const [start, end] = parseShiftRange(shift);
    if (start) setShiftStart(start);
    if (end) setShiftEnd(end);
  };

  // When subdivision changes, load its available shift options
  useEffect(() => {
    const sub = subdivisions.find((s) => s.lobCode === selectedSubdivision);
    const options = sub?.shiftTime ?? [];
    setSubdivisionShiftOptions(options);
    if (options.length > 0) {
      applyShift(options[0]);
    } else {
      setSelectedShift("");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSubdivision, subdivisions]);

  const loadRoster = useCallback(async (code: string) => {
    if (!code) return;
    setLoading(true);
    setRoster(null);
    try {
      const res = await getRoster(code);
      const r = res.data;
      setRoster(r);
      setShiftStart(r.shiftStartTime);
      setShiftEnd(r.shiftEndTime);
      setWorkingDays(r.workingDays);
      setPhTreatment(r.phTreatment);
      setBrandName(r.brandName ?? "");
      setLogoUrl(r.logoUrl ?? "");
    } catch {
      // 404 = not configured yet — leave defaults
    } finally {
      setLoading(false);
    }
  }, []);

  // Sync selectedShift chip whenever shiftStart/shiftEnd or available options change.
  // This fixes a stale-closure bug where loadRoster captured an empty subdivisionShiftOptions.
  useEffect(() => {
    if (!subdivisionShiftOptions.length) return;
    const matched = subdivisionShiftOptions.find((s) => {
      const [start, end] = parseShiftRange(s);
      return start === shiftStart && end === shiftEnd;
    });
    if (matched) setSelectedShift(matched);
  }, [shiftStart, shiftEnd, subdivisionShiftOptions]);

  // Re-sync when auth loads asynchronously after mount (e.g. hard reload)
  useEffect(() => {
    if (subdivisionFromUser && !selectedSubdivision) {
      setSelectedSubdivision(subdivisionFromUser);
    }
  }, [subdivisionFromUser]);

  useEffect(() => {
    if (selectedSubdivision) loadRoster(selectedSubdivision);
  }, [selectedSubdivision, loadRoster]);

  const toggleDay = (day: number) => {
    if (!canEdit) return;
    setWorkingDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const handleSave = async () => {
    if (!selectedSubdivision) return toast.error("Select a subdivision first");
    if (!shiftStart || !shiftEnd) return toast.error("Shift times are required");
    if (workingDays.length === 0) return toast.error("Select at least one working day");
    setSaving(true);
    try {
      const res = await upsertRoster(selectedSubdivision, {
        shiftStartTime: shiftStart,
        shiftEndTime: shiftEnd,
        workingDays,
        phTreatment,
        brandName: brandName || undefined,
        logoUrl: logoUrl || undefined,
      });
      setRoster(res.data);
      toast.success("Roster saved successfully");
    } catch (e: any) {
      toast.error(e?.message || "Failed to save roster");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Roster Configuration</h1>
          <p className="text-sm text-slate-500 mt-1">Configure shift timings and working days for payroll validation</p>
        </div>
        <div className="flex gap-2">
          {selectedSubdivision && (
            <Button variant="outline" size="sm" onClick={() => loadRoster(selectedSubdivision)}>
              <RefreshCw className="h-4 w-4 mr-1" /> Reload
            </Button>
          )}
          {canEdit && (
            <Button onClick={handleSave} disabled={saving || !selectedSubdivision}>
              <Save className="h-4 w-4 mr-1" />
              {saving ? "Saving…" : "Save Roster"}
            </Button>
          )}
        </div>
      </div>

      <div className="max-w-2xl space-y-5">
        {/* Subdivision selector */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
          <label className="text-sm font-medium text-slate-700 mb-1.5 block">Subdivision</label>
          {isAdminRole ? (
            <SearchableSelect
              options={subdivisions.map((s) => ({ value: s.lobCode, label: `${s.lobName} (${s.lobCode})` }))}
              value={selectedSubdivision}
              onValueChange={setSelectedSubdivision}
              placeholder="Select subdivision"
            />
          ) : (
            <div className="text-sm font-medium text-slate-700 bg-slate-50 rounded-md px-3 py-2 border border-slate-200">
              {selectedSubdivision || "Not assigned"}
            </div>
          )}
          {roster && (
            <p className="text-xs text-slate-500 mt-2">
              Last updated: {new Date(roster.updatedAt).toLocaleString()}
            </p>
          )}
        </div>

        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-10 text-center text-slate-400">
            <Clock className="h-8 w-8 mx-auto mb-2 opacity-40 animate-spin" />
            Loading roster…
          </div>
        ) : selectedSubdivision ? (
          <>
            {/* Shift Times — sourced from subdivision options */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-700">Shift Hours</h3>
                <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded">From Subdivision</span>
              </div>

              {subdivisionShiftOptions.length === 0 ? (
                <p className="text-xs text-amber-500">No shift time configured in the subdivision.</p>
              ) : (
                <>
                  {/* All available shifts as selectable chips */}
                  <label className="text-xs font-medium text-slate-600 mb-2 block">
                    Available Shifts {subdivisionShiftOptions.length > 1 ? `(${subdivisionShiftOptions.length})` : ""}
                  </label>
                  <div className="flex flex-wrap gap-2 mb-4">
                    {subdivisionShiftOptions.map((shift) => (
                      <button
                        key={shift}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => applyShift(shift)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                          selectedShift === shift
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-white text-slate-600 border-slate-300 hover:border-blue-400"
                        } ${!canEdit ? "cursor-default" : ""}`}
                      >
                        {shift}
                      </button>
                    ))}
                  </div>

                  {/* Parsed start / end — readonly */}
                  <div className="flex gap-4 flex-wrap">
                    <div className="flex-1 min-w-[140px]">
                      <label className="text-xs font-medium text-slate-600 mb-1 block">Shift Start</label>
                      <Input type="time" value={shiftStart} readOnly className="bg-slate-50 cursor-default" />
                    </div>
                    <div className="flex-1 min-w-[140px]">
                      <label className="text-xs font-medium text-slate-600 mb-1 block">Shift End</label>
                      <Input type="time" value={shiftEnd} readOnly className="bg-slate-50 cursor-default" />
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Working Days */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
              <h3 className="text-sm font-semibold text-slate-700 mb-4">Working Days</h3>
              <div className="flex gap-2 flex-wrap">
                {DAYS.map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() => toggleDay(d.value)}
                    disabled={!canEdit}
                    className={`w-12 h-12 rounded-lg text-sm font-medium border transition-colors ${
                      workingDays.includes(d.value)
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white text-slate-600 border-slate-200"
                    } ${!canEdit ? "cursor-default" : "hover:border-blue-300"}`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-400 mt-2">
                {workingDays.length} working day{workingDays.length !== 1 ? "s" : ""} selected
              </p>
            </div>

            {/* PH Treatment — not used in payroll calculation
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
              <h3 className="text-sm font-semibold text-slate-700 mb-4">Public Holiday Treatment</h3>
              {!canEdit ? (
                <div className="text-sm text-slate-700 bg-slate-50 rounded-md px-3 py-2 border border-slate-200">
                  {PH_TREATMENTS.find((t) => t.value === phTreatment)?.label || phTreatment}
                </div>
              ) : (
                <Select value={phTreatment} onValueChange={setPhTreatment}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PH_TREATMENTS.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            */}

            {/* Branding — commented out: brandName only used as fallback in payslip; logoUrl never rendered
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
              <h3 className="text-sm font-semibold text-slate-700 mb-4">
                Payslip Branding <span className="text-xs font-normal text-slate-400">(optional)</span>
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 mb-1 block">Brand / Division Name</label>
                  <Input
                    value={brandName}
                    readOnly={!canEdit}
                    onChange={!canEdit ? undefined : (e) => setBrandName(e.target.value)}
                    placeholder="e.g. PortCALM BPO — Finance Division"
                    className={!canEdit ? "bg-slate-50 cursor-default" : ""}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 mb-1 block">Logo URL</label>
                  <Input
                    value={logoUrl}
                    readOnly={!canEdit}
                    onChange={!canEdit ? undefined : (e) => setLogoUrl(e.target.value)}
                    placeholder="https://…"
                    className={!canEdit ? "bg-slate-50 cursor-default" : ""}
                  />
                </div>
              </div>
            </div>
            */}
          </>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-12 text-center text-slate-400">
            <Clock className="h-8 w-8 mx-auto mb-2 opacity-40" />
            {isAdminRole ? "Select a subdivision to configure its roster" : "You are not assigned to any subdivision"}
          </div>
        )}
      </div>
    </div>
  );
}
