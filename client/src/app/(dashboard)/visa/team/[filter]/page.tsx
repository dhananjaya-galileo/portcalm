import { redirect } from "next/navigation";
import VisaFilterPageContent from "@/components/modules/visa/shared/VisaFilterPageContent";

const VALID_FILTERS = [
  "total",
  "pending",
  "approved",
  "reverted",
  "le-workorder",
  "pcec",
  "die",
  "hcu",
  "hcu-booking",
  "hcu-status",
  "passport-acknowledgement",
  "police-clearance",
  "rv",
  "rv-request-batch",
  "rv-penalty",
  "balance-period",
];

export default async function VisaTeamFilterPage({
  params,
}: {
  params: Promise<{ filter: string }>;
}) {
  const { filter } = await params;
  let normalized = filter.toLowerCase().trim().replace(/^le_/, "le-");
  if (normalized === "hcu-booking" || normalized === "hcu-status") {
    normalized = "hcu";
  }

  if (!VALID_FILTERS.includes(normalized)) {
    redirect("/404");
  }

  return (
    <VisaFilterPageContent
      filter={normalized}
      basePath="/visa/team"
    />
  );
}
