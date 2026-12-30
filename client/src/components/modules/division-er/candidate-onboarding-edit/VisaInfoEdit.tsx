"use client";

import {
  UseFormRegister,
  UseFormWatch,
  UseFormSetValue,
  Control,
  useFieldArray,
} from "react-hook-form";
import { Calendar, Plus, Trash2, ChevronDown, ChevronUp, User, Globe } from "lucide-react";
import { useState } from "react";
import { getCountriesWithPhoneCodes } from "@/utils/countries";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { Listbox } from "@headlessui/react";
import { parseLocalDate } from "@/utils/date-format";
import EmbassySelect from "@/components/common/embassy/EmbassySelect";

interface VisaInfoEditProps {
  register: UseFormRegister<any>;
  watch: UseFormWatch<any>;
  setValue: UseFormSetValue<any>;
  control: Control<any>;
}

const GENDER_OPTIONS = [
  { value: "MALE", label: "Male" },
  { value: "FEMALE", label: "Female" },
  { value: "OTHER", label: "Other" },
];

const RELATION_OPTIONS = [
  { value: "SPOUSE", label: "Spouse" },
  { value: "CHILDREN", label: "Children" },
  { value: "DEPENDENT", label: "Dependent" },
];

const EMPTY_VISA_RECORD = (relation: string) => ({
  id: undefined,
  relationWithCandidate: relation,
  passportFullName: "",
  passportNumber: "",
  passportNationality: "",
  passportPlaceIssued: "",
  passportDateIssued: "",
  passportDateExpiry: "",
  passportComments: "",
  gender: "",
  dateOfBirth: "",
  departureCountry: "",
  formerNationality: "",
  applicantHeight: null,
  identificationMarks: "",
  employmentVisaReferences: [],
});

// ── DatePicker field ───────────────────────────────────────────────────────────
function DateField({
  label,
  fieldPath,
  watch,
  setValue,
  required = false,
}: {
  label: string;
  fieldPath: string;
  watch: UseFormWatch<any>;
  setValue: UseFormSetValue<any>;
  required?: boolean;
}) {
  const rawValue = watch(fieldPath);
  const selected = rawValue ? parseLocalDate(rawValue) : null;

  const handleChange = (date: Date | null) => {
    if (!date || isNaN(date.getTime())) { setValue(fieldPath, null); return; }
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    setValue(fieldPath, `${yyyy}-${mm}-${dd}`, { shouldValidate: true });
  };

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <div className="relative">
        <DatePicker
          selected={selected}
          onChange={handleChange}
          dateFormat="dd/MM/yyyy"
          showYearDropdown
          scrollableYearDropdown
          yearDropdownItemNumber={80}
          placeholderText="DD/MM/YYYY"
          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
        />
        <Calendar className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
      </div>
    </div>
  );
}

// ── Country Dropdown Component (exact UI from image) ───────────────────────────
function CountryDropdown({
  value,
  onChange,
  placeholder = "Select country",
  required = false,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  label: string;
}) {
  const countries = getCountriesWithPhoneCodes();

  // Find selected country object
  const selectedCountry = countries.find(c => c.name === value);

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <div className="relative">
        <Globe className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400 pointer-events-none z-10" />
        <Listbox value={value} onChange={onChange}>
          <div className="relative">
            <Listbox.Button
              className="w-full pl-10 pr-8 py-3 border border-gray-300 rounded-lg bg-white text-left focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
            >
              <span className={value ? "text-gray-900" : "text-gray-500"}>
                {value || placeholder}
              </span>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            </Listbox.Button>

            <Listbox.Options className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md bg-white py-1 shadow-lg border focus:outline-none">
              {countries.map((country) => (
                <Listbox.Option
                  key={country.code}
                  value={country.name}
                  className={({ active }) =>
                    `px-3 py-2.5 cursor-pointer flex items-center justify-between ${
                      active ? "bg-blue-50" : ""
                    }`
                  }
                >
                  <span className="text-gray-900">{country.name}</span>
                  {/* <span className="text-gray-400 text-sm">{country.phoneCode}</span> */}
                </Listbox.Option>
              ))}
            </Listbox.Options>
          </div>
        </Listbox>
      </div>
    </div>
  );
}

