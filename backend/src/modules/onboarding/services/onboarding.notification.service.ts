import { Role } from "../../../config/roles";
import { prisma } from "../../../lib/prisma";
import { getIO } from "../../../socket/socket";
import { Logger } from "../../../utils/logger";
import { REHIRE_REJECTION_MESSAGE } from "../../../constants/rehireCompliance.constants";

const logger = Logger.getInstance();

export interface AppNotifyPayload {
  /** Title shown in the notification bell */
  title: string;
  /** Body message */
  message: string;
  /** candidateId so frontend can deep-link */
  candidateId: string;
  /** Short event tag stored in metadata */
  event: string;
  redirectUrl?: string; // Optional URL for frontend to redirect when notification is clicked
  candidateName?: string;
  approverName?: string;
  divisionCode?: string; // Pre-resolved division code to avoid DB lookups inside transactions
  subdivisionCode?: string; // Pre-resolved subdivision code (lobCode) for granular filtering
  isPermanent?: boolean; // Whether the notification should be protected from auto-deletion
}

export const PENDING_REDIRECT_BY_ROLE: Record<string, (candidateId: string, candidateName: string) => string> = {
  [Role.ONBOARDING_REVIEWER]: (id, name) => `/onboarding/reviewer/pending/${id}?name=${encodeURIComponent(name.toLowerCase())}`,
  [Role.ONBOARDING_APPROVER]: (id, name) => `/onboarding/approver/pending/${id}?name=${encodeURIComponent(name.toLowerCase())}`,
  [Role.POEA_VISA_PROCESSOR]: (id) => `/visa/poea/pending/${id}`,
  [Role.VISA_REVIEWER]: (id) => `/visa/reviewer/pending/${id}`,
  [Role.VISA_APPROVER]: (id) => `/visa/approver/pending/${id}`,
  [Role.VISA_TEAM_HEAD]: (id) => `/visa/team-head/pending/${id}`,
  [Role.VISA_TEAM]: (id) => `/visa/applications/${id}`,
  [Role.SENIOR_MANAGER_HR]: (_id) => `/executive/sm-hr-approvals`,
  [Role.GM]: (_id) => `/executive/gm-approvals`,
  [Role.DIVISION_HEAD]: (id) => `/division-head/candidates/${id}`,
  [Role.HRBP]: (id) => `/hrbp/candidates/${id}`,
  [Role.HRBP_HEAD]: (id) => `/hrbp-head/candidates/${id}`,
  [Role.DIVISION_ER]: (id) => `/division-er/candidates/${id}`,
};

/**
 * Resolves all User IDs that hold a given role name (e.g. "DIVISION_HEAD").
 * If divisionCode is provided, it filters by division for specific roles (DIVISION_HEAD, DIVISION_ER).
 */
