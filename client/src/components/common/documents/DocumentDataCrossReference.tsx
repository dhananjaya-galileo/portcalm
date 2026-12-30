"use client";

import { useCallback, useState } from "react";
import { CheckCircle2, Circle, ClipboardCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { getFieldMapping } from "./DocumentFieldMapping";
import { displayValue } from "./utils";
import type { OnboardingCandidateData } from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";

interface DocumentDataCrossReferenceProps {
  data: OnboardingCandidateData;
  documentType?: string;
  documentId?: string | null;
  onVerificationChange?: (state: Record<string, boolean>) => void;
}

function makeKey(documentId: string | null | undefined, field: string) {
  return `${documentId ?? "unknown"}:${field}`;
}

export default function DocumentDataCrossReference({
  data,
  documentType,
  documentId,
  onVerificationChange,
}: DocumentDataCrossReferenceProps) {
  const fields = getFieldMapping(documentType);
  const [verifiedFields, setVerifiedFields] = useState<Record<string, boolean>>({});

  const toggleField = useCallback(
    (field: string) => {
      const key = makeKey(documentId, field);
      setVerifiedFields((prev) => {
        const next = { ...prev, [key]: !prev[key] };
        onVerificationChange?.(next);
        return next;
      });
    },
    [documentId, onVerificationChange],
  );

  if (!documentType || fields.length === 0) {
    return (
      <Card className="p-8 border-dashed bg-white">
        <div className="text-center">
          <ClipboardCheck className="h-8 w-8 text-gray-300 mx-auto mb-3" />
          <p className="text-sm text-gray-500">
            No field mapping configured for{" "}
            <span className="font-medium text-gray-700">
              {documentType || "this document type"}
            </span>
          </p>
        </div>
      </Card>
    );
  }

  const verifiedCount = fields.filter((f) =>
    verifiedFields[makeKey(documentId, f.dataField as string)]
  ).length;
  const allVerified = verifiedCount === fields.length;
  const pct = Math.round((verifiedCount / fields.length) * 100);

  return (
    <Card className="p-0 overflow-hidden h-full min-h-0 flex flex-col border-gray-200 shadow-none bg-white">
      {/* Header with progress */}
      <div className="px-5 py-4 border-b border-gray-100 bg-white space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Data Cross-Reference</h3>
          <span
            className={`text-xs font-medium tabular-nums ${
              allVerified ? "text-emerald-600" : "text-gray-500"
            }`}
          >
            {verifiedCount}/{fields.length} verified
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ease-out ${
              allVerified ? "bg-emerald-500" : "bg-blue-500"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <ScrollArea className="flex-1 min-h-0">
        <div className="p-4 space-y-2.5">
          {fields.map((field) => {
            const rawValue = (data as Record<string, unknown>)[
              field.dataField as string
            ];
            const key = makeKey(documentId, field.dataField as string);
            const isVerified = verifiedFields[key];

            return (
              <div
                key={field.dataField as string}
                role="button"
                tabIndex={0}
                onClick={() => toggleField(field.dataField as string)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleField(field.dataField as string);
                  }
                }}
                className={`w-full text-left flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                  isVerified
                    ? "border-emerald-200 bg-emerald-50/60"
                    : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50"
                }`}
              >
                <Checkbox
                  id={`verify-${key}`}
                  checked={isVerified}
                  tabIndex={-1}
                  className="mt-0.5 pointer-events-none data-[state=checked]:bg-emerald-600 data-[state=checked]:border-emerald-600"
                />
                <div className="flex-1 min-w-0">
                  <Label
                    htmlFor={`verify-${key}`}
                    className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide"
                  >
                    {field.label}
                  </Label>
                  <div className="flex items-center gap-1.5 mt-1">
                    {isVerified ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="h-3.5 w-3.5 text-gray-300 shrink-0" />
                    )}
                    <p
                      className={`text-sm font-medium break-words ${
                        isVerified ? "text-emerald-900" : "text-gray-900"
                      }`}
                    >
                      {displayValue(rawValue, field.dataField as string)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>

      <div className="px-5 py-3 border-t border-gray-100 bg-gray-50/50 shrink-0">
        <p className="text-xs text-gray-400">
          Tap a field once you&apos;ve confirmed it matches the document.
        </p>
      </div>
    </Card>
  );
}
