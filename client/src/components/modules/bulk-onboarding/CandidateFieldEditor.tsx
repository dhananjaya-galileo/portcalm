"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ChevronDown, ChevronUp, Pencil, Save, X } from "lucide-react";
import type { BulkCandidateParsedRow } from "@/api/onboarding-division/bulkCandidates";
import {
  BULK_FIELD_DEFINITIONS,
  BULK_FIELD_GROUPS,
  BulkFieldDefinition,
  getMissingRequiredFields,
  getRequirementLabel,
  isFieldRequiredForType,
  isFieldValueEmpty,
} from "@/lib/bulk-onboarding/fieldConfig";
import {
  calculateContractEndDate,
  getContractPeriodOptions,
  PROBATION_PERIOD_OPTIONS,
} from "@/lib/bulk-onboarding/employmentUtils";
import { joinShiftTimes } from "@/utils/shift-time";
import {
  DepartmentOption,
  revalidateCandidateRow,
  rowToEditValues,
} from "@/lib/bulk-onboarding/revalidateRow";
import ShiftTimeMultiSelect from "@/components/modules/canididate-onboarding/ShiftTimeMultiSelect";
import BulkContactNumberInput from "@/components/modules/bulk-onboarding/BulkContactNumberInput";
import StructuredAddressFields from "@/components/common/StructuredAddressFields";

interface Props {
  row: BulkCandidateParsedRow;
  departments: DepartmentOption[];
  subdivisionShiftTimes: string[];
  subdivisionWorkLocations: string[];
  agreementValidityPeriod?: string | null;
  onSave: (updated: BulkCandidateParsedRow) => void;
  onCancel?: () => void;
}

function RequirementBadge({
  field,
  employeeType,
  values,
}: {
  field: BulkFieldDefinition;
  employeeType: string;
  values: Record<string, string>;
}) {
  const kind = getRequirementLabel(field, employeeType, values);
  if (kind === "optional") {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide bg-gray-100 text-gray-500">
        Optional
      </span>
    );
  }
  const labels: Record<string, string> = {
    required: "Required",
    "required-local": "Required (Local)",
    "required-expat": "Required (Expat)",
    conditional: "Required",
  };
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide bg-red-100 text-red-700">
      {labels[kind] ?? "Required"}
    </span>
  );
}

