import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { Role } from "@/constants/roles";
import { getDefaultDashboard } from "@/config/sidebar-config";

// Dashboard-specific path access - STRICT ISOLATION
const DASHBOARD_PATH_ACCESS: Record<string, Role[]> = {
  // Each role can ONLY access their own dashboard
  "/super-admin": [Role.SUPER_ADMIN],
  "/finance": [Role.FINANCE_TEAM, Role.FINANCE_HEAD, Role.FINANCE_CONTROLLER, Role.SUPER_ADMIN],
  "/hr-ops": [Role.HR_OPS, Role.DIVISION_HEAD],
  "/hr-manager/hr-revenue": [Role.HR_MANAGER],
  "/hr-manager": [Role.HR_MANAGER, Role.DIVISION_HEAD],
  // Allow executives to open the HRBP report screens (no subdivision restriction).
  // Keep other HRBP screens isolated.
  "/hrbp-head/reports": [
    Role.HRBP_HEAD,
    Role.SENIOR_MANAGER_HR,
    Role.GM,
    Role.CEO,
    Role.COO,
    Role.SUPER_ADMIN,
  ],
  "/hrbp-head": [Role.HRBP_HEAD], // Only HRBP_HEAD can access /hrbp-head/*
  "/hrbp/reports": [
    Role.HRBP,
    Role.HRBP_HEAD,
    Role.SENIOR_MANAGER_HR,
    Role.GM,
    Role.CEO,
    Role.COO,
    Role.SUPER_ADMIN,
  ],
  "/hrbp": [Role.HRBP, Role.HRBP_HEAD],
  "/client-service/hr-revenue": [Role.CLIENT_SERVICE_HEAD],
  "/client-service": [Role.CLIENT_SERVICE_HEAD, Role.CLIENT_SERVICE_TEAM], // Read-only Client Service dashboard
  "/hr-data-analyst": [Role.HR_DATA_ANALYST], // Reporting dashboard, billing periods and billing data edits (held for approval)
  "/division-head": [Role.DIVISION_HEAD, Role.HRBP, Role.HRBP_HEAD], // Division head dashboard (pending review, onboarding, etc.)
  "/division": [Role.DIVISION_ER, Role.DIVISION_HEAD],
  "/visa": [
    Role.VISA_TEAM,
    Role.VISA_REVIEWER,
    Role.VISA_APPROVER,
    Role.VISA_TEAM_HEAD,
    Role.POEA_VISA_PROCESSOR,
    Role.SUPER_ADMIN,
  ],
  "/onboarding/offer-auto-withdrawal": [Role.ONBOARDING_HEAD],
  "/onboarding/billing-periods": [Role.ONBOARDING_HEAD],
  "/onboarding": [Role.ONBOARDING_REVIEWER, Role.ONBOARDING_APPROVER, Role.ONBOARDING_HEAD],
  "/executive": [
    Role.GM,
    Role.CEO,
    Role.SENIOR_MANAGER_HR,
    Role.SUPER_ADMIN,
    Role.COO,
    Role.GENERAL_HR_MANAGER,
  ],
  "/employee": [Role.EMPLOYEE],
  "/candidate": [Role.CANDIDATE, Role.SUPER_ADMIN],
  "/payroll": [
    Role.PAYROLL_HEAD,
    Role.PAYROLL_ADMINISTRATOR,
    Role.PAYROLL_COMPLIANCE_OFFICER,
    Role.PAYROLL_TEAM,
    Role.PAYROLL_ANALYST,
    Role.DIVISION_PAYROLL_APPROVER,
    Role.SUPER_ADMIN,
  ],
  "/user-guideline": Object.values(Role),
};

/** Path prefixes that are dashboard routes (auth may be in localStorage before cookies sync). */
const DASHBOARD_PATH_PREFIXES = Object.keys(DASHBOARD_PATH_ACCESS);

