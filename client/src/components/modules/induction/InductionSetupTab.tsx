"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  Ban,
  CalendarPlus,
  Loader2,
  MapPin,
  Plus,
  Save,
  Settings,
  Trash2,
} from "lucide-react";

import {
  blockInductionDates,
  createInductionHoliday,
  createInductionSlots,
  createInductionVenue,
  deleteInductionHoliday,
  deleteInductionSlot,
  deleteInductionVenue,
  getInductionBlockedDates,
  getInductionHolidays,
  getInductionSettings,
  getInductionSlots,
  getInductionTemplates,
  getInductionVenues,
  runInductionRemindersNow,
  syncInductionsNow,
  unblockInductionDate,
  updateInductionSettings,
  updateInductionSlot,
  updateInductionTemplate,
} from "@/api/induction";
import { Badge } from "@/components/ui/badge";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatShortDate } from "./InductionStatusBadge";
import type {
  InductionBlockedDate,
  InductionHoliday,
  InductionNotificationTemplate,
  InductionSettings,
  InductionSlot,
  InductionVenue,
} from "./types";

const RECIPIENT_ROLE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "DIVISION_ER", label: "Division ER" },
  { value: "DIVISION_HEAD", label: "Division Head" },
  { value: "HRBP", label: "HRBP" },
  { value: "HRBP_HEAD", label: "HRBP Head" },
  { value: "ONBOARDING_REVIEWER", label: "Onboarding Reviewer" },
  { value: "ONBOARDING_HEAD", label: "Onboarding Head" },
  { value: "GM", label: "GM" },
  { value: "GENERAL_HR_MANAGER", label: "General HR Manager" },
  { value: "SUPER_ADMIN", label: "Super Admin" },
  { value: "CLIENT_SERVICE_TEAM", label: "Client Service Team" },
  { value: "CLIENT_SERVICE_HEAD", label: "Client Service Head" },
  { value: "EMPLOYEE", label: "Affected Employee / Candidate" },
];

interface InductionSetupTabProps {
  isOnboardingHead: boolean;
}