export default function CandidateFieldEditor({
  row,
  departments,
  subdivisionShiftTimes,
  subdivisionWorkLocations,
  agreementValidityPeriod,
  onSave,
  onCancel,
}: Props) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    rowToEditValues(row, departments),
  );
  const [expandedOptionalGroups, setExpandedOptionalGroups] = useState<
    Record<string, boolean>
  >({});
  const [showValidation, setShowValidation] = useState(false);
  const [sameAsPermanent, setSameAsPermanent] = useState(false);

  useEffect(() => {
    setValues(rowToEditValues(row, departments));
    setShowValidation(false);
    setSameAsPermanent(false);
  }, [row, departments]);

  useEffect(() => {
    if (subdivisionShiftTimes.length === 1 && !values.shiftTime?.trim()) {
      setValues((prev) => ({
        ...prev,
        shiftTime: joinShiftTimes(subdivisionShiftTimes),
      }));
    }
  }, [subdivisionShiftTimes, values.shiftTime]);

  const employeeType = values.employeeType || "Local";
  const isExpat = employeeType.toLowerCase() === "expat";

  const selectedDept = departments.find((d) => d.id === values.departmentId);
  const designations = selectedDept?.designations ?? [];

  const missingRequired = useMemo(
    () => getMissingRequiredFields(values, employeeType),
    [values, employeeType],
  );

  const setField = (key: string, val: string) => {
    setValues((prev) => {
      const next = { ...prev, [key]: val };
      if (key === "permanentAddress" && sameAsPermanent) {
        next.residentialAddress = val;
      }
      if (key === "departmentId") {
        next.designationId = "";
      }
      if (key === "employeeType" && val.toLowerCase() === "expat" && next.contractPeriod === "6") {
        next.contractPeriod = "";
      }
      if (key === "employeeType" || key === "contractPeriod") {
        const allowed = getContractPeriodOptions(
          next.employeeType || "Local",
          agreementValidityPeriod,
        ).map((o) => o.value);
        if (next.contractPeriod && !allowed.includes(next.contractPeriod)) {
          next.contractPeriod = "";
        }
      }
      return next;
    });
  };

  const calculatedContractEndDate = useMemo(
    () =>
      calculateContractEndDate(
        values.commencementDate ?? "",
        values.contractPeriod ?? "",
      ),
    [values.commencementDate, values.contractPeriod],
  );

  const handleSave = () => {
    setShowValidation(true);
    if (missingRequired.length > 0) return;
    const updated = revalidateCandidateRow(
      row.rowNumber,
      values,
      row.payload,
      departments,
      subdivisionShiftTimes,
      subdivisionWorkLocations,
      agreementValidityPeriod,
    );
    onSave(updated);
  };

  const renderInput = (field: BulkFieldDefinition, required: boolean) => {
    const isMissing = required && isFieldValueEmpty(field, values);

    const missingSelectClass =
      "w-full px-3 py-2 text-sm border-2 border-red-500 rounded-lg bg-red-50 ring-2 ring-red-200 focus:outline-none focus:ring-2 focus:ring-red-400";
    const missingInputClass =
      "w-full px-3 py-2 text-sm border-2 border-red-500 rounded-lg bg-red-50 ring-2 ring-red-200 focus:outline-none focus:ring-2 focus:ring-red-400";

    if (field.key === "contactNumber" || field.type === "phone") {
      return (
        <BulkContactNumberInput
          value={values.contactNumber ?? ""}
          onChange={(next) => setField("contactNumber", next)}
          error={isMissing}
          required={required}
        />
      );
    }

    if (field.key === "shiftTime" || field.type === "shiftTime") {
      return (
        <div className="space-y-1">
          <ShiftTimeMultiSelect
            options={subdivisionShiftTimes}
            value={values.shiftTime ?? ""}
            onChange={(next) => setField("shiftTime", next)}
            error={
              isMissing
                ? subdivisionShiftTimes.length === 0
                  ? "No shift times configured for your subdivision"
                  : "Select at least one shift time"
                : undefined
            }
          />
          {subdivisionShiftTimes.length > 0 && (
            <p className="text-xs text-gray-500">
              Options from your assigned subdivision only.
            </p>
          )}
        </div>
      );
    }

    const baseClass = isMissing
      ? missingInputClass
      : `w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${
          required
            ? "border-amber-300 bg-amber-50/40"
            : "border-gray-300 bg-white"
        }`;

    const selectClass = isMissing ? missingSelectClass : baseClass;

    const emptyRequiredOption = required
      ? "— Select (required) —"
      : "— Select —";

    if (field.key === "contractPeriod") {
      const options = getContractPeriodOptions(
        employeeType,
        agreementValidityPeriod,
      );
      return (
        <div className="space-y-2">
          <select
            value={values.contractPeriod ?? ""}
            onChange={(e) => setField("contractPeriod", e.target.value)}
            className={selectClass}
            required={required}
          >
            <option value="">{emptyRequiredOption}</option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {calculatedContractEndDate && (
            <p className="text-xs text-blue-700 bg-blue-50 rounded-lg px-3 py-2">
              Contract end date (auto-calculated):{" "}
              <span className="font-semibold">{calculatedContractEndDate}</span>
            </p>
          )}
        </div>
      );
    }

    if (field.key === "probationPeriod") {
      return (
        <select
          value={values.probationPeriod ?? ""}
          onChange={(e) => setField("probationPeriod", e.target.value)}
          className={selectClass}
          required={required}
        >
          <option value="">{emptyRequiredOption}</option>
          {PROBATION_PERIOD_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    }

    if (field.key === "workLocation" || field.type === "workLocation") {
      return (
        <div className="space-y-1">
          <select
            value={values.workLocation ?? ""}
            onChange={(e) => setField("workLocation", e.target.value)}
            className={selectClass}
            required={required}
          >
            <option value="">{emptyRequiredOption}</option>
            {subdivisionWorkLocations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
          {subdivisionWorkLocations.length === 0 && (
            <p className="text-xs text-amber-700">
              No work locations configured for your subdivision.
            </p>
          )}
        </div>
      );
    }

    if (field.key === "departmentId") {
      return (
        <select
          value={values.departmentId ?? ""}
          onChange={(e) => setField("departmentId", e.target.value)}
          className={selectClass}
          required={required}
        >
          <option value="">{emptyRequiredOption}</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      );
    }

    if (field.key === "designationId") {
      return (
        <select
          value={values.designationId ?? ""}
          onChange={(e) => setField("designationId", e.target.value)}
          className={selectClass}
          disabled={!values.departmentId}
          required={required}
        >
          <option value="">{emptyRequiredOption}</option>
          {designations.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title}
            </option>
          ))}
        </select>
      );
    }

    if (field.type === "enum" && field.enumValues) {
      return (
        <select
          value={values[field.key] ?? ""}
          onChange={(e) => setField(field.key, e.target.value)}
          className={selectClass}
          required={required}
        >
          <option value="">{emptyRequiredOption}</option>
          {field.enumValues.map((v) => (
            <option key={v} value={v}>
              {v.replace(/_/g, " ")}
            </option>
          ))}
        </select>
      );
    }

    if (field.type === "date") {
      return (
        <input
          type="date"
          value={values[field.key] ?? ""}
          onChange={(e) => setField(field.key, e.target.value)}
          className={baseClass}
          required={required}
        />
      );
    }

    if (field.key === "permanentAddress" || field.key === "residentialAddress") {
      const isResidential = field.key === "residentialAddress";
      return (
        <div className="space-y-2.5">
          {isResidential && (
            <label className="inline-flex items-center gap-2 text-xs text-gray-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={sameAsPermanent}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setSameAsPermanent(checked);
                  if (checked) {
                    setField("residentialAddress", values.permanentAddress ?? "");
                  }
                }}
                className="h-3.5 w-3.5 text-blue-600 rounded"
              />
              Same as permanent address
            </label>
          )}
          <StructuredAddressFields
            compact
            value={values[field.key] ?? ""}
            onChange={(next) => setField(field.key, next)}
            disabled={isResidential && sameAsPermanent}
            required={required}
            showMissingHighlight={isMissing}
          />
        </div>
      );
    }

    return (
      <input
        type={field.type === "number" ? "number" : "text"}
        value={values[field.key] ?? ""}
        onChange={(e) => setField(field.key, e.target.value)}
        className={baseClass}
        required={required}
        placeholder={required ? "Required *" : "Optional"}
      />
    );
  };

  const renderFieldGrid = (fields: BulkFieldDefinition[]) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {fields.map((field) => {
        const required = isFieldRequiredForType(field, employeeType, values);
        const isMissing = required && isFieldValueEmpty(field, values);
        const spanClass =
          field.type === "address" ? "sm:col-span-2 lg:col-span-3" : "";
        return (
          <div
            key={field.key}
            id={`bulk-field-${field.key}`}
            className={`${spanClass} rounded-lg p-3 ${
              isMissing
                ? "bg-red-50 border-2 border-red-300"
                : required
                  ? "bg-amber-50/60 border border-amber-200"
                  : "bg-white border border-gray-200"
            }`}
          >
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <label className="text-sm font-semibold text-gray-900">
                {field.label}
                {required && (
                  <span className="text-red-600 ml-0.5" aria-hidden>
                    *
                  </span>
                )}
              </label>
              <RequirementBadge
                field={field}
                employeeType={employeeType}
                values={values}
              />
            </div>
            {renderInput(field, required)}
            {isMissing && (
              <p className="mt-1.5 text-xs text-red-600 font-medium flex items-center gap-1">
                <AlertCircle size={12} />
                {field.type === "address"
                  ? "House / Apartment, Street / City, and Country are required"
                  : "This field is required"}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="border-t border-gray-200 bg-gray-50/80 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Pencil size={18} className="text-blue-600" />
          <h3 className="font-semibold text-gray-900">
            Edit candidate — Row {row.rowNumber}
            {values.fullName ? `: ${values.fullName}` : ""}
          </h3>
        </div>
        <div className="flex gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-white"
            >
              <X size={16} />
              Close
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <Save size={16} />
            Save changes
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 mb-4 p-3 rounded-lg bg-white border border-gray-200 text-xs">
        <span className="font-semibold text-gray-700">Legend:</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-amber-200 border border-amber-400" />
          Required field
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-red-100 border-2 border-red-400" />
          Required — missing value
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 font-semibold uppercase text-[10px]">
            Optional
          </span>
          Not mandatory
        </span>
        <span className="text-red-600 font-medium">* = mandatory</span>
      </div>

      {missingRequired.length > 0 && (
        <div className="mb-4 p-4 rounded-lg bg-red-50 border-2 border-red-300">
          <div className="flex items-start gap-2 text-red-800 text-sm font-semibold mb-2">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            {missingRequired.length} required field
            {missingRequired.length !== 1 ? "s" : ""} still missing
          </div>
          <div className="flex flex-wrap gap-2">
            {missingRequired.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() =>
                  document
                    .getElementById(`bulk-field-${f.key}`)
                    ?.scrollIntoView({ behavior: "smooth", block: "center" })
                }
                className="px-2.5 py-1 text-xs font-medium bg-white border border-red-300 text-red-700 rounded-full hover:bg-red-100"
              >
                {f.label} *
              </button>
            ))}
          </div>
        </div>
      )}

      {row.errors.length > 0 && (
        <div className="mb-4 p-3 rounded-lg bg-orange-50 border border-orange-200 text-orange-900 text-sm">
          <strong>Validation notes:</strong> {row.errors.join(" · ")}
        </div>
      )}

      <div className="space-y-6 max-h-[55vh] overflow-y-auto pr-1">
        {BULK_FIELD_GROUPS.filter((g) => g.id !== "expat" || isExpat).map(
          (group) => {
            const groupRequired = BULK_FIELD_DEFINITIONS.filter(
              (f) =>
                f.group === group.id &&
                isFieldRequiredForType(f, employeeType, values),
            );
            const groupOptional = BULK_FIELD_DEFINITIONS.filter(
              (f) =>
                f.group === group.id &&
                !isFieldRequiredForType(f, employeeType, values),
            );
            const groupMissing = groupRequired.filter((f) =>
              isFieldValueEmpty(f, values),
            );

            return (
              <div
                key={group.id}
                className="rounded-xl border border-gray-200 bg-white overflow-hidden"
              >
                <div className="px-4 py-3 bg-gray-100 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-gray-800 uppercase tracking-wide">
                    {group.label}
                  </h4>
                  <span className="text-xs text-gray-600">
                    {groupRequired.length} required
                    {groupMissing.length > 0 && (
                      <span className="ml-2 text-red-600 font-semibold">
                        · {groupMissing.length} missing
                      </span>
                    )}
                  </span>
                </div>

                <div className="p-4">
                  <h5 className="text-xs font-bold text-red-700 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                    Mandatory fields ({groupRequired.length})
                  </h5>
                  {groupRequired.length > 0 ? (
                    renderFieldGrid(groupRequired)
                  ) : (
                    <p className="text-sm text-gray-500">No mandatory fields in this section.</p>
                  )}

                  {groupOptional.length > 0 && (
                    <div className="mt-6 pt-4 border-t border-dashed border-gray-200">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedOptionalGroups((prev) => ({
                            ...prev,
                            [group.id]: !prev[group.id],
                          }))
                        }
                        className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase tracking-wider hover:text-gray-700"
                      >
                        {expandedOptionalGroups[group.id] ? (
                          <ChevronUp size={16} />
                        ) : (
                          <ChevronDown size={16} />
                        )}
                        Optional fields ({groupOptional.length})
                      </button>
                      {expandedOptionalGroups[group.id] && (
                        <div className="mt-3">{renderFieldGrid(groupOptional)}</div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          },
        )}
      </div>
    </div>
  );
}