export async function getUserIdsByRole(
  roleName: string,
  divisionCode?: string,
  subdivisionCode?: string,
): Promise<string[]> {
  const role = await prisma.roles.findUnique({ where: { name: roleName } });
  if (!role) return [];

  // Roles that are division-specific
  const rolesWithDivisionScope = [
    Role.DIVISION_HEAD,
    Role.DIVISION_ER,
    Role.HRBP,
    Role.HRBP_HEAD,
    Role.DIVISION_PAYROLL_APPROVER,
  ];
  const isDivisionSpecific = rolesWithDivisionScope.includes(roleName as Role);

  const roleFilter = {
    OR: [
      {
        userRoles: {
          some: {
            roleId: role.id,
          },
        },
      },
      {
        role: roleName,
      },
    ],
  };

  // If not division-specific, just return by role
  if (!isDivisionSpecific) {
    const users = await prisma.user.findMany({
      where: roleFilter,
      select: { id: true, email: true },
    });
    return users.map((u) => u.id);
  }

  // If it's a division-specific role, we MUST have at least divisionCode or subdivisionCode to filter.
  if (!divisionCode && !subdivisionCode) {
    logger.warn(
      `[AppNotification] Role ${roleName} is division-specific but no divisionCode or subdivisionCode provided. notifying nobody.`,
    );
    return [];
  }

  async function findUsersBySubdivisionThenDivision(
    subRelation:
      | "hrbpSubDivisions"
      | "hrbpHeadSubDivisions"
      | "divisionErSubDivisions"
      | "divisionHeadSubDivisions",
    includeOwnedDivisions = false,
  ): Promise<string[]> {
    // Check subdivision assignment first so notifications stay scoped to the specific subdivision.
    if (subdivisionCode) {
      const subUsers = await prisma.user.findMany({
        where: {
          AND: [
            roleFilter,
            {
              [subRelation]: {
                some: { lobCode: subdivisionCode },
              },
            },
          ],
        },
        select: { id: true, email: true },
      });

      if (subUsers.length > 0) {
        const ids = [...new Set(subUsers.map((u) => u.id))];
        logger.info(
          `[AppNotification] Found ${ids.length} specific subdivision user(s) for ${roleName} (sub: ${subdivisionCode}): ${subUsers.map((u) => u.email).join(", ")}`,
        );
        return ids;
      }
    }

    if (divisionCode) {
      const divUsers = await prisma.user.findMany({
        where: {
          AND: [
            roleFilter,
            {
              OR: [
                {
                  [subRelation]: {
                    some: {
                      division: { productCode: divisionCode },
                    },
                  },
                },
                {
                  userDivisionScopes: {
                    some: {
                      division: { productCode: divisionCode },
                    },
                  },
                },
                ...(includeOwnedDivisions
                  ? [
                      {
                        ownedDivisions: {
                          some: { productCode: divisionCode },
                        },
                      },
                    ]
                  : []),
              ],
            },
          ],
        },
        select: { id: true, email: true },
      });

      const ids = [...new Set(divUsers.map((u) => u.id))];
      logger.info(
        `[AppNotification] Found ${ids.length} division-level user(s) for ${roleName} in division ${divisionCode}: ${divUsers.map((u) => u.email).join(", ")}`,
      );
      return ids;
    }

    return [];
  }

  // 1. HRBP & HRBP_HEAD:
  if (roleName === Role.HRBP || roleName === Role.HRBP_HEAD) {
    const subRelation = roleName === Role.HRBP ? "hrbpSubDivisions" : "hrbpHeadSubDivisions";
    return findUsersBySubdivisionThenDivision(subRelation);
  }

  // 2. DIVISION_ER:
  if (roleName === Role.DIVISION_ER) {
    return findUsersBySubdivisionThenDivision("divisionErSubDivisions");
  }

  // 3. DIVISION_HEAD:
  if (roleName === Role.DIVISION_HEAD) {
    return findUsersBySubdivisionThenDivision("divisionHeadSubDivisions", true);
  }

  // 4. Other division-scoped roles (e.g. DIVISION_PAYROLL_APPROVER):
  const otherUsers = await prisma.user.findMany({
    where: {
      AND: [
        roleFilter,
        {
          OR: [
            ...(divisionCode
              ? [
                  {
                    userDivisionScopes: {
                      some: {
                        division: { productCode: divisionCode },
                      },
                    },
                  },
                  {
                    ownedDivisions: {
                      some: { productCode: divisionCode },
                    },
                  },
                ]
              : []),
          ],
        },
      ],
    },
    select: { id: true, email: true },
  });

  const ids = otherUsers.map((u) => u.id);
  logger.info(
    `[AppNotification] Found ${ids.length} user(s) for role ${roleName} in division ${divisionCode || "ANY"}: ${otherUsers.map((u) => u.email).join(", ")}`,
  );
  return ids;
}

/**
 * Saves notification rows to DB (one per user) then emits via socket.
 * Uses the existing Notification model.
 */
