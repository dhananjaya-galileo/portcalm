"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { OnboardingCandidateData } from "./OnboardingCandidateDetailsView";

type OnboardingInductionCompletionCardProps = {
  data: OnboardingCandidateData | null;
  saving: boolean;
  onSave: (payload: {
    inductionCompleted: boolean;
    inductionDate: string | null;
  }) => Promise<void>;
};

function toDateInputValue(value: unknown): string {
  if (!value) return "";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function OnboardingInductionCompletionCard({
  data,
  saving,
  onSave,
}: OnboardingInductionCompletionCardProps) {
  const [inductionCompleted, setInductionCompleted] = useState(
    Boolean(data?.inductionCompleted),
  );
  const [inductionDate, setInductionDate] = useState(
    toDateInputValue(data?.inductionDate),
  );

  const handleSave = async () => {
    if (inductionCompleted && !inductionDate) {
      toast.error("Please select the induction completed date.");
      return;
    }

    await onSave({
      inductionCompleted,
      inductionDate: inductionCompleted ? inductionDate : null,
    });
  };

  return (
    <Card className="border-green-200 bg-green-50/70">
      <CardContent className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-green-900">
              Induction
            </h3>
            <p className="text-sm text-green-800">
              Mark whether the candidate induction is completed and record the completed date.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-[auto_minmax(220px,1fr)_auto] sm:items-end">
            <label className="flex items-center gap-3 rounded-lg border border-green-200 bg-white px-4 py-2">
              <input
                type="checkbox"
                checked={inductionCompleted}
                onChange={(event) => setInductionCompleted(event.target.checked)}
                className="h-4 w-4 cursor-pointer rounded border-gray-300 text-green-600 focus:ring-green-500"
              />
              <span className="text-sm font-medium text-gray-900">
                Induction completed
              </span>
            </label>

            <div className="space-y-2">
              <Label htmlFor="inductionDate">Completed Date</Label>
              <Input
                id="inductionDate"
                type="date"
                value={inductionDate}
                onChange={(event) => setInductionDate(event.target.value)}
                disabled={!inductionCompleted || saving}
                max={new Date().toISOString().slice(0, 10)}
              />
            </div>

            <Button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="min-w-28"
            >
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving
                </>
              ) : (
                "Save"
              )}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
