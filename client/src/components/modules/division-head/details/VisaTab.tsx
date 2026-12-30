import { format } from "date-fns";
import { Fragment } from "react";
import { Globe } from "lucide-react";
import Field from "./Field";

interface VisaTabProps {
  visa: any;
}

export default function VisaTab({ visa }: VisaTabProps) {
  if (!visa) {
    return (
      <div className="text-center py-12 bg-white rounded-lg border">
        <div className="mx-auto w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
          <Globe className="h-8 w-8 text-gray-400" />
        </div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          No Visa Records
        </h3>
        <p className="text-gray-500">
          No visa information available for this candidate.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      <Field label="Passport Number" value={visa.passportNumber} />
      <Field label="Passport Full Name" value={visa.passportFullName} />
      <Field label="Passport Nationality" value={visa.passportNationality} />
      <Field label="Place Issued" value={visa.passportPlaceIssued} />
      {Array.isArray(visa.employmentVisaReferences) &&
        visa.employmentVisaReferences.map((ref: any, idx: number) => (
          <Fragment key={idx}>
            <Field
              label={`Country of Employment${visa.employmentVisaReferences.length > 1 ? ` (${idx + 1})` : ""}`}
              value={ref.countryOfEmployment}
            />
            <Field
              label={`Visa Reference Number${visa.employmentVisaReferences.length > 1 ? ` (${idx + 1})` : ""}`}
              value={ref.visaReferenceNumber}
            />
          </Fragment>
        ))}
      <Field
        label="Issued Date"
        value={
          visa.passportDateIssued
            ? format(new Date(visa.passportDateIssued), "PPP")
            : "-"
        }
      />
      <Field
        label="Expiry Date"
        value={
          visa.passportDateExpiry
            ? format(new Date(visa.passportDateExpiry), "PPP")
            : "-"
        }
      />
      <Field
        label="Arrival Date"
        value={
          visa.arrivalDateToSriLanka
            ? format(new Date(visa.arrivalDateToSriLanka), "PPP")
            : "-"
        }
      />
      <Field
        label="Comments"
        value={visa.passportComments}
        className="md:col-span-2 lg:col-span-3"
      />
    </div>
  );
}