export default function InductionSetupTab({
  isOnboardingHead,
}: InductionSetupTabProps) {
  const [subTab, setSubTab] = useState<
    "SLOTS" | "BLOCKED_HOLIDAYS" | "VENUES" | "FLOW_CONFIG" | "TEMPLATES"
  >("SLOTS");
  const [loading, setLoading] = useState(true);

  const [settings, setSettings] = useState<InductionSettings | null>(null);
  const [slots, setSlots] = useState<InductionSlot[]>([]);
  const [blockedDates, setBlockedDates] = useState<InductionBlockedDate[]>([]);
  const [holidays, setHolidays] = useState<InductionHoliday[]>([]);
  const [venues, setVenues] = useState<InductionVenue[]>([]);
  const [templates, setTemplates] = useState<InductionNotificationTemplate[]>([]);

  // Slot Creator
  const [slotDateInput, setSlotDateInput] = useState("");
  const [slotStart, setSlotStart] = useState("09:00");
  const [slotEnd, setSlotEnd] = useState("10:00");
  const [slotMaxSubDivs, setSlotMaxSubDivs] = useState<string>("");
  const [slotPage, setSlotPage] = useState(1);
  const [slotLimit, setSlotLimit] = useState(10);
  const [slotTotal, setSlotTotal] = useState(0);
  const [slotTotalPages, setSlotTotalPages] = useState(1);

  // Block Date
  const [blockDateInput, setBlockDateInput] = useState("");
  const [blockReason, setBlockReason] = useState("");

  // Holiday
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayName, setHolidayName] = useState("");
  const [holidayType, setHolidayType] = useState<"PUBLIC_HOLIDAY" | "POYA_DAY" | "OTHER">(
    "PUBLIC_HOLIDAY",
  );

  // Venue
  const [venueName, setVenueName] = useState("");
  const [venueDesc, setVenueDesc] = useState("");

  // Template edit
  const [activeTemplate, setActiveTemplate] =
    useState<InductionNotificationTemplate | null>(null);
  const [toEmailsInput, setToEmailsInput] = useState("");
  const [ccEmailsInput, setCcEmailsInput] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);

  const selectTemplate = (tpl: InductionNotificationTemplate) => {
    setActiveTemplate({
      ...tpl,
      toRoles: tpl.toRoles || [],
      ccRoles: tpl.ccRoles || [],
      toEmails: tpl.toEmails || [],
      ccEmails: tpl.ccEmails || [],
    });
    setToEmailsInput((tpl.toEmails || []).join(", "));
    setCcEmailsInput((tpl.ccEmails || []).join(", "));
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, slRes, bRes, hRes, vRes, tRes] = await Promise.all([
        getInductionSettings(),
        getInductionSlots({ includeInactive: true, page: slotPage, limit: slotLimit }),
        getInductionBlockedDates(),
        getInductionHolidays(),
        getInductionVenues(true),
        getInductionTemplates(),
      ]);
      setSettings(sRes.data);
      setSlots(slRes.data || []);
      setSlotTotal(slRes.pagination?.total ?? slRes.data?.length ?? 0);
      setSlotTotalPages(slRes.pagination?.totalPages ?? 1);
      setBlockedDates(bRes.data || []);
      setHolidays(hRes.data || []);
      setVenues(vRes.data || []);
      setTemplates(tRes.data || []);
      if (tRes.data?.length) {
        setActiveTemplate((prev) => {
          const matched = prev
            ? tRes.data.find((x) => x.eventKey === prev.eventKey) ?? tRes.data[0]
            : tRes.data[0];
          setToEmailsInput((matched.toEmails || []).join(", "));
          setCcEmailsInput((matched.ccEmails || []).join(", "));
          return matched;
        });
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to load setup configuration");
    } finally {
      setLoading(false);
    }
  }, [slotPage, slotLimit]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSettings = async () => {
    if (!settings) return;
    try {
      const payload: Partial<InductionSettings> = {
        requireReviewerApproval: settings.requireReviewerApproval,
        requireEmployeeAcknowledgment: settings.requireEmployeeAcknowledgment,
        slotSharingEnabled: settings.slotSharingEnabled,
        defaultMaxSubDivisionsPerSlot: Number(settings.defaultMaxSubDivisionsPerSlot),
        advanceBookingWindowDays: Number(settings.advanceBookingWindowDays),
        cancellationCutoffDays: Number(settings.cancellationCutoffDays),
        day2ReminderWorkingDays: Number(settings.day2ReminderWorkingDays),
        day5EscalationWorkingDays: Number(settings.day5EscalationWorkingDays),
        weeklyReminderIntervalDays: Number(settings.weeklyReminderIntervalDays),
        reassignmentResponseWorkingDays: Number(settings.reassignmentResponseWorkingDays),
        ...(isOnboardingHead
          ? { refresherPeriodMonths: Number(settings.refresherPeriodMonths) }
          : {}),
      };
      await updateInductionSettings(payload);
      toast.success("Induction configuration saved.");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save configuration");
    }
  };

  if (loading && !settings) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl border bg-white">
        <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              ["SLOTS", "Time Slots"],
              ["BLOCKED_HOLIDAYS", "Blocked Dates & Holidays"],
              ["VENUES", "Venues"],
              ["FLOW_CONFIG", "Flow & Timings"],
              ["TEMPLATES", "Notification Templates"],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSubTab(k)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                subTab === k ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              try {
                const res = await syncInductionsNow();
                toast.success(
                  `Synced: ${res.data.newJoinersCreated} new joiner(s), ${res.data.refreshersCreated} refresher(s)`,
                );
              } catch (err: any) {
                toast.error(err?.message || "Failed to sync eligible employees");
              }
            }}
          >
            Sync Eligible Employees
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              try {
                const res = await runInductionRemindersNow();
                toast.success(
                  `Reminders checked: Day2=${res.data.day2Sent}, Day5=${res.data.day5Sent}, Weekly=${res.data.weeklySent}`,
                );
              } catch (err: any) {
                toast.error(err?.message || "Failed to run reminders job");
              }
            }}
          >
            Run Reminders Job Now
          </Button>
        </div>
      </div>

      {/* 1. Time Slots */}
      {subTab === "SLOTS" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-4 rounded-xl border bg-white p-4 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <CalendarPlus className="h-4 w-4" /> Create Time Slot
            </h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Date</label>
              <Input
                type="date"
                value={slotDateInput}
                onChange={(e) => setSlotDateInput(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Start</label>
                <Input
                  type="time"
                  value={slotStart}
                  onChange={(e) => setSlotStart(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">End</label>
                <Input
                  type="time"
                  value={slotEnd}
                  onChange={(e) => setSlotEnd(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Max Sub-Divisions (optional override)
              </label>
              <Input
                type="number"
                min={1}
                max={20}
                placeholder={`Default (${settings?.defaultMaxSubDivisionsPerSlot ?? 2})`}
                value={slotMaxSubDivs}
                onChange={(e) => setSlotMaxSubDivs(e.target.value)}
              />
            </div>
            <Button
              className="w-full"
              onClick={async () => {
                if (!slotDateInput) return toast.error("Choose a date");
                try {
                  await createInductionSlots({
                    dates: [slotDateInput],
                    timeWindows: [{ startTime: slotStart, endTime: slotEnd }],
                    maxSubDivisions: slotMaxSubDivs ? Number(slotMaxSubDivs) : null,
                  });
                  toast.success("Time slot created.");
                  await loadAll();
                } catch (err: any) {
                  toast.error(err?.message || "Failed to create slot");
                }
              }}
            >
              <Plus className="mr-1.5 h-4 w-4" /> Publish Slot
            </Button>
          </div>

          <div className="lg:col-span-8 rounded-xl border bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">
              Published Slots ({slotTotal})
            </h3>
            <div className="overflow-x-auto">
              <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Max Sub-Divs</TableHead>
                  <TableHead>Booked Teams</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {slots.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="text-xs font-medium">
                      {formatShortDate(s.slotDate)}
                    </TableCell>
                    <TableCell className="text-xs">
                      {s.startTime} – {s.endTime}
                    </TableCell>
                    <TableCell className="text-xs">
                      <Input
                        type="number"
                        min={1}
                        max={20}
                        className="h-7 w-16 text-xs"
                        defaultValue={
                          s.maxSubDivisions ?? settings?.defaultMaxSubDivisionsPerSlot ?? 2
                        }
                        onBlur={async (e) => {
                          const val = Number(e.target.value);
                          if (val >= 1 && val !== s.maxSubDivisions) {
                            await updateInductionSlot(s.id, { maxSubDivisions: val });
                            toast.success("Updated slot sharing limit");
                            loadAll();
                          }
                        }}
                      />
                    </TableCell>
                    <TableCell className="text-xs">{s.bookings?.length ?? 0}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[11px]">
                        {s.isSessionCompleted
                          ? "Completed"
                          : s.isActive
                            ? "Active"
                            : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-600"
                        onClick={async () => {
                          try {
                            await deleteInductionSlot(s.id);
                            toast.success("Slot removed");
                            loadAll();
                          } catch (err: any) {
                            toast.error(err?.message || "Cannot delete slot");
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
            {slotTotal > 0 && (
              <PaginationComponent
                className="mt-3"
                currentPage={slotPage}
                totalPages={slotTotalPages}
                itemsPerPage={slotLimit}
                totalItems={slotTotal}
                itemsPerPageOptions={[10, 20, 50]}
                onPageChange={setSlotPage}
                onItemsPerPageChange={(val) => {
                  setSlotLimit(val);
                  setSlotPage(1);
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* 2. Blocked Dates & Holidays */}
      {subTab === "BLOCKED_HOLIDAYS" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-xl border bg-white p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Ban className="h-4 w-4 text-red-600" /> Block Unavailable Date
            </h3>
            <p className="text-xs text-slate-500">
              Any existing pending or confirmed bookings on a blocked date automatically return to
              Not booked, and ER + HRBP are notified to rebook.
            </p>
            <div className="flex gap-2">
              <Input
                type="date"
                value={blockDateInput}
                onChange={(e) => setBlockDateInput(e.target.value)}
              />
              <Input
                placeholder="Reason (e.g., Trainer unavailable)"
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
              />
              <Button
                onClick={async () => {
                  if (!blockDateInput) return toast.error("Select a date");
                  const res = await blockInductionDates({
                    dates: [blockDateInput],
                    reason: blockReason || undefined,
                  });
                  toast.success(
                    `Date blocked (${res.data.cancelledBookingsCount} booking(s) returned to Not booked).`,
                  );
                  setBlockDateInput("");
                  setBlockReason("");
                  loadAll();
                }}
              >
                Block
              </Button>
            </div>
            <div className="space-y-1.5 pt-2">
              {blockedDates.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold">{formatShortDate(b.date)}</span>
                    {b.reason && <span className="ml-2 text-slate-500">— {b.reason}</span>}
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await unblockInductionDate(b.id);
                      toast.success("Date unblocked");
                      loadAll();
                    }}
                  >
                    Unblock
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border bg-white p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Holiday Calendar (Public Holidays & Poya Days)
            </h3>
            <div className="grid grid-cols-3 gap-2">
              <Input
                type="date"
                value={holidayDate}
                onChange={(e) => setHolidayDate(e.target.value)}
              />
              <Input
                placeholder="Holiday name"
                value={holidayName}
                onChange={(e) => setHolidayName(e.target.value)}
              />
              <Select value={holidayType} onValueChange={(v: any) => setHolidayType(v)}>
                <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="PUBLIC_HOLIDAY">Public Holiday</SelectItem>
                  <SelectItem value="POYA_DAY">Poya Day</SelectItem>
                  <SelectItem value="OTHER">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              size="sm"
              onClick={async () => {
                if (!holidayDate || !holidayName.trim()) {
                  return toast.error("Enter holiday date and name");
                }
                await createInductionHoliday({
                  date: holidayDate,
                  name: holidayName.trim(),
                  type: holidayType,
                });
                toast.success("Holiday added");
                setHolidayDate("");
                setHolidayName("");
                loadAll();
              }}
            >
              Add Holiday
            </Button>
            <div className="space-y-1.5 pt-2 max-h-60 overflow-y-auto">
              {holidays.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold">{formatShortDate(h.date)}</span> — {h.name}{" "}
                    <Badge variant="outline" className="ml-1 text-[10px]">
                      {h.type}
                    </Badge>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-600"
                    onClick={async () => {
                      await deleteInductionHoliday(h.id);
                      loadAll();
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. Venues */}
      {subTab === "VENUES" && (
        <div className="rounded-xl border bg-white p-4 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <MapPin className="h-4 w-4" /> Venue Dropdown Options
          </h3>
          <div className="flex flex-wrap gap-2">
            <Input
              className="w-64"
              placeholder="Venue name (e.g., 7th Floor Boardroom)"
              value={venueName}
              onChange={(e) => setVenueName(e.target.value)}
            />
            <Input
              className="w-72"
              placeholder="Description (optional)"
              value={venueDesc}
              onChange={(e) => setVenueDesc(e.target.value)}
            />
            <Button
              onClick={async () => {
                if (!venueName.trim()) return toast.error("Enter venue name");
                try {
                  await createInductionVenue({
                    name: venueName.trim(),
                    description: venueDesc.trim() || undefined,
                  });
                  toast.success("Venue added");
                  setVenueName("");
                  setVenueDesc("");
                  loadAll();
                } catch (err: any) {
                  toast.error(err?.message || "Failed to add venue");
                }
              }}
            >
              Add Venue
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {venues.map((v) => (
                <TableRow key={v.id}>
                  <TableCell className="font-medium">{v.name}</TableCell>
                  <TableCell className="text-xs text-slate-500">{v.description || "—"}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{v.isActive ? "Active" : "Inactive"}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {v.isActive && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-600"
                        onClick={async () => {
                          await deleteInductionVenue(v.id);
                          toast.success("Venue deactivated");
                          loadAll();
                        }}
                      >
                        Deactivate
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* 4. Configurable Induction Flow & Timings */}
      {subTab === "FLOW_CONFIG" && settings && (
        <div className="rounded-xl border bg-white p-5 space-y-5">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Settings className="h-4 w-4" /> Configurable Induction Flow & Timings
              </h3>
              <p className="text-xs text-slate-500">
                Toggle workflow steps on/off and configure booking, cancellation, reminder, and
                refresher timings.
              </p>
            </div>
            <Button onClick={handleSaveSettings}>
              <Save className="mr-1.5 h-4 w-4" /> Save Configuration
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div>
                <p className="text-xs font-semibold">Onboarding Reviewer Approval</p>
                <p className="text-[11px] text-slate-500">
                  Require Reviewer confirmation after ER submits booking
                </p>
              </div>
              <Switch
                checked={settings.requireReviewerApproval}
                onCheckedChange={(v) =>
                  setSettings({ ...settings, requireReviewerApproval: v })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div>
                <p className="text-xs font-semibold">Employee Acknowledgment</p>
                <p className="text-[11px] text-slate-500">
                  Require acknowledgment sign-off after completion
                </p>
              </div>
              <Switch
                checked={settings.requireEmployeeAcknowledgment}
                onCheckedChange={(v) =>
                  setSettings({ ...settings, requireEmployeeAcknowledgment: v })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div>
                <p className="text-xs font-semibold">Slot Sharing Enabled</p>
                <p className="text-[11px] text-slate-500">
                  Allow multiple sub-divisions to share one slot
                </p>
              </div>
              <Switch
                checked={settings.slotSharingEnabled}
                onCheckedChange={(v) =>
                  setSettings({ ...settings, slotSharingEnabled: v })
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Default Sub-Divisions Per Slot
              </label>
              <Input
                type="number"
                min={1}
                max={20}
                value={settings.defaultMaxSubDivisionsPerSlot}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    defaultMaxSubDivisionsPerSlot: Number(e.target.value),
                  })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Advance Booking Window (Days)
              </label>
              <Input
                type="number"
                min={1}
                max={365}
                value={settings.advanceBookingWindowDays}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    advanceBookingWindowDays: Number(e.target.value),
                  })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Cancel / Reschedule Cut-off (Days)
              </label>
              <Input
                type="number"
                min={0}
                max={30}
                value={settings.cancellationCutoffDays}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    cancellationCutoffDays: Number(e.target.value),
                  })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Reassignment Response (Working Days)
              </label>
              <Input
                type="number"
                min={1}
                max={30}
                value={settings.reassignmentResponseWorkingDays}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    reassignmentResponseWorkingDays: Number(e.target.value),
                  })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Day 2 Reminder (Working Days)
              </label>
              <Input
                type="number"
                min={1}
                max={30}
                value={settings.day2ReminderWorkingDays}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    day2ReminderWorkingDays: Number(e.target.value),
                  })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Day 5 Escalation (Working Days)
              </label>
              <Input
                type="number"
                min={1}
                max={60}
                value={settings.day5EscalationWorkingDays}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    day5EscalationWorkingDays: Number(e.target.value),
                  })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Weekly Reminder Interval (Days)
              </label>
              <Input
                type="number"
                min={1}
                max={30}
                value={settings.weeklyReminderIntervalDays}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    weeklyReminderIntervalDays: Number(e.target.value),
                  })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Refresher Period (Months — Onboarding Head Only)
              </label>
              <Input
                type="number"
                min={1}
                max={60}
                disabled={!isOnboardingHead}
                value={settings.refresherPeriodMonths}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    refresherPeriodMonths: Number(e.target.value),
                  })
                }
              />
            </div>
          </div>
        </div>
      )}

      {/* 5. Notification Templates */}
      {subTab === "TEMPLATES" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-4 rounded-xl border bg-white p-3 space-y-1 max-h-[680px] overflow-y-auto">
            {templates.map((t) => (
              <button
                key={t.eventKey}
                type="button"
                onClick={() => selectTemplate(t)}
                className={`w-full rounded-lg px-3 py-2 text-left text-xs transition ${
                  activeTemplate?.eventKey === t.eventKey
                    ? "bg-slate-900 text-white font-semibold"
                    : "hover:bg-slate-100 text-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">{t.label}</span>
                  {!t.isActive && (
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-700">
                      Off
                    </span>
                  )}
                </div>
                <div className="text-[10px] opacity-70 truncate">
                  {t.eventKey} · To: {(t.toRoles?.length ?? 0) + (t.toEmails?.length ?? 0)}
                  {(t.ccRoles?.length ?? 0) + (t.ccEmails?.length ?? 0) > 0
                    ? ` · CC: ${(t.ccRoles?.length ?? 0) + (t.ccEmails?.length ?? 0)}`
                    : ""}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 rounded-xl border bg-white p-5 space-y-4">
            {activeTemplate ? (
              <>
                <div className="flex items-center justify-between border-b pb-3">
                  <div>
                    <h3 className="text-sm font-semibold">{activeTemplate.label}</h3>
                    <p className="text-[11px] text-slate-500">
                      Available placeholders: {"{{recipientName}}"}, {"{{employeeName}}"},{" "}
                      {"{{employeeNames}}"}, {"{{employeeIdsSummary}}"}, {"{{employeeList}}"},{" "}
                      {"{{joiningDate}}"}, {"{{divisionName}}"}, {"{{subdivisionName}}"},{" "}
                      {"{{slotDate}}"}, {"{{slotTime}}"}, {"{{venueName}}"}, {"{{dueDate}}"},{" "}
                      {"{{reason}}"}, {"{{acknowledgmentLink}}"}
                    </p>
                  </div>
                  <Switch
                    className="data-[state=checked]:bg-slate-900 data-[state=unchecked]:bg-slate-300"
                    checked={activeTemplate.isActive}
                    onCheckedChange={(v) =>
                      setActiveTemplate({ ...activeTemplate, isActive: v })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Email Subject
                  </label>
                  <Input
                    value={activeTemplate.subjectTemplate}
                    onChange={(e) =>
                      setActiveTemplate({
                        ...activeTemplate,
                        subjectTemplate: e.target.value,
                      })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Email Body
                  </label>
                  <Textarea
                    rows={4}
                    value={activeTemplate.emailBodyTemplate}
                    onChange={(e) =>
                      setActiveTemplate({
                        ...activeTemplate,
                        emailBodyTemplate: e.target.value,
                      })
                    }
                  />
                </div>

                {/* Configurable To / CC Recipients */}
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      Recipients Configuration (To / CC)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Division-scoped roles (Division ER, Division Head, HRBP, HRBP Head) notify only
                      users assigned to the employee&apos;s division/sub-division.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      To Roles (Primary Recipients)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {RECIPIENT_ROLE_OPTIONS.map((opt) => {
                        const selected = (activeTemplate.toRoles || []).includes(opt.value);
                        return (
                          <button
                            key={`to-${opt.value}`}
                            type="button"
                            onClick={() => {
                              const currentTo = activeTemplate.toRoles || [];
                              const currentCc = activeTemplate.ccRoles || [];
                              const nextTo = selected
                                ? currentTo.filter((r) => r !== opt.value)
                                : [...currentTo, opt.value];
                              setActiveTemplate({
                                ...activeTemplate,
                                toRoles: nextTo,
                                ccRoles: selected
                                  ? currentCc
                                  : currentCc.filter((r) => r !== opt.value),
                              });
                            }}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                              selected
                                ? "border-slate-900 bg-slate-900 text-white"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      CC Roles (Copy Recipients)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {RECIPIENT_ROLE_OPTIONS.map((opt) => {
                        const selected = (activeTemplate.ccRoles || []).includes(opt.value);
                        return (
                          <button
                            key={`cc-${opt.value}`}
                            type="button"
                            onClick={() => {
                              const currentTo = activeTemplate.toRoles || [];
                              const currentCc = activeTemplate.ccRoles || [];
                              const nextCc = selected
                                ? currentCc.filter((r) => r !== opt.value)
                                : [...currentCc, opt.value];
                              setActiveTemplate({
                                ...activeTemplate,
                                ccRoles: nextCc,
                                toRoles: selected
                                  ? currentTo
                                  : currentTo.filter((r) => r !== opt.value),
                              });
                            }}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                              selected
                                ? "border-teal-700 bg-teal-50 text-teal-800"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Additional To Emails (comma-separated)
                      </label>
                      <Input
                        placeholder="e.g., hr-ops@company.com"
                        value={toEmailsInput}
                        onChange={(e) => setToEmailsInput(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Additional CC Emails (comma-separated)
                      </label>
                      <Input
                        placeholder="e.g., onboarding-audit@company.com"
                        value={ccEmailsInput}
                        onChange={(e) => setCcEmailsInput(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    In-App Title
                  </label>
                  <Input
                    value={activeTemplate.inAppTitleTemplate}
                    onChange={(e) =>
                      setActiveTemplate({
                        ...activeTemplate,
                        inAppTitleTemplate: e.target.value,
                      })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    In-App Message
                  </label>
                  <Textarea
                    rows={3}
                    value={activeTemplate.inAppMessageTemplate}
                    onChange={(e) =>
                      setActiveTemplate({
                        ...activeTemplate,
                        inAppMessageTemplate: e.target.value,
                      })
                    }
                  />
                </div>
                <Button
                  disabled={savingTemplate}
                  onClick={async () => {
                    const parseEmails = (raw: string) =>
                      raw
                        .split(",")
                        .map((x) => x.trim())
                        .filter(Boolean);
                    const toEmails = parseEmails(toEmailsInput);
                    const ccEmails = parseEmails(ccEmailsInput);
                    if (
                      activeTemplate.isActive &&
                      (activeTemplate.toRoles?.length ?? 0) + toEmails.length === 0
                    ) {
                      toast.error("Select at least one To role or static To email.");
                      return;
                    }
                    setSavingTemplate(true);
                    try {
                      await updateInductionTemplate(activeTemplate.eventKey, {
                        subjectTemplate: activeTemplate.subjectTemplate,
                        emailBodyTemplate: activeTemplate.emailBodyTemplate,
                        inAppTitleTemplate: activeTemplate.inAppTitleTemplate,
                        inAppMessageTemplate: activeTemplate.inAppMessageTemplate,
                        toRoles: activeTemplate.toRoles || [],
                        ccRoles: activeTemplate.ccRoles || [],
                        toEmails,
                        ccEmails,
                        isActive: activeTemplate.isActive,
                      });
                      toast.success("Template & recipients updated");
                      loadAll();
                    } catch (err: any) {
                      toast.error(err?.message || "Failed to update template");
                    } finally {
                      setSavingTemplate(false);
                    }
                  }}
                >
                  <Save className="mr-1.5 h-4 w-4" />
                  {savingTemplate ? "Saving..." : "Save Template"}
                </Button>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