async function persistAndEmit(
  userIds: string[],
  payload: AppNotifyPayload,
): Promise<void> {
  if (!userIds.length) return;

  try {
    const io = getIO();
    const unique = [...new Set(userIds)];

    // Send notifications in parallel without a giant transaction to avoid locking/timeouts
    await Promise.all(
      unique.map(async (userId) => {
        try {
          const notification = await prisma.notification.create({
            data: {
              userId,
              title: payload.title,
              message: payload.message,
              type: "action",
              priority: "high",
              isRead: false,
              isPermanent: payload.isPermanent ?? false,
              isActionRequired: true,
              candidateName: payload.candidateName,
              metadata: {
                candidateId: payload.candidateId,
                event: payload.event,
                redirectUrl: payload.redirectUrl ?? null,
                approverName: payload.approverName ?? null,
              },
            },
          });

          // Single user emission
          io.to(userId).emit("new-notification", notification);
        } catch (err) {
          logger.error(`Failed to create notification for user ${userId}:`, err);
        }
      })
    );

    logger.info(
      `[AppNotification] Emitted "${payload.event}" to ${unique.length} user(s)`,
    );
  } catch (error) {
    logger.error("Notification persistAndEmit process failed:", error);
  }
}

/* -------------------------------------------------------------------------- */
/*                       PUBLIC SERVICE METHODS                               */
/* -------------------------------------------------------------------------- */

export class AppNotificationService {
  /**
   * Called when Division ER submits a new candidate.
   * Notifies only the exact sub-division's DIVISION_HEAD when subdivisionCode is available
   * (falling back to divisionCode only if there is no subdivisionCode).
   */
  async notifyDivisionHead(
    candidateName: string,
    candidateId: string,
    divisionCode?: string,
    subdivisionCode?: string,
  ): Promise<void> {
    let dc = divisionCode?.trim() || undefined;
    let sc = subdivisionCode?.trim() || undefined;
    if (!dc || !sc) {
      // Prioritize Employee table for HRIS flows
      const employee = await prisma.employee.findUnique({
        where: { id: candidateId, isDeleted: false },
        select: { divisionCode: true, subdivisionCode: true },
      });
      if (!dc) dc = employee?.divisionCode ?? undefined;
      if (!sc) sc = employee?.subdivisionCode ?? undefined;

      if (!dc || !sc) {
        const candidate = await prisma.candidate.findUnique({
          where: { id: candidateId, isDeleted: false },
          select: { divisionCode: true, subdivisionCode: true },
        });
        if (!dc) dc = candidate?.divisionCode ?? undefined;
        if (!sc) sc = candidate?.subdivisionCode ?? undefined;
      }
    }

    // Without a divisionCode, only the exact sub-division's head matches.
    const userIds = await getUserIdsByRole(
      Role.DIVISION_HEAD,
      sc && sc !== dc ? undefined : dc,
      sc,
    );

    await persistAndEmit(userIds, {
      title: "New Candidate Submitted",
      message: `${candidateName} is pending your approval.`,
      candidateId,
      candidateName,
      divisionCode: dc,
      subdivisionCode: sc,
      event: "CANDIDATE_SUBMITTED",
      redirectUrl: `/division-head/candidates/${candidateId}`,
    });
  }

  /**
   * Called when Division Head approves.
   * Notifies all ONBOARDING_REVIEWER users.
   */
  async notifyOnboardingReviewer(
    candidateName: string,
    candidateId: string,
    approverName: string,
    divisionCode?: string,
  ): Promise<void> {
    const userIds = await getUserIdsByRole(Role.ONBOARDING_REVIEWER, divisionCode);
    await persistAndEmit(userIds, {
      title: "Candidate Ready for Review",
      message: `${candidateName} has been approved by ${approverName} and is pending your review.`,
      candidateId,
      candidateName,
      approverName,
      divisionCode,
      event: "PENDING_ONBOARDING_REVIEW",
      redirectUrl: `/onboarding/reviewer/total/${candidateId}`,
    });
  }

