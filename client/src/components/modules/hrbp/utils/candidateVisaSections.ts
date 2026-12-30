import { formatHealthCheckAppointmentTimesDisplay } from "@/lib/healthCheckAppointmentTime";
import { formatDateSafe } from "@/utils/date-format";

export interface VisaSection {
  title: string;
  fields: { label: string; value: string }[];
}

type VisaRecord = Record<string, unknown>;

const formatDate = (value: unknown): string => {
  if (!value) return "";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
};

const formatText = (value: unknown): string =>
  value === null || value === undefined ? "" : String(value);

const formatEnum = (value: unknown): string => formatText(value).replace(/_/g, " ");

/** Heading for one visa immigration record, e.g. "Self — John Doe". */
export function getVisaRecordTitle(record: VisaRecord, index: number): string {
  const relation = formatText(record.relationWithCandidate);
  const label = relation
    ? relation.charAt(0) + relation.slice(1).toLowerCase()
    : `Member ${index + 1}`;
  const fullName = formatText(record.passportFullName);
  return fullName ? `${label} — ${fullName}` : label;
}

/**
 * Groups a candidate visa immigration record into display sections for the
 * HRBP / HRBP Head candidate detail pages. Passport fields are always listed;
 * every other field is listed only when it has a value, and empty sections
 * are dropped.
 */
export function getVisaSections(record: VisaRecord): VisaSection[] {
  const references = Array.isArray(record.employmentVisaReferences)
    ? (record.employmentVisaReferences as VisaRecord[])
    : [];
  const numbered = (label: string, index: number) =>
    references.length > 1 ? `${label} (${index + 1})` : label;

  const sections: VisaSection[] = [
    {
      title: "Personal Details",
      fields: [
        { label: "Gender", value: formatText(record.gender) },
        { label: "Date of Birth", value: record.dateOfBirth ? formatDateSafe(record.dateOfBirth, "MMM d, yyyy") : "" },
        { label: "Former Nationality", value: formatText(record.formerNationality) },
        { label: "Height (cm)", value: formatText(record.applicantHeight) },
        { label: "Identification Marks", value: formatText(record.identificationMarks) },
        { label: "Departure Country", value: formatText(record.departureCountry) },
        ...references.flatMap((ref, index) => [
          {
            label: numbered("Country of Employment", index),
            value: formatText(ref.countryOfEmployment),
          },
          {
            label: numbered("Visa Reference Number", index),
            value: formatText(ref.visaReferenceNumber),
          },
        ]),
        { label: "Arrival Date (Sri Lanka)", value: formatDate(record.arrivalDateToSriLanka) },
      ],
    },
    {
      title: "Visa & Entry Details",
      fields: [
        { label: "Landing Endorsement Type", value: formatEnum(record.landingEndorsementType) },
        { label: "LE Issued Date", value: formatDate(record.landingEndorsementIssuedDate) },
        { label: "LE Re-issued Date", value: formatDate(record.landingEndorsementReissuedDate) },
        { label: "Entry Visa Issued", value: formatDate(record.entryVisaIssuedDate) },
        { label: "Entry Visa Re-issued", value: formatDate(record.entryVisaReissuedDate) },
        { label: "POEA Clearance Date", value: formatDate(record.poeaClearanceDate) },
      ],
    },
    {
      title: "Residence Visa",
      fields: [
        { label: "Application Type", value: formatEnum(record.residenceVisaApplicationType) },
        { label: "RV Number", value: formatText(record.residenceVisaNumber) },
        { label: "RV Issued Date", value: formatDate(record.residenceVisaIssuedDate) },
        { label: "RV Expiry Date", value: formatDate(record.residenceVisaExpiryDate) },
        { label: "Validity Period (days)", value: formatText(record.residenceVisaValidityPeriod) },
      ],
    },
    {
      title: "Health Check",
      fields: [
        { label: "Appointment Date", value: formatDate(record.healthCheckAppointment) },
        {
          label: "Proposed HCU Times",
          value: record.healthCheckAppointmentTime
            ? formatText(
                formatHealthCheckAppointmentTimesDisplay(
                  String(record.healthCheckAppointmentTime),
                ),
              )
            : "",
        },
        { label: "Confirmed HCU Booking Time", value: formatText(record.hcuBookedAppointmentTime) },
        { label: "Result Status", value: formatEnum(record.healthCheckResultStatus) },
      ],
    },
  ]
    .map((section) => ({
      ...section,
      fields: section.fields.filter((field) => field.value !== ""),
    }))
    .filter((section) => section.fields.length > 0);

  return [
    {
      title: "Passport Details",
      fields: [
        { label: "Passport Number", value: formatText(record.passportNumber) || "N/A" },
        { label: "Full Name", value: formatText(record.passportFullName) || "N/A" },
        { label: "Nationality", value: formatText(record.passportNationality) || "N/A" },
        { label: "Place Issued", value: formatText(record.passportPlaceIssued) || "N/A" },
        { label: "Date Issued", value: formatDate(record.passportDateIssued) || "N/A" },
        { label: "Date Expiry", value: formatDate(record.passportDateExpiry) || "N/A" },
        ...(record.passportComments
          ? [{ label: "Comments", value: formatText(record.passportComments) }]
          : []),
      ],
    },
    ...sections,
  ];
}
