"use client";

import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  extractId,
  extractSlug,
  isUuid,
  slugToDisplayName,
} from "@/utils/slug-id";

function BreadcrumbLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="text-foreground transition-colors hover:text-foreground/80"
    >
      {children}
    </Link>
  );
}

function isIdSegment(segment: string): boolean {
  return (
    /^[A-Z]+-[A-Z]+-\d+-\d+$/.test(segment) ||
    /^[0-9a-f-]+$/i.test(segment)
  );
}

function appendNameQuery(href: string, searchParams: URLSearchParams): string {
  const name = searchParams.get("name");
  if (!name) return href;
  const separator = href.includes("?") ? "&" : "?";
  return `${href}${separator}name=${encodeURIComponent(name)}`;
}

/** Division Head edit routes use /candidates/{id}/edit but detail lives under /{filter}/{id}. */
function getDivisionHeadListFilter(searchParams: URLSearchParams): string {
  const from = searchParams.get("from");
  if (from === "division-head-corrections") return "corrections";
  if (from === "division-head") return "pending";
  return "pending";
}

function resolveDivisionHeadCandidatesHref(
  filteredSegments: string[],
  index: number,
  searchParams: URLSearchParams,
): string | null {
  if (filteredSegments[0] !== "division-head") return null;

  const candidatesIdx = filteredSegments.indexOf("candidates");
  if (candidatesIdx === -1) return null;

  const filter = getDivisionHeadListFilter(searchParams);

  if (index === candidatesIdx) {
    return `/division-head/${filter}`;
  }

  const rawSegment = filteredSegments[index];
  if (index === candidatesIdx + 1 && isIdSegment(rawSegment)) {
    const id = extractId(rawSegment);
    return appendNameQuery(`/division-head/${filter}/${id}`, searchParams);
  }

  return null;
}

export function DynamicBreadcrumb() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const rawSegments = pathname.split("/").filter(Boolean);

  // remove route groups like (dashboard)
  const filteredSegments = rawSegments.filter(
    (seg) => !(seg.startsWith("(") && seg.endsWith(")"))
  );

  const segments = filteredSegments.map((segment, index) => {
    // Hide "view" and "upload" intermediary segments — the UUID after them carries the label
    const segLowerEarly = segment.toLowerCase();
    const hasNext = index + 1 < filteredSegments.length;
    if (
      hasNext &&
      (segLowerEarly === "view" || segLowerEarly === "upload")
    ) {
      return null;
    }

    // Check if this segment looks like an ID (contains hyphens and numbers)
    const looksLikeId = /^[A-Z]+-[A-Z]+-\d+-\d+$/.test(segment) || // Format like LOB-NOR-001-1001
                       /^[0-9a-f-]+$/i.test(segment); // Also keep UUID support

    if (looksLikeId) {
      const nameParam =
        searchParams.get("name") ||
        searchParams.get("pcecRefNo") ||
        searchParams.get("batchNo");
      if (nameParam) {
        try {
          const decoded = decodeURIComponent(nameParam);
          // Preserve reference numbers (e.g. PCEC/2024/001) as-is
          if (
            decoded.includes("/") ||
            /^[A-Z0-9\-]+\/[A-Z0-9\-]+/i.test(decoded)
          ) {
            return decoded;
          }
          return slugToDisplayName(decoded);
        } catch {
          return slugToDisplayName(nameParam);
        }
      }
      // No name param available — skip this ID segment from breadcrumb
      return null;
    }

    // Known filter labels for visa reviewer (and similar) – show friendly names
    const filterLabels: Record<string, string> = {
      total: "Total",
      pending: "Pending Review",
      approved: "Approved",
      reverted: "Reverted",
    };
    const lower = segment.toLowerCase();
    if (filterLabels[lower]) {
      return filterLabels[lower];
    }

    // Dashboard path segments – clearer than auto-capitalized slugs
    const pathSegmentLabels: Record<string, string> = {
      hrbp: "HRBP",
      "hrbp-head": "HRBP Head",
      "client-service": "Client Service",
      "hr-ops": "Hr Ops",
      executive: "Executive",
      "super-admin": "Super Admin",
      "pcec-approval": "WO Confirmation for LE/EV Process",
    };
    if (pathSegmentLabels[segment]) {
      return pathSegmentLabels[segment];
    }

    // Legacy: slug~id format – extract slug
    const cleanSegment = extractSlug(segment);
    // If it was slug~id, we have slug; otherwise segment might be a normal path part
    const display =
      segment.includes("~") || segment.includes("--")
        ? slugToDisplayName(cleanSegment)
        : cleanSegment
            .replace(/-/g, " ")
            .replace(/\b\w/g, (c) => c.toUpperCase());

    return display;
  });

  // Build visible breadcrumb entries, skipping null (hidden ID) segments
  const visibleEntries = segments
    .map((segment, index) => ({ segment, index }))
    .filter(({ segment }) => segment !== null);

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {visibleEntries.map(({ segment, index }, visibleIndex) => {
          let href = "/" + filteredSegments.slice(0, index + 1).join("/");
          const isLast = visibleIndex === visibleEntries.length - 1;
          const segLower = String(segment).toLowerCase();
          const hasNext = index + 1 < filteredSegments.length;
          // "view" and "upload" with a following segment (e.g. batchId) have no page at /.../view or /.../upload
          if (
            !isLast &&
            hasNext &&
            (segLower === "view" || segLower === "upload")
          ) {
            href = "/" + filteredSegments.slice(0, index).join("/");
          }

          const divisionHeadHref = resolveDivisionHeadCandidatesHref(
            filteredSegments,
            index,
            searchParams,
          );
          if (divisionHeadHref) {
            href = divisionHeadHref;
          }

          // Special case for role root paths that don't have a dedicated page and should redirect to dashboard
          if (href === "/hr-ops") href = "/hr-ops/dashboard";
          if (href === "/hrbp") href = "/hrbp/dashboard";
          // /executive has its own page, no redirect needed

          const rawId = filteredSegments[index].includes("~")
            ? extractId(filteredSegments[index])
            : filteredSegments[index];
          const isUuidSegment = isUuid(rawId);
          const isSupervisor = pathname.includes("/employee/supervisor");
          const disableClick = isUuidSegment && isSupervisor;

          return (
            <div key={`${href}-${index}`} className="flex items-center">
              {visibleIndex !== 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem>
                {isLast || disableClick ? (
                  <BreadcrumbPage>{segment}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink href={href}>{segment}</BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </div>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
