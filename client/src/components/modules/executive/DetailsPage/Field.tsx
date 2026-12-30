// app/(dashboard)/executive/candidate-details/[id]/components/Field.tsx
import React from 'react';
import { Label } from '@/components/ui/label';

interface FieldProps {
  label: string;
  value: any;
  icon?: React.ReactNode;
  className?: string;
}

export function Field({ label, value, icon, className = "" }: FieldProps) {
  const display =
    value === null || value === undefined || value === ""
      ? "-"
      : typeof value === "boolean"
        ? value
          ? "Yes"
          : "No"
        : value;

  return (
    <div
      className={`space-y-1.5 p-4 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 transition-colors ${className}`}
    >
      <div className="flex items-center gap-2">
        {icon && <div className="text-gray-400">{icon}</div>}
        <Label className="text-xs font-medium text-gray-500 uppercase tracking-wider">
          {label}
        </Label>
      </div>
      <p className="text-sm font-medium text-gray-900 break-words">{display}</p>
    </div>
  );
}