function isDashboardPath(pathname: string): boolean {
  return DASHBOARD_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + "/"),
  );
}

/**
 * Route-guard signal only — real authentication is enforced server-side via the
 * backend's own httpOnly cookie, sent automatically on every API call. `role` and
 * `token_exp` are plain, non-sensitive cookies set at login purely so this
 * middleware (which runs on the frontend's own domain and can't see the
 * backend-domain httpOnly cookie) can redirect without a round trip.
 */
function isSessionExpired(tokenExpCookie: string | undefined): boolean {
  if (!tokenExpCookie) return false;
  const expiresAtMs = Number(tokenExpCookie);
  if (!Number.isFinite(expiresAtMs)) return true;
  return expiresAtMs <= Date.now();
}

function redirectToLoginAndClearAuth(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/login", request.url));
  response.cookies.delete("role");
  response.cookies.delete("token_exp");
  return response;
}

// Main middleware function - EXPORT THIS
export function middleware(request: NextRequest) {
  const userRole = request.cookies.get("role")?.value;
  const tokenExpCookie = request.cookies.get("token_exp")?.value;
  const hasSession = !!userRole;
  const { pathname } = request.nextUrl;

  // Public paths
  const publicPaths = [
    "/",
    "/login",
    "/forgot-password",
    "/reset-password",
    "/unauthorized",
    "/404",
    "/_next",
    // "/favicon.ico",
    "/profile",
    "/notifications",
    "/induction/acknowledge",
  ];

  // Check if path is public
  const isPublicPath = publicPaths.some(
    (path) => pathname === path || pathname.startsWith(path + "/"),
  );

  // If a session exists but is expired, force login and clear auth cookies.
  if (hasSession && isSessionExpired(tokenExpCookie)) {
    if (isPublicPath && pathname !== "/") {
      return NextResponse.next();
    }
    return redirectToLoginAndClearAuth(request);
  }

  if (isPublicPath) {
    // Handle root path redirect
    if (pathname === "/" && hasSession && userRole) {
      const dashboardUrl = getDefaultDashboard(userRole as Role);
      return NextResponse.redirect(new URL(dashboardUrl, request.url));
    }
    return NextResponse.next();
  }

  // Check authentication: if no cookie, allow dashboard paths through so client can
  // redirect to login on its own (avoids a flash on refresh before the cookie is readable).
  if (!hasSession || !userRole) {
    if (isDashboardPath(pathname)) {
      return NextResponse.next();
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const role = userRole as Role;

  // ✅ Optional: redirect some roles from /visa/applications to their primary list
  if (pathname === "/visa/applications" || pathname === "/visa/applications/") {
    if (role === Role.VISA_REVIEWER) {
      return NextResponse.redirect(
        new URL("/visa/reviewer/total", request.url),
      );
    }
    if (role === Role.VISA_APPROVER) {
      return NextResponse.redirect(
        new URL("/visa/approver/total", request.url),
      );
    }
    if (role === Role.VISA_TEAM_HEAD) {
      return NextResponse.redirect(
        new URL("/visa/team-head/total", request.url),
      );
    }
    if (role === Role.POEA_VISA_PROCESSOR) {
      return NextResponse.redirect(new URL("/visa/poea", request.url));
    }
    // VISA_TEAM can stay on /visa/applications
  }

  // ✅ STRICT: Visa sub-path isolation - each role only accesses their own area
  if (pathname.startsWith("/visa/")) {
    if (role === Role.POEA_VISA_PROCESSOR) {
      if (
        pathname.startsWith("/visa/reviewer") ||
        pathname.startsWith("/visa/approver") ||
        pathname.startsWith("/visa/team")
      ) {
        return NextResponse.redirect(new URL("/visa/poea", request.url));
      }
    }
    if (role === Role.VISA_REVIEWER) {
      if (
        pathname.startsWith("/visa/poea") ||
        pathname.startsWith("/visa/approver") ||
        pathname.startsWith("/visa/team")
      ) {
        return NextResponse.redirect(
          new URL("/visa/reviewer/total", request.url),
        );
      }
    }
    if (role === Role.VISA_APPROVER) {
      if (
        pathname.startsWith("/visa/poea") ||
        pathname.startsWith("/visa/reviewer") ||
        pathname.startsWith("/visa/team")
      ) {
        return NextResponse.redirect(
          new URL("/visa/approver/total", request.url),
        );
      }
    }
    // VISA_TEAM: rewrite /visa/team/poea/... → /visa/poea/... (no separate route needed)
    if (role === Role.VISA_TEAM && pathname.startsWith("/visa/team/poea")) {
      const rewritten = pathname.replace("/visa/team/poea", "/visa/poea");
      return NextResponse.rewrite(new URL(rewritten, request.url));
    }
    // VISA_TEAM: own area is /visa/team — block access to team-head and approver
    if (role === Role.VISA_TEAM) {
      if (
        pathname.startsWith("/visa/approver") ||
        pathname.startsWith("/visa/team-head")
      ) {
        return NextResponse.redirect(new URL("/visa/team", request.url));
      }
    }
    // VISA_TEAM_HEAD: rewrite /visa/team-head/poea/... → /visa/poea/... (no separate route needed)
    if (role === Role.VISA_TEAM_HEAD && pathname.startsWith("/visa/team-head/poea")) {
      const rewritten = pathname.replace("/visa/team-head/poea", "/visa/poea");
      return NextResponse.rewrite(new URL(rewritten, request.url));
    }
    // VISA_TEAM_HEAD: own area is /visa/team-head — block access to /visa/team and others
    if (role === Role.VISA_TEAM_HEAD) {
      if (
        pathname.startsWith("/visa/team/") ||
        pathname === "/visa/team" ||
        pathname.startsWith("/visa/approver") ||
        pathname.startsWith("/visa/reviewer") ||
        pathname.startsWith("/visa/poea")
      ) {
        return NextResponse.redirect(new URL("/visa/team-head", request.url));
      }
    }
  }

  // Visa role redirects: /visa -> role-specific dashboard (for roles that need a sub-path)
  if (pathname === "/visa" || pathname === "/visa/") {
    if (role === Role.VISA_APPROVER) {
      return NextResponse.redirect(new URL("/visa/approver", request.url));
    }
    // POEA stays on /visa - the visa page shows role-based content (PoeaDashboardPage)
  }

  // ✅ PCEC Batches - CEO only
  if (
    pathname.startsWith("/executive/pcec-batches") ||
    pathname === "/executive/pcec-batches"
  ) {
    if (role !== Role.CEO) {
      return NextResponse.redirect(new URL("/executive", request.url));
    }
  }

  // VISA_TEAM: rewrite /visa/team/petty-cash/... → /finance/petty-cash/...
  if (role === Role.VISA_TEAM && pathname.startsWith("/visa/team/petty-cash")) {
    const rewritten = pathname.replace("/visa/team/petty-cash", "/finance/petty-cash");
    return NextResponse.rewrite(new URL(rewritten, request.url));
  }
  // VISA_TEAM_HEAD: rewrite /visa/team-head/petty-cash/... → /finance/petty-cash/...
  if (role === Role.VISA_TEAM_HEAD && pathname.startsWith("/visa/team-head/petty-cash")) {
    const rewritten = pathname.replace("/visa/team-head/petty-cash", "/finance/petty-cash");
    return NextResponse.rewrite(new URL(rewritten, request.url));
  }

  // ✅ Petty Cash - Visa, HR, Finance roles (multi-step approval flow)
  if (pathname.startsWith("/finance/petty-cash")) {
    const pettyCashAllowedRoles = [
      Role.VISA_TEAM,
      Role.VISA_TEAM_HEAD,
      Role.SENIOR_MANAGER_HR,
      Role.GENERAL_HR_MANAGER,
      Role.FINANCE_TEAM,
      Role.FINANCE_HEAD,
      Role.SUPER_ADMIN,
    ];
    if (pettyCashAllowedRoles.includes(role)) {
      return NextResponse.next();
    }
  }

  // ONBOARDING_HEAD: open HR Revenue, Billing Periods, Cancel/Withdraw Approvals, Reopen Approvals, Induction, Offer Auto-Withdrawal and User Guideline
  if (
    role === Role.ONBOARDING_HEAD &&
    pathname.startsWith("/onboarding") &&
    !pathname.startsWith("/onboarding/hr-revenue") &&
    !pathname.startsWith("/onboarding/billing-periods") &&
    !pathname.startsWith("/onboarding/cancel-withdraw-approvals") &&
    !pathname.startsWith("/onboarding/reopen-approvals") &&
    !pathname.startsWith("/onboarding/induction") &&
    !pathname.startsWith("/onboarding/offer-auto-withdrawal")
  ) {
    return NextResponse.redirect(new URL("/user-guideline", request.url));
  }

  // ONBOARDING_APPROVER is excluded from the Induction flow
  if (
    role === Role.ONBOARDING_APPROVER &&
    pathname.startsWith("/onboarding/induction")
  ) {
    return NextResponse.redirect(new URL("/onboarding/approver", request.url));
  }

  // ✅ Block /onboarding root access
  if (pathname === "/onboarding" || pathname === "/onboarding/") {
    if (role === Role.ONBOARDING_REVIEWER) {
      return NextResponse.redirect(
        new URL("/onboarding/reviewer", request.url),
      );
    }

    if (role === Role.ONBOARDING_APPROVER) {
      return NextResponse.redirect(
        new URL("/onboarding/approver", request.url),
      );
    }

    return NextResponse.redirect(new URL("/unauthorized", request.url));
  }

  // HR reports: use role-specific URLs so breadcrumbs match dashboard (not /hrbp/reports for non-HRBP)
  if (pathname.startsWith("/hrbp/reports")) {
    const reportsSuffix = pathname.slice("/hrbp/reports".length);
    const withSearch = `${reportsSuffix}${request.nextUrl.search}`;

    if (role === Role.SUPER_ADMIN) {
      return NextResponse.redirect(
        new URL(`/super-admin/reports${withSearch}`, request.url),
      );
    }
    if (
      role === Role.GM ||
      role === Role.CEO ||
      role === Role.SENIOR_MANAGER_HR ||
      role === Role.COO ||
      role === Role.GENERAL_HR_MANAGER
    ) {
      return NextResponse.redirect(
        new URL(`/executive/reports${withSearch}`, request.url),
      );
    }
    if (role === Role.HRBP_HEAD) {
      return NextResponse.redirect(
        new URL(`/hrbp-head/reports${withSearch}`, request.url),
      );
    }
  }

  // Check dashboard access - STRICT: No one can access other dashboards
  for (const [dashboardPath, allowedRoles] of Object.entries(
    DASHBOARD_PATH_ACCESS,
  )) {
    if (pathname.startsWith(dashboardPath)) {
      if (allowedRoles.includes(role)) {
        return NextResponse.next();
      } else {
        // STRICT: Redirect to login if trying to access wrong dashboard
        // This prevents any role from accessing other dashboards
        return NextResponse.redirect(new URL("/login", request.url));
      }
    }
  }

  // If no matching dashboard path, check for shared paths (if any)
  // Remove this if you don't want any shared paths
  if (pathname.startsWith("/shared")) {
    // If you have shared paths
    return NextResponse.next();
  }

  // STRICT: For any unknown path, redirect to login
  return NextResponse.redirect(new URL("/login", request.url));
}

// You can also export as default if needed
// export default middleware;

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp3|wav|ogg|m4a|mjs|js|pdf)$).*)",
  ],
};
