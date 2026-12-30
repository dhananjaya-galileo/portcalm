"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CalendarClock,
  FileCheck,
  Loader2,
  MessageSquare,
  User,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getVisaPenaltyDetails, type VisaPenaltyDetails } from "@/api/visa-head";
import {
  PENALTY_TYPE_LABELS,
  WAIVER_REASON_LABELS,
  formatPenaltyAmount,
  formatPenaltyDate,
  penaltyBasis,
  penaltyStatusBadge,
} from "./rvPenaltyFormat";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-gray-500">{label}</p>
      <div className="mt-0.5 text-sm font-medium text-gray-900 break-words">{children}</div>
    </div>
  );
}

function Section({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
      <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3">
        {icon}
        <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
      </div>
      <div className="grid grid-cols-1 gap-4 px-5 py-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </div>
  );
}

/** "Name (CODE)", or just the code when the name is unknown. */
function nameWithCode(name: string | null | undefined, code: string | null | undefined) {
  if (!code) return "—";
  return name ? `${name} (${code})` : code;
}

export default function RvPenaltyDetailPage({
  penaltyId,
  basePath,
}: {
  penaltyId: string;
  basePath: string;
}) {
  const [penalty, setPenalty] = useState<VisaPenaltyDetails | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getVisaPenaltyDetails(penaltyId)
      .then((res) => {
        if (!cancelled) setPenalty(res.data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load penalty");
      });
    return () => {
      cancelled = true;
    };
  }, [penaltyId]);

  const backLink = (
    <Button variant="outline" size="sm" className="gap-2" asChild>
      <Link href={`${basePath}/rv-penalty`}>
        <ArrowLeft className="h-4 w-4" />
        Back to RV Penalties
      </Link>
    </Button>
  );

  if (error) {
    return (
      <div className="space-y-4">
        {backLink}
        <div className="rounded-2xl border border-red-200 bg-red-50 px-6 py-8 text-center text-sm text-red-700">
          {error}
        </div>
      </div>
    );
  }

  if (!penalty) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-10 w-10 animate-spin text-rose-500" />
      </div>
    );
  }

  const vi = penalty.visaImmigration;
  const isSelf = vi.relationWithCandidate === "SELF";
  const isBalancePeriod = penalty.penaltyType === "BALANCE_PERIOD";
  const deadlineLabel =
    penalty.penaltyType === "RV"
      ? "Deadline (arrival + 30 days)"
      : isBalancePeriod
        ? "Deadline (6-month RV expiry)"
        : "Deadline (RV expiry)";
  const basis = penaltyBasis(penalty);
  const statusBadge = penaltyStatusBadge(penalty);

  return (
    <div className="space-y-6">
      {backLink}

      {/* Summary */}
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
        <div className="flex flex-col gap-4 bg-gradient-to-r from-rose-50/80 to-slate-50/80 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-500/20">
              <AlertTriangle className="h-5 w-5 text-rose-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">{vi.passportFullName}</h2>
              <p className="text-sm text-gray-500">
                {isSelf ? "Employee" : `Dependant (${vi.relationWithCandidate ?? "—"}) of ${penalty.employee.fullName}`}
                {" · "}
                {PENALTY_TYPE_LABELS[penalty.penaltyType]}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <p className="text-2xl font-semibold text-gray-900">
              {formatPenaltyAmount(penalty)}
              {penalty.isAmountOverridden && (
                <span className="ml-2 align-middle text-xs font-normal text-amber-600">(edited)</span>
              )}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Badge className={statusBadge.className}>{statusBadge.label}</Badge>
            </div>
          </div>
        </div>
      </div>

      <Section icon={<CalendarClock className="h-4 w-4 text-rose-600" />} title="Penalty Calculation">
        <Field label={basis.label}>{formatPenaltyDate(basis.date)}</Field>
        <Field label={deadlineLabel}>{formatPenaltyDate(penalty.deadline)}</Field>
        <Field label={isBalancePeriod ? "Balance period passport submission" : "Passport acknowledgement"}>
          {formatPenaltyDate(penalty.passportAcknowledgementDate)}
        </Field>
        <Field label={isBalancePeriod ? "Balance period DIE submission" : "DIE submission"}>
          {formatPenaltyDate(penalty.passportDieSubmissionDate)}
        </Field>
        <Field label="Overdue">{penalty.overdueDays} days</Field>
        <Field label="Suggested waiver">
          {penalty.suggestedWaiverReason ? (
            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
              {WAIVER_REASON_LABELS[penalty.suggestedWaiverReason]}
            </Badge>
          ) : (
            "—"
          )}
        </Field>
      </Section>

      <Section icon={<Building2 className="h-4 w-4 text-violet-600" />} title="Division">
        <Field label="Division">{nameWithCode(penalty.division.name, penalty.division.code)}</Field>
        <Field label="Subdivision">
          {nameWithCode(penalty.subdivision?.name, penalty.subdivision?.code)}
        </Field>
        <Field label={isBalancePeriod ? "RV request batch (6-month RV)" : "RV request batch"}>
          {penalty.rvRequest ? (
            <>
              {penalty.rvRequest.requestNo}
              <span className="block text-xs font-normal text-gray-500">
                {penalty.rvRequest.rvBatchNo} · {penalty.rvRequest.batchType} · {penalty.rvRequest.purpose}
              </span>
            </>
          ) : (
            "—"
          )}
        </Field>
      </Section>

      <Section icon={<User className="h-4 w-4 text-blue-600" />} title={isSelf ? "Employee" : "Dependant & Employee"}>
        {!isSelf && (
          <>
            <Field label="Dependant">{vi.passportFullName}</Field>
            <Field label="Relation">{vi.relationWithCandidate ?? "—"}</Field>
          </>
        )}
        <Field label="Passport no.">{vi.passportNumber}</Field>
        <Field label="Passport nationality">{vi.passportNationality ?? "—"}</Field>
        <Field label="Passport expiry">{formatPenaltyDate(vi.passportDateExpiry)}</Field>
        <Field label="Employee">
          {penalty.employee.fullName}
          {penalty.employee.employeeNo && (
            <span className="block text-xs font-normal text-gray-500">EPF {penalty.employee.employeeNo}</span>
          )}
        </Field>
        <Field label="Designation">{penalty.employee.designation?.title ?? "—"}</Field>
        <Field label="Email">{penalty.employee.email ?? "—"}</Field>
        <Field label="Contact">{penalty.employee.contactNumber ?? "—"}</Field>
        <Field label="Contract">
          {formatPenaltyDate(penalty.employee.commencementDate)} – {formatPenaltyDate(penalty.employee.contractEndDate)}
        </Field>
      </Section>

      {penalty.renewedResidenceVisa && (
        <Section icon={<FileCheck className="h-4 w-4 text-slate-500" />} title="RV Being Renewed">
          <Field label="RV number">{penalty.renewedResidenceVisa.visaNumber ?? "—"}</Field>
          <Field label="RV issued">{formatPenaltyDate(penalty.renewedResidenceVisa.issuedDate)}</Field>
          <Field label="RV expiry">{formatPenaltyDate(penalty.renewedResidenceVisa.expiryDate)}</Field>
        </Section>
      )}

      <Section
        icon={<FileCheck className={`h-4 w-4 ${isBalancePeriod ? "text-slate-500" : "text-emerald-600"}`} />}
        title={
          penalty.penaltyType === "RRV"
            ? "Renewed Residence Visa"
            : isBalancePeriod
              ? "Residence Visa (6 Months)"
              : "Residence Visa"
        }
      >
        {penalty.residenceVisa.visaNumber ? (
          <>
            <Field label="RV number">{penalty.residenceVisa.visaNumber}</Field>
            <Field label="RV issued">{formatPenaltyDate(penalty.residenceVisa.issuedDate)}</Field>
            <Field label="RV expiry">{formatPenaltyDate(penalty.residenceVisa.expiryDate)}</Field>
          </>
        ) : isBalancePeriod ? (
          // Added by hand for an RV that isn't on the record: only its expiry is known
          <Field label="RV expiry">{formatPenaltyDate(penalty.residenceVisa.expiryDate)}</Field>
        ) : (
          <Field label="RV">Not issued yet</Field>
        )}
      </Section>

      {isBalancePeriod && (
        <Section icon={<FileCheck className="h-4 w-4 text-emerald-600" />} title="Balance Period Visa">
          {penalty.balancePeriodVisa ? (
            <>
              <Field label="RV number">{penalty.balancePeriodVisa.visaNumber ?? "—"}</Field>
              <Field label="RV issued">{formatPenaltyDate(penalty.balancePeriodVisa.issuedDate)}</Field>
              <Field label="RV expiry">{formatPenaltyDate(penalty.balancePeriodVisa.expiryDate)}</Field>
            </>
          ) : (
            <Field label="Balance period">Not stamped yet</Field>
          )}
        </Section>
      )}

      <Section icon={<MessageSquare className="h-4 w-4 text-slate-600" />} title="Remarks & Waiver">
        <div className="sm:col-span-2 lg:col-span-3">
          <Field label="Remarks">
            <span className="whitespace-pre-wrap font-normal">{penalty.remarks || "—"}</span>
          </Field>
        </div>
        <Field label="Waived by">{penalty.status === "WAIVED" ? (penalty.waivedByName ?? "—") : "—"}</Field>
        <Field label="Waived on">{penalty.status === "WAIVED" ? formatPenaltyDate(penalty.waivedAt) : "—"}</Field>
        <Field label="Cleared on">{penalty.isBilled ? formatPenaltyDate(penalty.billedAt) : "—"}</Field>
        <Field label="Created">{formatPenaltyDate(penalty.createdAt)}</Field>
        <Field label="Last updated">{formatPenaltyDate(penalty.updatedAt)}</Field>
      </Section>
    </div>
  );
}
