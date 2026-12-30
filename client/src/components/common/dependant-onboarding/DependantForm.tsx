"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import ReactSelect from "react-select";
import toast from "react-hot-toast";
import { Plus, Loader2, Info } from "lucide-react";
import { addDependant } from "@/api/dependant-onboarding";
import { getNationalityOptions } from "@/utils/countries";
import { parseLocalDate } from "@/utils/date-format";

const countryOptions = getNationalityOptions();

const MIN_PASSPORT_VALIDITY_MONTHS = 15;

function hasMinPassportValidity(issuedDate: string, expiryDate: string): boolean {
  if (!issuedDate || !expiryDate) return false;
  const minExpiry = new Date(issuedDate);
  minExpiry.setMonth(minExpiry.getMonth() + MIN_PASSPORT_VALIDITY_MONTHS);
  return new Date(expiryDate) >= minExpiry;
}

interface Props {
  employeeId: string;
  disabled?: boolean;
  disabledReason?: string;
  onAdded: () => void;
}

// Mirrors the family-member fields on CandidateVisaImmigration/EmployeeVisaImmigration
// used in the main candidate onboarding form (ExpatVisaForm.tsx).
const EMPTY = {
  relationWithCandidate: "" as "" | "SPOUSE" | "CHILDREN",
  passportFullName: "",
  passportNumber: "",
  passportNationality: "",
  passportPlaceIssued: "",
  passportDateIssued: "",
  passportDateExpiry: "",
  dateOfBirth: "",
  gender: "" as "" | "MALE" | "FEMALE" | "OTHER",
  departureCountry: "",
  applicantHeight: "",
  identificationMarks: "",
  naturalizationDate: "",
  naturalizationPlace: "",
  formerNationality: "",
};

type FormState = typeof EMPTY;

const REQUIRED_FIELDS: (keyof FormState)[] = [
  "relationWithCandidate",
  "passportFullName",
  "passportNumber",
  "passportNationality",
  "passportPlaceIssued",
  "passportDateIssued",
  "passportDateExpiry",
  "gender",
  "dateOfBirth",
  "departureCountry",
  "applicantHeight",
];