  /**
   * Routes correction requests to Division Head when they onboarded the candidate,
   * otherwise to Division ER.
   */
  async notifyCorrectionRequested(
    createdByUserId: string,
    candidate: {
      id: string;
      fullName?: string | null;
      nameWithInitials?: string | null;
      divisionCode?: string | null;
      subdivisionCode?: string | null;
    },
    rejectedBy: { name: string },
  ): Promise<void> {
    const creator = await prisma.user.findUnique({
      where: { id: createdByUserId },
      select: { role: true },
    });
    const displayName =
      candidate.fullName ?? candidate.nameWithInitials ?? "Candidate";
    const subdivisionCode = candidate.subdivisionCode ?? undefined;
    const divisionCode = candidate.divisionCode ?? undefined;

    if (creator?.role === Role.DIVISION_HEAD) {
      const userIds = await getUserIdsByRole(
        Role.DIVISION_HEAD,
        divisionCode ?? undefined,
        subdivisionCode,
      );
      await persistAndEmit(userIds, {
        title: "Correction Request Received",
        message: `${displayName} requires corrections as requested by ${rejectedBy.name}. Please review the comments and update the onboarding details.`,
        candidateId: candidate.id,
        candidateName: displayName,
        approverName: rejectedBy.name,
        divisionCode: divisionCode ?? undefined,
        subdivisionCode,
        event: "CORRECTION_REQUESTED",
        redirectUrl: `/division-head/candidates/${candidate.id}`,
      });
      return;
    }

    const userIds = await getUserIdsByRole(
      Role.DIVISION_ER,
      divisionCode ?? undefined,
      subdivisionCode,
    );
    await persistAndEmit(userIds, {
      title: "Correction Request Received",
      message: `${displayName} requires corrections as requested by ${rejectedBy.name}. Please review the comments and update the onboarding details.`,
      candidateId: candidate.id,
      candidateName: displayName,
      approverName: rejectedBy.name,
      divisionCode: divisionCode ?? undefined,
      subdivisionCode,
      event: "CORRECTION_REQUESTED",
      redirectUrl: `/division-er/candidates/${candidate.id}`,
    });
  }

  /**
   * Called when Onboarding Reviewer approves.
   * Notifies all ONBOARDING_APPROVER users.
   */
  async notifyOnboardingApprover(
    candidateName: string,
    candidateId: string,
    approverName: string,
    divisionCode?: string,
  ): Promise<void> {
    const userIds = await getUserIdsByRole(Role.ONBOARDING_APPROVER, divisionCode);
    await persistAndEmit(userIds, {
      title: "Candidate Ready for Approval",
      message: `${candidateName} has passed review by ${approverName} and is pending your final approval.`,
      candidateId,
      candidateName,
      approverName,
      divisionCode,
      event: "PENDING_ONBOARDING_APPROVAL",
      redirectUrl: `/onboarding/approver/total/${candidateId}`,
    });
  }

  /**
   * Called when Onboarding Approver approves.
   * Notifies all SENIOR_MANAGER_HR users.
   */
  async notifySeniorManagerHr(
    candidateName: string,
    candidateId: string,
    approverName: string,
    divisionCode?: string,
  ): Promise<void> {
    const userIds = await getUserIdsByRole(Role.SENIOR_MANAGER_HR, divisionCode);
    await persistAndEmit(userIds, {
      title: "Candidate Pending HR Approval",
      message: `${candidateName} is pending Senior Manager HR sign-off after approval by ${approverName}.`,
      candidateId,
      candidateName,
      approverName,
      divisionCode,
      event: "PENDING_HR_APPROVAL",
      redirectUrl: `/executive/sm-hr-approvals`,
    });
  }

  /**
   * Called after final confirmation — notifies the candidate's own User account.
   */
  async notifyCandidate(
    candidateName: string,
    candidateId: string,
    candidateUserId: string,
  ): Promise<void> {
    await persistAndEmit([candidateUserId], {
      title: "Onboarding Confirmed! 🎉",
      message: `Congratulations ${candidateName}! Your onboarding has been successfully completed.`,
      candidateId,
      candidateName,
      event: "ONBOARDING_CONFIRMED",
      redirectUrl: `/candidate/dashboard`,
    });
  }

