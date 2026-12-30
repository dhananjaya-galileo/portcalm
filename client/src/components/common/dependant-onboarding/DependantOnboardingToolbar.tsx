"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Send } from "lucide-react";
import DependantForm from "./DependantForm";
import { getDependants, initiateDependantOnboarding } from "@/api/dependant-onboarding";

const MAX_DEPENDANTS = 4;
const NON_SELF = (vi: any) => vi.relationWithCandidate && vi.relationWithCandidate !== "SELF";

const REQUIRED_DOCS: Record<string, string[]> = {
  SPOUSE: ["PASSPORT", "PASSPORT-PAGES", "MARRIAGE-CERT", "POL-CLEAR"],
  CHILDREN: ["PASSPORT", "PASSPORT-PAGES", "POL-CLEAR"],
};

function allDocsUploaded(visaImmigration: any[]): boolean {
  return visaImmigration.filter(NON_SELF).every((vi) => {
    const required = REQUIRED_DOCS[vi.relationWithCandidate] ?? [];
    const uploaded = new Set((vi.documents ?? []).map((d: any) => d.documentType));
    return required.every((t) => uploaded.has(t));
  });
}

interface Props {
  employeeId: string;
  visaImmigration: any[];
  onChanged: () => void | Promise<void>;
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-yellow-100 text-yellow-800",
  IN_PROGRESS: "bg-blue-100 text-blue-800",
  APPROVED: "bg-green-100 text-green-800",
  REJECTED: "bg-red-100 text-red-800",
  CANCELLED: "bg-gray-100 text-gray-800",
};

export default function DependantOnboardingToolbar({ employeeId, visaImmigration, onChanged }: Props) {
  const [onboarding, setOnboarding] = useState<any>(null);
  const [checking, setChecking] = useState(true);
  const [initiating, setInitiating] = useState(false);

  const dependantCount = visaImmigration.filter(NON_SELF).length;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setChecking(true);
      try {
        const res = await getDependants(employeeId);
        if (!cancelled) setOnboarding(res?.data?.onboarding ?? null);
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [employeeId, dependantCount]);

  const handleInitiate = async () => {
    setInitiating(true);
    try {
      await initiateDependantOnboarding(employeeId);
      await onChanged();
      const res = await getDependants(employeeId);
      setOnboarding(res?.data?.onboarding ?? null);
    } finally {
      setInitiating(false);
    }
  };

  // Dependant onboarding can be initiated only once; after that the dependant list is locked.
  const initiated = !!onboarding;
  const canInitiate = dependantCount > 0 && !initiated && !checking && allDocsUploaded(visaImmigration);
  const addDisabledReason = initiated
    ? "Dependant onboarding has already been initiated"
    : dependantCount >= MAX_DEPENDANTS
      ? "Maximum of 4 dependants reached"
      : undefined;

  return (
    <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
      <div className="text-sm text-gray-500">
        Dependants: {dependantCount}/{MAX_DEPENDANTS}
        {onboarding && (
          <span className="ml-2">
            Onboarding{" "}
            <Badge className={STATUS_COLORS[onboarding.status] ?? "bg-gray-100 text-gray-800"}>
              {onboarding.status}
            </Badge>
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <DependantForm
          employeeId={employeeId}
          disabled={checking || !!addDisabledReason}
          disabledReason={addDisabledReason}
          onAdded={onChanged}
        />
        <Button
          variant="outline"
          className="gap-2"
          disabled={!canInitiate || initiating}
          title={initiated ? "Dependant onboarding has already been initiated" : undefined}
          onClick={handleInitiate}
        >
          {initiating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Initiate Dependant Onboarding
        </Button>
      </div>
    </div>
  );
}
