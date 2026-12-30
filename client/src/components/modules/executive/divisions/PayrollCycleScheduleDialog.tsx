"use client";

import { useEffect, useState } from "react";
import { CalendarCog, Loader2, Save, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getPayrollCycleSchedule,
  setPayrollCycleSchedule,
  removePayrollCycleSchedule,
} from "@/api/payroll";
import { SubDivision } from "@/types/division-data";

interface ScheduleRow {
  lobCode: string;
  lobName: string;
  cycleStartDay: string;
  cycleEndDay: string;
  loading: boolean;
  saving: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  divisionName: string;
  subDivisions: SubDivision[];
}

export default function PayrollCycleScheduleDialog({
  open,
  onClose,
  divisionName,
  subDivisions,
}: Props) {
  const [rows, setRows] = useState<ScheduleRow[]>([]);

  useEffect(() => {
    if (!open || subDivisions.length === 0) return;

    const initial: ScheduleRow[] = subDivisions.map((sd) => ({
      lobCode: sd.lobCode,
      lobName: sd.lobName,
      cycleStartDay: "",
      cycleEndDay: "",
      loading: true,
      saving: false,
    }));
    setRows(initial);

    subDivisions.forEach((sd, idx) => {
      getPayrollCycleSchedule(sd.lobCode)
        .then((res) => {
          const schedule = res?.data;
          setRows((prev) =>
            prev.map((r, i) =>
              i === idx
                ? {
                    ...r,
                    cycleStartDay: schedule?.cycleStartDay != null ? String(schedule.cycleStartDay) : "",
                    cycleEndDay: schedule?.cycleEndDay != null ? String(schedule.cycleEndDay) : "",
                    loading: false,
                  }
                : r,
            ),
          );
        })
        .catch(() => {
          setRows((prev) =>
            prev.map((r, i) =>
              i === idx ? { ...r, loading: false } : r,
            ),
          );
        });
    });
  }, [open, subDivisions]);

  const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

  const getCycleExample = (startDay: string, endDay: string) => {
    const s = parseInt(startDay, 10);
    const e = parseInt(endDay, 10);
    const today = new Date();
    const fmt = (d: Date) =>
      d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

    const daysInMonth = (year: number, month: number) =>
      new Date(year, month + 1, 0).getDate();

    let startDate: Date;
    let endDate: Date;

    if (s < e) {
      // Same-month cycle; if today has passed the end day, the current cycle is next month
      let year = today.getFullYear();
      let month = today.getMonth();
      if (today.getDate() > e) {
        month += 1;
        if (month > 11) { month = 0; year += 1; }
      }
      const actualEnd = Math.min(e, daysInMonth(year, month));
      startDate = new Date(year, month, s);
      endDate = new Date(year, month, actualEnd);
    } else {
      // Cross-month cycle: if today >= startDay, cycle started this month; else last month
      let startMonth = today.getMonth();
      let startYear = today.getFullYear();
      if (today.getDate() < s) {
        startMonth -= 1;
        if (startMonth < 0) { startMonth = 11; startYear -= 1; }
      }
      const endMonth = (startMonth + 1) % 12;
      const endYear = startMonth === 11 ? startYear + 1 : startYear;
      const actualEnd = Math.min(e, daysInMonth(endYear, endMonth));
      startDate = new Date(startYear, startMonth, s);
      endDate = new Date(endYear, endMonth, actualEnd);
    }

    return `${fmt(startDate)} → ${fmt(endDate)}`;
  };

  const updateField = (idx: number, field: "cycleStartDay" | "cycleEndDay", value: string) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  const handleSave = async (idx: number) => {
    const row = rows[idx];
    const startDay = parseInt(row.cycleStartDay, 10);
    const endDay = parseInt(row.cycleEndDay, 10);

    if (!row.cycleStartDay || !row.cycleEndDay || isNaN(startDay) || isNaN(endDay)) {
      toast.error("Both start day and end day are required");
      return;
    }
    if (startDay < 1 || startDay > 31 || endDay < 1 || endDay > 31) {
      toast.error("Day must be between 1 and 31");
      return;
    }

    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, saving: true } : r)));
    try {
      await setPayrollCycleSchedule({
        subdivisionCode: row.lobCode,
        cycleStartDay: startDay,
        cycleEndDay: endDay,
      });
      toast.success(`Payroll cycle saved for ${row.lobName}`);
    } catch {
      toast.error(`Failed to save cycle for ${row.lobName}`);
    } finally {
      setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, saving: false } : r)));
    }
  };

  const handleRemove = async (idx: number) => {
    const row = rows[idx];
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, saving: true } : r)));
    try {
      await removePayrollCycleSchedule(row.lobCode);
      setRows((prev) =>
        prev.map((r, i) =>
          i === idx ? { ...r, cycleStartDay: "", cycleEndDay: "", saving: false } : r,
        ),
      );
      toast.success(`Cycle schedule removed for ${row.lobName}`);
    } catch {
      toast.error(`Failed to remove cycle for ${row.lobName}`);
      setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, saving: false } : r)));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900">
            <CalendarCog className="h-5 w-5 text-slate-600" />
            Payroll Cycle Schedule
          </DialogTitle>
          <p className="text-sm text-slate-500 mt-1">{divisionName}</p>
        </DialogHeader>

        {subDivisions.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            No sub-divisions found for this division.
          </p>
        ) : (
          <div className="space-y-4 mt-2 max-h-[60vh] overflow-y-auto pr-1">
            {rows.map((row, idx) => (
              <div
                key={row.lobCode}
                className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{row.lobName}</p>
                    <p className="text-xs text-slate-500">{row.lobCode}</p>
                  </div>
                  {row.loading && (
                    <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                  )}
                </div>

                {!row.loading && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs text-slate-600">Cycle Start Day</Label>
                        <Select
                          value={row.cycleStartDay}
                          onValueChange={(v) => updateField(idx, "cycleStartDay", v)}
                        >
                          <SelectTrigger className="h-9 text-sm">
                            <SelectValue placeholder="Select day" />
                          </SelectTrigger>
                          <SelectContent>
                            {DAYS.map((d) => (
                              <SelectItem key={d} value={String(d)}>
                                {d}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-slate-600">Cycle End Day</Label>
                        <Select
                          value={row.cycleEndDay}
                          onValueChange={(v) => updateField(idx, "cycleEndDay", v)}
                        >
                          <SelectTrigger className="h-9 text-sm">
                            <SelectValue placeholder="Select day" />
                          </SelectTrigger>
                          <SelectContent>
                            {DAYS.map((d) => (
                              <SelectItem key={d} value={String(d)}>
                                {d}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {row.cycleStartDay && row.cycleEndDay && (
                      <p className="text-xs text-slate-500">
                        Current cycle: {getCycleExample(row.cycleStartDay, row.cycleEndDay)}
                      </p>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        size="sm"
                        className="gap-1.5 h-8 text-xs"
                        onClick={() => handleSave(idx)}
                        disabled={row.saving}
                      >
                        {row.saving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        Save
                      </Button>
                      {(row.cycleStartDay || row.cycleEndDay) && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5 h-8 text-xs text-red-600 border-red-200 hover:bg-red-50"
                          onClick={() => handleRemove(idx)}
                          disabled={row.saving}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