  async notifyDivisionEr(
    candidateName: string,
    candidateId: string,
    divisionCode?: string,
    subdivisionCode?: string,
  ): Promise<void> {
    let dc = divisionCode;
    let sc = subdivisionCode;
    if (!dc || !sc) {
      // Prioritize Employee table for HRIS flows
      const employee = await prisma.employee.findUnique({
        where: { id: candidateId, isDeleted: false },
        select: { divisionCode: true, subdivisionCode: true },
      });
      if (!dc) dc = employee?.divisionCode ?? undefined;
      if (!sc) sc = employee?.subdivisionCode ?? undefined;

      if (!dc || !sc) {
        const candidate = await prisma.candidate.findUnique({
          where: { id: candidateId, isDeleted: false },
          select: { divisionCode: true, subdivisionCode: true },
        });
        if (!dc) dc = candidate?.divisionCode ?? undefined;
        if (!sc) sc = candidate?.subdivisionCode ?? undefined;
      }
    }

    const userIds = await getUserIdsByRole(Role.DIVISION_ER, dc, sc);

    await persistAndEmit(userIds, {
      title: "Candidate Accepted Offer Letter",
      message: `${candidateName} has accepted the offer letter. Please mark the candidate as joined.`,
      candidateId,
      candidateName,
      divisionCode: dc,
      subdivisionCode: sc,
      event: "CANDIDATE_ACCEPTED",
      redirectUrl: `/division-er/candidates/${candidateId}`,
    });
  }

  async notifyGm(
    candidateName: string,
    candidateId: string,
    approverName: string,
    divisionCode?: string,
  ): Promise<void> {
    const userIds = await getUserIdsByRole(Role.GM, divisionCode);

    await persistAndEmit(userIds, {
      title: "Candidate Pending Final Approval",
      message: `${candidateName} is pending your final approval after being approved by ${approverName}.`,
      candidateId,
      candidateName,
      approverName,
      divisionCode,
      event: "PENDING_GM_APPROVAL",
      redirectUrl: `/executive/gm-approvals`,
    });
  }

  // Visa/Expat Notifications
  async notifyVisaApprover(
    candidateName: string,
    candidateId: string,
    approverName: string,
    divisionCode?: string,
  ): Promise<void> {
    const userIds = await getUserIdsByRole(Role.VISA_APPROVER, divisionCode);

    await persistAndEmit(userIds, {
      title: "Visa Review Completed",
      message: `${candidateName} has been reviewed by ${approverName} and is pending your approval.`,
      candidateId,
      candidateName,
      approverName,
      divisionCode,
      event: "PENDING_VISA_APPROVAL",
      redirectUrl: `/visa/applications/${candidateId}`,
    });
  }

  // Visa/Expat Notifications

  async notifyVisaTeamHead(
    candidateName: string,
    candidateId: string,
    approverName: string,
    divisionCode?: string,
  ): Promise<void> {
    const userIds = await getUserIdsByRole(Role.VISA_TEAM_HEAD, divisionCode);

    await persistAndEmit(userIds, {
      title: "Visa Approval Completed",
      message: `${candidateName} has been approved by ${approverName} and is pending your final review.`,
      candidateId,
      candidateName,
      approverName,
      divisionCode,
      event: "PENDING_VISA_TEAM_HEAD_APPROVAL",
      redirectUrl: `/visa/team-head/total/${candidateId}`,
    });
  }
  /**
   * Generic helper: notify users of a specific role name.
   * Use this for any future workflow step without writing a new method.
   */
  async notifyRole(
    roleName: string,
    payload: AppNotifyPayload,
  ): Promise<void> {
    let dc = payload.divisionCode;
    let sc = payload.subdivisionCode;
    const rolesWithDivisionScope = [
      Role.DIVISION_HEAD,
      Role.DIVISION_ER,
      Role.HRBP,
      Role.HRBP_HEAD,
      Role.DIVISION_PAYROLL_APPROVER,
    ];
    if ((!dc || !sc) && rolesWithDivisionScope.includes(roleName as Role)) {
      // Prioritize Employee table for HRIS flows
      const employee = await prisma.employee.findUnique({
        where: { id: payload.candidateId, isDeleted: false },
        select: { divisionCode: true, subdivisionCode: true },
      });
      if (!dc) dc = employee?.divisionCode ?? undefined;
      if (!sc) sc = employee?.subdivisionCode ?? undefined;

      if (!dc || !sc) {
        const candidate = await prisma.candidate.findUnique({
          where: { id: payload.candidateId, isDeleted: false },
          select: { divisionCode: true, subdivisionCode: true },
        });
        if (!dc) dc = candidate?.divisionCode ?? undefined;
        if (!sc) sc = candidate?.subdivisionCode ?? undefined;
      }
    }
    const userIds = await getUserIdsByRole(roleName, dc, sc);
    await persistAndEmit(userIds, payload);
  }