// ── Single visa record form ────────────────────────────────────────────────────
function VisaRecordForm({
  index,
  isSelf,
  register,
  watch,
  setValue,
  control,
  onRemove,
}: {
  index: number;
  isSelf: boolean;
  register: UseFormRegister<any>;
  watch: UseFormWatch<any>;
  setValue: UseFormSetValue<any>;
  control: Control<any>;
  onRemove?: () => void;
}) {
  const PREFIX = `visaImmigration.${index}`;
  const passportNationalityValue = watch(`${PREFIX}.passportNationality`);
  const departureCountryValue = watch(`${PREFIX}.departureCountry`);
  const formerNationalityValue = watch(`${PREFIX}.formerNationality`);
  const genderValue = watch(`${PREFIX}.gender`);
  const relationValue = watch(`${PREFIX}.relationWithCandidate`);

  const {
    fields: employmentVisaReferenceFields,
    append: appendEmploymentVisaReference,
    remove: removeEmploymentVisaReference,
  } = useFieldArray({
    control,
    name: `${PREFIX}.employmentVisaReferences`,
  });

  return (
    <div className="space-y-6">
      {/* Hidden id */}
      <input type="hidden" {...register(`${PREFIX}.id`)} />

      {/* Relation selector for non-SELF records */}
      {!isSelf && (
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Relation to Applicant <span className="text-red-500">*</span>
          </label>
          <select
            value={relationValue ?? ""}
            onChange={(e) =>
              setValue(`${PREFIX}.relationWithCandidate`, e.target.value, {
                shouldValidate: true,
              })
            }
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white"
          >
            <option value="">Select relation</option>
            {RELATION_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Hidden for SELF */}
      {isSelf && (
        <input
          type="hidden"
          {...register(`${PREFIX}.relationWithCandidate`)}
          value="SELF"
        />
      )}

      {/* ── Passport Information ── */}
      <div>
        <p className="text-sm font-semibold text-gray-600 uppercase tracking-wide mb-4 pb-1 border-b">
          Passport Information
        </p>
        <div className="grid md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Passport Full Name <span className="text-red-500">*</span>
            </label>
            <input
              {...register(`${PREFIX}.passportFullName`, {
                required: "Required",
              })}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
              placeholder="As shown on passport"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Passport Number <span className="text-red-500">*</span>
            </label>
            <input
              {...register(`${PREFIX}.passportNumber`, { required: "Required" })}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
              placeholder="e.g. A1234567"
            />
          </div>

          {/* Passport Nationality - Using CountryDropdown */}
          <CountryDropdown
            label="Passport Nationality"
            value={passportNationalityValue || ""}
            onChange={(value) => 
              setValue(`${PREFIX}.passportNationality`, value, { shouldValidate: true })
            }
            required
            placeholder="Select passport nationality"
          />

          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Passport Place Issued <span className="text-red-500">*</span>
            </label>
            <input
              {...register(`${PREFIX}.passportPlaceIssued`, { required: "Required" })}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
              placeholder="City / country"
            />
          </div>

          <DateField
            label="Passport Date Issued"
            fieldPath={`${PREFIX}.passportDateIssued`}
            watch={watch}
            setValue={setValue}
            required
          />

          <DateField
            label="Passport Date Expiry"
            fieldPath={`${PREFIX}.passportDateExpiry`}
            watch={watch}
            setValue={setValue}
            required
          />

          <div className="space-y-2 md:col-span-2">
            <label className="block text-sm font-medium text-gray-700">
              Passport Comments
            </label>
            <input
              {...register(`${PREFIX}.passportComments`)}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
              placeholder="Any additional comments"
            />
          </div>
        </div>
      </div>

      {/* ── Country of Employment & Visa Reference Number ── */}
      <div>
        <div className="flex items-center justify-between mb-4 pb-1 border-b">
          <p className="text-sm font-semibold text-gray-600 uppercase tracking-wide">
            Country of Employment & Visa Reference Number
          </p>
          <button
            type="button"
            onClick={() =>
              appendEmploymentVisaReference({
                countryOfEmployment: "",
                visaReferenceNumber: "",
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-dashed border-gray-300 rounded-lg text-xs text-gray-600 hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>

        {employmentVisaReferenceFields.length === 0 ? (
          <p className="text-sm text-gray-400">
            No employment visa references added.
          </p>
        ) : (
          <div className="space-y-4">
            {employmentVisaReferenceFields.map((field, refIndex) => {
              const REF_PREFIX = `${PREFIX}.employmentVisaReferences.${refIndex}`;
              const countryOfEmploymentValue = watch(
                `${REF_PREFIX}.countryOfEmployment`,
              );

              return (
                <div
                  key={field.id}
                  className="grid md:grid-cols-2 gap-5 p-4 border border-gray-200 rounded-lg relative"
                >
                  <button
                    type="button"
                    onClick={() => removeEmploymentVisaReference(refIndex)}
                    className="absolute top-3 right-3 p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition"
                    title="Remove this entry"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>

                  <CountryDropdown
                    label="Country of Employment"
                    value={countryOfEmploymentValue || ""}
                    onChange={(value) =>
                      setValue(`${REF_PREFIX}.countryOfEmployment`, value, {
                        shouldValidate: true,
                      })
                    }
                    placeholder="Select country of employment"
                  />

                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">
                      Visa Reference Number
                    </label>
                    <input
                      {...register(`${REF_PREFIX}.visaReferenceNumber`)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                      placeholder="e.g., REF-2026-001"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Personal Details ── */}
      <div>
        <p className="text-sm font-semibold text-gray-600 uppercase tracking-wide mb-4 pb-1 border-b">
          Personal Details
        </p>
        <div className="grid md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Gender <span className="text-red-500">*</span>
            </label>
            <select
              value={genderValue ?? ""}
              onChange={(e) =>
                setValue(`${PREFIX}.gender`, e.target.value, {
                  shouldValidate: true,
                })
              }
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white"
            >
              <option value="">Select gender</option>
              {GENDER_OPTIONS.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>

          <DateField
            label="Date of Birth"
            fieldPath={`${PREFIX}.dateOfBirth`}
            watch={watch}
            setValue={setValue}
            required
          />

          {/* Departure Country - Using CountryDropdown */}
          <CountryDropdown
            label="Departure Country"
            value={departureCountryValue || ""}
            onChange={(value) => {
              setValue(`${PREFIX}.departureCountry`, value, { shouldValidate: true });
              // The embassy list follows the country, so a previous choice no longer applies
              if (watch(`${PREFIX}.embassyId`)) {
                setValue(`${PREFIX}.embassyId`, null, { shouldDirty: true });
              }
            }}
            required
            placeholder="Select departure country"
          />

          {/* Embassy for the DIE Request Letter (PP-1373): Entry Visa, applicant only */}
          {isSelf && watch("entryType") === "ENTRY_VISA" && (
            <EmbassySelect
              country={departureCountryValue || undefined}
              value={watch(`${PREFIX}.embassyId`)}
              onChange={(id) =>
                setValue(`${PREFIX}.embassyId`, id, { shouldDirty: true })
              }
            />
          )}

          {/* Former Nationality - Using CountryDropdown */}
          <CountryDropdown
            label="Former Nationality"
            value={formerNationalityValue || ""}
            onChange={(value) =>
              setValue(`${PREFIX}.formerNationality`, value, { shouldValidate: true })
            }
            required={false}
            placeholder="Previous nationality (if applicable)"
          />

          {isSelf && (
            <>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">
                  Applicant Height (cm)
                </label>
                <input
                  type="number"
                  {...register(`${PREFIX}.applicantHeight`, { valueAsNumber: true })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                  placeholder="Height in centimetres"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">
                  Identification Marks
                </label>
                <input
                  {...register(`${PREFIX}.identificationMarks`)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                  placeholder="Any distinguishing marks"
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────
export default function VisaInfoEdit({
  register,
  watch,
  setValue,
  control,
}: VisaInfoEditProps) {
  const { fields, append, remove } = useFieldArray({
    control,
    name: "visaImmigration",
  });

  // Track which accordion panels are expanded (all open by default)
  const [expanded, setExpanded] = useState<Record<number, boolean>>(() =>
    Object.fromEntries(fields.map((_, i) => [i, true])),
  );

  const toggle = (i: number) =>
    setExpanded((prev) => ({ ...prev, [i]: !prev[i] }));

  const addDependant = (relation: string) => {
    append(EMPTY_VISA_RECORD(relation));
    const newIndex = fields.length;
    setExpanded((prev) => ({ ...prev, [newIndex]: true }));
  };

  const removeDependant = (index: number) => {
    remove(index);
    setExpanded((prev) => {
      const next: Record<number, boolean> = {};
      Object.entries(prev).forEach(([k, v]) => {
        const ki = Number(k);
        if (ki < index) next[ki] = v;
        else if (ki > index) next[ki - 1] = v;
      });
      return next;
    });
  };

  if (fields.length === 0) {
    return (
      <div className="py-12 text-center text-gray-500 border-2 border-dashed border-gray-200 rounded-lg">
        <p>No visa / immigration record found.</p>
        <button
          type="button"
          onClick={() => addDependant("SELF")}
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition"
        >
          <Plus className="h-4 w-4" /> Add Applicant Record
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {fields.map((field, index) => {
        const relationValue = watch(`visaImmigration.${index}.relationWithCandidate`);
        const isSelf = relationValue === "SELF" || index === 0;
        const label = isSelf
          ? "Applicant (Self)"
          : RELATION_OPTIONS.find((r) => r.value === relationValue)?.label ??
            `Dependant ${index}`;

        return (
          <div key={field.id} className="border border-gray-200 rounded-xl overflow-hidden">
            {/* Accordion header */}
            <div
              className={`flex items-center justify-between px-5 py-4 cursor-pointer select-none ${
                isSelf ? "bg-blue-50" : "bg-gray-50"
              }`}
              onClick={() => toggle(index)}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-semibold ${
                    isSelf ? "bg-blue-600" : "bg-gray-500"
                  }`}
                >
                  <User className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-semibold text-gray-900 text-sm">{label}</p>
                  {!isSelf && (
                    <p className="text-xs text-gray-500">Dependant record #{index}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!isSelf && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); removeDependant(index); }}
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition"
                    title="Remove this dependant"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                {expanded[index] ? (
                  <ChevronUp className="h-4 w-4 text-gray-500" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-gray-500" />
                )}
              </div>
            </div>

            {/* Accordion body */}
            {expanded[index] && (
              <div className="p-5 bg-white">
                <VisaRecordForm
                  index={index}
                  isSelf={isSelf}
                  register={register}
                  watch={watch}
                  setValue={setValue}
                  control={control}
                  onRemove={!isSelf ? () => removeDependant(index) : undefined}
                />
              </div>
            )}
          </div>
        );
      })}

      {/* Add dependant buttons */}
      <div className="pt-2">
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">
          Add Dependant
        </p>
        <div className="flex flex-wrap gap-2">
          {RELATION_OPTIONS.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => addDependant(r.value)}
              className="inline-flex items-center gap-2 px-4 py-2 border border-dashed border-gray-300 rounded-lg text-sm text-gray-600 hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              Add {r.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}