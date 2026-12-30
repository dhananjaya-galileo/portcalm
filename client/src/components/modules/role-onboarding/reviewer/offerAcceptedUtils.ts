import type {
  ApprovedOfferLettersBySubdivisionRow,
  OfferAcceptedSubdivisionFilterOption,
} from "@/api/onboarding-team";

export type AcceptedCandidateRow = {
  id: string;
  fullName: string | null;
  email: string;
  designation?: string | null;
  status: string;
  offerStatus: "accepted";
  divisionCode?: string | null;
  subdivisionCode?: string | null;
  divisionErMarkJoined: boolean | null;
  divisionHeadConfirmed?: boolean | null;
  hrbpConfirmed?: boolean | null;
  onBoardingReviewerConfirmed: boolean | null;
  offerRespondedAt?: string | null;
  profilePhotoUrl?: string | null;
  joiningDate?: string | null;
  commencementDate?: string | null;
  [key: string]: unknown;
};

export function buildSubdivisionCounts(
  rows: AcceptedCandidateRow[],
  subdivisionOptions: OfferAcceptedSubdivisionFilterOption[],
): ApprovedOfferLettersBySubdivisionRow[] {
  const countByCode = new Map<string, number>();

  for (const row of rows) {
    const key = row.subdivisionCode
      ? String(row.subdivisionCode)
      : "__UNASSIGNED__";
    countByCode.set(key, (countByCode.get(key) ?? 0) + 1);
  }

  const nameByCode = new Map(
    subdivisionOptions.map((sub) => [sub.code, sub.name]),
  );

  return [...countByCode.entries()]
    .map(([code, count]) => {
      if (code === "__UNASSIGNED__") {
        return {
          subdivisionCode: null,
          subdivisionName: "Unassigned",
          count,
        };
      }
      return {
        subdivisionCode: code,
        subdivisionName: nameByCode.get(code) ?? code,
        count,
      };
    })
    .sort(
      (a, b) =>
        b.count - a.count ||
        a.subdivisionName.localeCompare(b.subdivisionName),
    );
}

export function filterAcceptedCandidates(
  rows: AcceptedCandidateRow[],
  opts: {
    search?: string;
    status?: "all" | "confirmed" | "pending";
    divisionCode?: string;
    subdivisionCode?: string;
  },
): AcceptedCandidateRow[] {
  let result = rows;

  if (opts.divisionCode && opts.divisionCode !== "all") {
    result = result.filter((row) => row.divisionCode === opts.divisionCode);
  }

  if (opts.subdivisionCode && opts.subdivisionCode !== "all") {
    if (opts.subdivisionCode === "unassigned") {
      result = result.filter((row) => !row.subdivisionCode);
    } else {
      result = result.filter(
        (row) => row.subdivisionCode === opts.subdivisionCode,
      );
    }
  }

  const searchTrim = opts.search?.trim().toLowerCase();
  if (searchTrim) {
    result = result.filter((row) => {
      const name = (row.fullName ?? "").toLowerCase();
      const email = (row.email ?? "").toLowerCase();
      const designation = (row.designation ?? "").toLowerCase();
      return (
        name.includes(searchTrim) ||
        email.includes(searchTrim) ||
        designation.includes(searchTrim)
      );
    });
  }

  if (opts.status === "confirmed") {
    result = result.filter((row) => row.onBoardingReviewerConfirmed);
  } else if (opts.status === "pending") {
    result = result.filter((row) => !row.onBoardingReviewerConfirmed);
  }

  return [...result].sort((a, b) => {
    const aDate = a.offerRespondedAt
      ? new Date(a.offerRespondedAt as string).getTime()
      : 0;
    const bDate = b.offerRespondedAt
      ? new Date(b.offerRespondedAt as string).getTime()
      : 0;
    return bDate - aDate;
  });
}