  async notifyDivisionErRejoinRejected(
    candidateName: string,
    candidateId: string,
    newDivisionCode: string,
    newSubdivisionCode?: string,
  ): Promise<void> {
    const userIds = await getUserIdsByRole(Role.DIVISION_ER, newDivisionCode, newSubdivisionCode);

    await persistAndEmit(userIds, {
      title: "Rejoin Request Rejected",
      message: `The rejoin request for ${candidateName} has been rejected by the HRBP of the previous subdivision. The application remains in draft status.`,
      candidateId,
      candidateName,
      divisionCode: newDivisionCode,
      subdivisionCode: newSubdivisionCode,
      event: "REJOIN_HRBP_REJECTED",
      redirectUrl: `/division-er/candidates/${candidateId}`,
    });
  }

  async notifyHrbpOfPreviousSubdivision(
    candidateName: string,
    candidateId: string,
    previousSubdivisionCode: string,
  ): Promise<void> {
    if (!previousSubdivisionCode) return;

    const userIds = await getUserIdsByRole(Role.HRBP, undefined, previousSubdivisionCode);

    await persistAndEmit(userIds, {
      title: "Rejoin Approval Required",
      message: `${candidateName} is rejoining from your subdivision and requires your approval.`,
      candidateId,
      candidateName,
      event: "REJOIN_HRBP_APPROVAL_REQUIRED",
      redirectUrl: `/hrbp/rejoin-approvals`,
    });
  }

  /** Called when HRBP approves a rehire-restricted rejoin — forwards to the Previous Division Head. */
  async notifyPreviousDivisionHead(
    candidateName: string,
    candidateId: string,
    previousSubdivisionCode?: string,
  ): Promise<void> {
    if (!previousSubdivisionCode) return;

    const userIds = await getUserIdsByRole(Role.DIVISION_HEAD, undefined, previousSubdivisionCode);

    await persistAndEmit(userIds, {
      title: "Rehire Compliance Approval Required",
      message: `${candidateName} is rejoining from your division and requires your approval under the rehire compliance workflow.`,
      candidateId,
      candidateName,
      event: "REHIRE_PREV_DIVISION_HEAD_APPROVAL_REQUIRED",
      redirectUrl: `/division-head/rehire-reopen-approvals`,
    });
  }

  /** Rejection at the HRBP or Previous Division Head stage of the rehire compliance workflow — notifies Current Division Head + Division ER only. */
  async notifyRehireRestrictionRejection(
    candidateName: string,
    candidateId: string,
    currentDivisionCode: string,
    currentSubdivisionCode?: string,
  ): Promise<void> {
    const [divisionHeadIds, divisionErIds] = await Promise.all([
      getUserIdsByRole(Role.DIVISION_HEAD, currentDivisionCode, currentSubdivisionCode),
      getUserIdsByRole(Role.DIVISION_ER, currentDivisionCode, currentSubdivisionCode),
    ]);
    const userIds = [...new Set([...divisionHeadIds, ...divisionErIds])];

    await persistAndEmit(userIds, {
      title: "Rehire Request Rejected",
      message: REHIRE_REJECTION_MESSAGE,
      candidateId,
      candidateName,
      divisionCode: currentDivisionCode,
      subdivisionCode: currentSubdivisionCode,
      event: "REHIRE_RESTRICTION_REJECTED",
      redirectUrl: `/division-er/candidates/${candidateId}`,
    });
  }

