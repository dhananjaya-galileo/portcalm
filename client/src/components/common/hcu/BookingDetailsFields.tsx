"use client";

import React from "react";
import toast from "react-hot-toast";
import { CheckCircle2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type BookingDetailsForm, validateBookingTicketFile } from "./hcuFormUtils";

interface BookingDetailsFieldsProps {
  value: BookingDetailsForm;
  onChange: (updater: (prev: BookingDetailsForm) => BookingDetailsForm) => void;
  ticketFile: File | null;
  onTicketFileChange: (file: File | null) => void;
  /** A booking ticket is already uploaded — new upload is optional. */
  hasExistingTicket: boolean;
  className?: string;
}

export function BookingDetailsFields({
  value,
  onChange,
  ticketFile,
  onTicketFileChange,
  hasExistingTicket,
  className = "space-y-5",
}: BookingDetailsFieldsProps) {
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      onTicketFileChange(null);
      return;
    }
    const error = validateBookingTicketFile(file);
    if (error) {
      toast.error(error);
      event.target.value = "";
      return;
    }
    onTicketFileChange(file);
  };

  return (
    <div className={className}>
      <div className="space-y-2">
        <Label className="text-sm font-medium text-slate-700">
          Arrival Date <span className="text-red-500">*</span>
        </Label>
        <Input
          type="date"
          value={value.arrivalDateTime}
          onChange={(e) =>
            onChange((p) => ({ ...p, arrivalDateTime: e.target.value || "" }))
          }
          className="w-full h-11 rounded-lg border border-slate-200 bg-slate-50 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
        />
      </div>
      <div className="space-y-2">
        <Label className="text-sm font-medium text-slate-700">
          Flight Number (optional)
        </Label>
        <Input
          type="text"
          placeholder="e.g. UL 123"
          value={value.flightNumber}
          onChange={(e) => onChange((p) => ({ ...p, flightNumber: e.target.value }))}
          className="border-slate-200 h-11 rounded-lg"
        />
      </div>
      <div className="space-y-2">
        <Label className="text-sm font-medium text-slate-700">
          Departure Date & Time (optional)
        </Label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            type="date"
            value={value.departureDateTime ? value.departureDateTime.split("T")[0] : ""}
            onChange={(e) =>
              onChange((p) => {
                const datePart = e.target.value;
                const pickedTime = p.departureDateTime.split("T")[1]?.slice(0, 5) || "";
                return {
                  ...p,
                  // Keep a time picked before the date ("T10:30:00") so it is not lost
                  departureDateTime: datePart
                    ? `${datePart}T${pickedTime || "00:00"}:00`
                    : pickedTime
                      ? `T${pickedTime}:00`
                      : "",
                };
              })
            }
            className="h-11 rounded-lg border border-slate-200 bg-slate-50 text-sm"
          />
          <Input
            type="time"
            value={
              value.departureDateTime
                ? value.departureDateTime.split("T")[1]?.slice(0, 5) || ""
                : ""
            }
            onChange={(e) =>
              onChange((p) => {
                const timePart = e.target.value;
                const datePart = p.departureDateTime.split("T")[0] ?? "";
                if (!timePart) {
                  return { ...p, departureDateTime: datePart ? `${datePart}T00:00:00` : "" };
                }
                return { ...p, departureDateTime: `${datePart}T${timePart}:00` };
              })
            }
            className="h-11 rounded-lg border border-slate-200 bg-slate-50 text-sm"
          />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Departure Location</Label>
          <Input
            type="text"
            placeholder="e.g. Dubai"
            value={value.departureLocation}
            onChange={(e) => onChange((p) => ({ ...p, departureLocation: e.target.value }))}
            className="border-slate-200"
          />
        </div>
        <div className="space-y-2">
          <Label>Arrival Location</Label>
          <Input
            type="text"
            placeholder="e.g. Colombo"
            value={value.arrivalLocation}
            onChange={(e) => onChange((p) => ({ ...p, arrivalLocation: e.target.value }))}
            className="border-slate-200"
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label className="text-sm font-medium text-slate-700">
          Air / Booking Ticket (PDF, JPG, JPEG){" "}
          {!hasExistingTicket && <span className="text-red-500">*</span>}
        </Label>
        {hasExistingTicket ? (
          // Ticket already uploaded — no need to upload it again
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <p className="text-xs text-emerald-700 font-medium">
              Booking ticket is already uploaded.
            </p>
          </div>
        ) : (
          <>
            <Input
              type="file"
              accept=".pdf,.jpg,.jpeg,application/pdf,image/jpeg"
              onChange={handleFileChange}
              className="border-slate-200 h-11 rounded-lg"
            />
            {ticketFile ? (
              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-600 truncate pr-3">{ticketFile.name}</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onTicketFileChange(null)}
                  className="h-7 px-2 text-slate-600 hover:text-slate-900"
                >
                  Remove
                </Button>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Accepted formats: PDF, JPG, JPEG. Max size: 5MB.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
