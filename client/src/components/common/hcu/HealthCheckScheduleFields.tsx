"use client";

import React from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getAvailableHealthCheckTimeSlots,
  pruneInvalidDownstreamHealthCheckSlots,
} from "@/lib/healthCheckAppointmentTime";
import type { HealthCheckScheduleForm } from "./hcuFormUtils";

const SLOT_KEYS = [
  "healthCheckTimeSlot1",
  "healthCheckTimeSlot2",
  "healthCheckTimeSlot3",
] as const;

const SLOT_LABELS: Record<(typeof SLOT_KEYS)[number], string> = {
  healthCheckTimeSlot1: "Time slot 1 (primary)",
  healthCheckTimeSlot2: "Time slot 2 (alternative)",
  healthCheckTimeSlot3: "Time slot 3 (alternative)",
};

interface HealthCheckScheduleFieldsProps {
  value: HealthCheckScheduleForm;
  onChange: (updater: (prev: HealthCheckScheduleForm) => HealthCheckScheduleForm) => void;
  /** Earliest allowed appointment date (7 days after arrival), "" if unknown. */
  bufferedDate: string;
  className?: string;
}

export function HealthCheckScheduleFields({
  value,
  onChange,
  bufferedDate,
  className = "space-y-5",
}: HealthCheckScheduleFieldsProps) {
  return (
    <div className={className}>
      <div className="space-y-2">
        <Label className="text-sm font-medium text-slate-700">
          Health Check Appointment Date <span className="text-red-500">*</span>
        </Label>
        <Input
          type="date"
          value={value.healthCheckAppointment}
          min={bufferedDate || undefined}
          onChange={(e) =>
            onChange((p) => ({ ...p, healthCheckAppointment: e.target.value || "" }))
          }
          className="w-full h-11 rounded-lg border border-slate-200 bg-slate-50 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
        />
        {bufferedDate && (
          <p className="text-xs text-slate-500">
            Allowed dates start 7 days after arrival: {bufferedDate}.
          </p>
        )}
      </div>
      <div className="space-y-3">
        <p className="text-xs text-slate-500">
          Choose three proposed HCU times (primary and two alternatives). All three are
          required. Each slot must be at least 2 hours after any other selected slot (e.g.
          08:00 → next from 10:00).
        </p>
        {SLOT_KEYS.map((key, index) => {
          const priorSelections = SLOT_KEYS.slice(0, index)
            .map((k) => value[k])
            .filter(Boolean);
          const otherSelections = SLOT_KEYS.slice(index + 1)
            .map((k) => value[k])
            .filter(Boolean);
          const availableSlots = getAvailableHealthCheckTimeSlots(
            priorSelections,
            otherSelections,
          );
          // Fill slots top-down: a later slot picked first (e.g. 08:00) leaves no valid earlier times.
          const previousKey = index > 0 ? SLOT_KEYS[index - 1] : null;
          const disabled = !!previousKey && !value[previousKey];
          return (
            <div key={key} className="space-y-2">
              <Label className="text-sm font-medium text-slate-700">
                {SLOT_LABELS[key]} <span className="text-red-500">*</span>
              </Label>
              <Select
                disabled={disabled}
                value={value[key] || "none"}
                onValueChange={(v) =>
                  onChange((p) =>
                    pruneInvalidDownstreamHealthCheckSlots({
                      ...p,
                      [key]: v === "none" ? "" : v,
                    }),
                  )
                }
              >
                <SelectTrigger className="w-full border-slate-200 h-11 rounded-lg bg-slate-50">
                  <SelectValue placeholder="Select time" />
                </SelectTrigger>
                <SelectContent position="popper" className="rounded-xl max-h-64">
                  {availableSlots.length === 0 && (
                    <p className="px-2 py-1.5 text-xs text-slate-500">
                      No time available — change an earlier slot first.
                    </p>
                  )}
                  <SelectItem value="none">Select time</SelectItem>
                  {availableSlots.map((slot) => (
                    <SelectItem key={`${key}-${slot}`} value={slot}>
                      {slot}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          );
        })}
      </div>
    </div>
  );
}