  /** Thin wrapper over notifyRole for the reopen chain (GENERAL_HR_MANAGER -> GM -> HR_MANAGER), none of which are division-scoped. */
  async notifyReopenChainRole(
    roleName: Role,
    candidateName: string,
    candidateId: string,
  ): Promise<void> {
    const redirectUrl =
      roleName === Role.GM
        ? "/executive/gm-approvals"
        : roleName === Role.HR_MANAGER
        ? "/hr-manager/rehire-reopen-approvals"
        : "/executive/sm-hr-approvals";

    await this.notifyRole(roleName, {
      title: "Rehire Reopen Approval Required",
      message: `${candidateName}'s rehire request has been reopened and requires your approval.`,
      candidateId,
      candidateName,
      event: "REHIRE_REOPEN_APPROVAL_REQUIRED",
      redirectUrl,
    });
  }

  async notifyEmployee(
    employeeId: string,
    payload: Omit<AppNotifyPayload, "candidateId"> & { candidateId?: string },
  ) {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId, isDeleted: false },
      select: { email: true, fullName: true, id: true },
    });

    if (!employee || !employee.email) {
      logger.warn(
        `[AppNotification] Employee ${employeeId} or their email not found.`,
      );
      return;
    }

    const user = await prisma.user.findUnique({
      where: { email: employee.email },
      select: { id: true },
    });

    if (!user) {
      logger.warn(
        `[AppNotification] User with email ${employee.email} not found for employee ${employeeId}.`,
      );
      return;
    }

    await persistAndEmit([user.id], {
      ...payload,
      candidateId: payload.candidateId || employee.id,
      candidateName: employee.fullName,
    });
  }

  async notifyUserById(
    userId: string,
    payload: {
      title: string;
      message: string;
      candidateId?: string;
      event: string;
      redirectUrl?: string;
      candidateName?: string;
      approverName?: string;
      divisionCode?: string;
    },
  ) {
    await persistAndEmit([userId], {
      candidateId: "",
      ...payload,
    });
  }

  async notifyPipInitiated(
    pip: any,
    employeeName: string,
    supervisorName: string,
    divisionCode?: string,
  ): Promise<void> {
    // Notify Employee
    await this.notifyEmployee(pip.employeeId, {
      title: "PIP Initiated",
      message: `A Performance Improvement Plan has been initiated for you. Start Date: ${new Date(pip.startDate).toLocaleDateString()}, Duration: ${pip.durationDays} days.`,
      event: "PIP_INITIATED",
      redirectUrl: "/employee/performance",
      candidateId: pip.employeeId,
    });

    // Notify HRBP
    const employee = await prisma.employee.findUnique({
      where: { id: pip.employeeId, isDeleted: false },
      select: { divisionCode: true, subdivisionCode: true },
    });
    const dc = (divisionCode || employee?.divisionCode) ?? undefined;
    const sc = employee?.subdivisionCode ?? undefined;

    const hrbpUserIds = await getUserIdsByRole(Role.HRBP, dc, sc);
    await persistAndEmit(hrbpUserIds, {
      title: "PIP Initiated for Employee",
      message: `A PIP has been initiated for ${employeeName} by ${supervisorName}.`,
      candidateId: pip.employeeId,
      candidateName: employeeName,
      event: "PIP_INITIATED_HRBP",
      redirectUrl: `/hrbp/pips`,
      divisionCode: dc,
      subdivisionCode: sc,
    });
  }

  async notifyPipOutcome(
    pip: any,
    outcome: "SUCCESS" | "FAILED" | "EXTENDED",
    _notes?: string,
  ): Promise<void> {
    await prisma.employee.findUnique({
      where: { id: pip.employeeId, isDeleted: false },
      select: { fullName: true, email: true },
    });

    const isSuccess = outcome === "SUCCESS";
    const isExtended = outcome === "EXTENDED";

    await this.notifyEmployee(pip.employeeId, {
      title: isSuccess ? "PIP Successfully Completed! 🎉" : isExtended ? "PIP Extended" : "PIP Unsuccessful",
      message: isSuccess
        ? "Congratulations! You have successfully completed your Performance Improvement Plan."
        : isExtended
          ? `Your PIP has been extended until ${new Date(pip.endDate).toLocaleDateString()}.`
          : "Your Performance Improvement Plan was not successful.",
      event: `PIP_OUTCOME_${outcome}`,
      redirectUrl: "/employee/performance",
      candidateId: pip.employeeId,
    });
  }
}