export default function DependantForm({ employeeId, disabled, disabledReason, onAdded }: Props) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (field: keyof FormState) => (value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async () => {
    setError(null);
    const missing = REQUIRED_FIELDS.filter((field) => !form[field]);
    if (missing.length > 0) {
      setError("Please fill in all required fields");
      return;
    }
    const dob = parseLocalDate(form.dateOfBirth);
    const minAgeDate = new Date();
    minAgeDate.setFullYear(minAgeDate.getFullYear() - 18);
    if (dob && dob > minAgeDate) {
      setError("Dependant must be at least 18 years old");
      return;
    }
    if (!hasMinPassportValidity(form.passportDateIssued, form.passportDateExpiry)) {
      setError(`Passport must have at least ${MIN_PASSPORT_VALIDITY_MONTHS} months validity remaining to process a one-year visa`);
      return;
    }
    setSaving(true);
    try {
      await addDependant(employeeId, {
        ...form,
        applicantHeight: form.applicantHeight ? Number(form.applicantHeight) : undefined,
      });
      toast.success("Dependant added successfully");
      setForm(EMPTY);
      setOpen(false);
      onAdded();
    } catch (err: any) {
      toast.error(err?.message || "Failed to add dependant");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={disabled} title={disabled ? disabledReason : undefined} className="gap-2">
          <Plus className="h-4 w-4" />
          Add Dependant
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add Dependant</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Relation *</Label>
            <Select value={form.relationWithCandidate} onValueChange={set("relationWithCandidate")}>
              <SelectTrigger>
                <SelectValue placeholder="Select relation" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="SPOUSE">Spouse</SelectItem>
                <SelectItem value="CHILDREN">Children</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {form.relationWithCandidate && (
            <div className="flex gap-2 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
              <Info className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-medium">Documents required for this dependant:</p>
                <ul className="list-disc pl-4">
                  <li>
                    Passport Bio Page <span className="text-red-500">*</span>
                  </li>
                  {form.relationWithCandidate === "SPOUSE" ? (
                    <>
                      <li>
                        Marriage Certificate (colour scanned copy) <span className="text-red-500">*</span>
                      </li>
                      <li>
                        Police Clearance (not older than 6 months) <span className="text-red-500">*</span>
                      </li>
                    </>
                  ) : (
                    <>
                      <li>
                        Parent's Marriage Certificate (colour scanned copy) <span className="text-red-500">*</span>
                      </li>
                      <li>
                        Birth Certificate <span className="text-red-500">*</span>
                      </li>
                    </>
                  )}
                </ul>
                <p>If any document is in a native language, a certified English translation is required.</p>
                <p>
                  The passport must have at least {MIN_PASSPORT_VALIDITY_MONTHS} months validity
                  remaining to process a one-year visa.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2 col-span-2">
              <Label>Full Name (as per passport) *</Label>
              <Input value={form.passportFullName} onChange={(e) => set("passportFullName")(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Gender *</Label>
              <Select value={form.gender} onValueChange={set("gender")}>
                <SelectTrigger>
                  <SelectValue placeholder="Select gender" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MALE">Male</SelectItem>
                  <SelectItem value="FEMALE">Female</SelectItem>
                  <SelectItem value="OTHER">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Date of Birth *</Label>
              <Input
                type="date"
                value={form.dateOfBirth}
                onChange={(e) => set("dateOfBirth")(e.target.value)}
                max={(() => { const d = new Date(); d.setFullYear(d.getFullYear() - 18); return d.toISOString().split("T")[0]; })()}
              />
            </div>

            <div className="space-y-2">
              <Label>Passport Number *</Label>
              <Input value={form.passportNumber} onChange={(e) => set("passportNumber")(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Nationality *</Label>
              <ReactSelect
                options={countryOptions}
                value={countryOptions.find((o) => o.value === form.passportNationality) ?? null}
                onChange={(opt) => set("passportNationality")(opt?.value ?? "")}
                placeholder="Search nationality..."
                isClearable
              />
            </div>
            <div className="space-y-2">
              <Label>Place Issued *</Label>
              <Input
                value={form.passportPlaceIssued}
                onChange={(e) => set("passportPlaceIssued")(e.target.value)}
                placeholder="e.g., New York Passport Agency"
              />
            </div>
            <div className="space-y-2">
              <Label>Date Issued *</Label>
              <Input
                type="date"
                value={form.passportDateIssued}
                onChange={(e) => set("passportDateIssued")(e.target.value)}
                max={new Date().toISOString().split("T")[0]}
              />
            </div>
            <div className="space-y-2">
              <Label>Date Expiry *</Label>
              <Input
                type="date"
                value={form.passportDateExpiry}
                onChange={(e) => set("passportDateExpiry")(e.target.value)}
                min={(() => { if (!form.passportDateIssued) return undefined; const d = new Date(form.passportDateIssued); d.setMonth(d.getMonth() + MIN_PASSPORT_VALIDITY_MONTHS); return d.toISOString().split("T")[0]; })()}
              />
            </div>
            <div className="space-y-2">
              <Label>Departure Country *</Label>
              <ReactSelect
                options={countryOptions}
                value={countryOptions.find((o) => o.value === form.departureCountry) ?? null}
                onChange={(opt) => set("departureCountry")(opt?.value ?? "")}
                placeholder="Search country..."
                isClearable
              />
            </div>
            <div className="space-y-2">
              <Label>Applicant Height (cm) *</Label>
              <Input
                type="number"
                value={form.applicantHeight}
                onChange={(e) => set("applicantHeight")(e.target.value)}
                placeholder="Height in centimeters"
              />
            </div>
            <div className="space-y-2 col-span-2">
              <Label>Identification Marks (Optional)</Label>
              <Input value={form.identificationMarks} onChange={(e) => set("identificationMarks")(e.target.value)} />
            </div>

            <div className="space-y-2">
              <Label>Naturalization Date (Optional)</Label>
              <Input type="date" value={form.naturalizationDate} onChange={(e) => set("naturalizationDate")(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Naturalization Place (Optional)</Label>
              <Input value={form.naturalizationPlace} onChange={(e) => set("naturalizationPlace")(e.target.value)} />
            </div>
            <div className="space-y-2 col-span-2">
              <Label>Former Nationality (Optional)</Label>
              <Input value={form.formerNationality} onChange={(e) => set("formerNationality")(e.target.value)} />
            </div>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            Add Dependant
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
