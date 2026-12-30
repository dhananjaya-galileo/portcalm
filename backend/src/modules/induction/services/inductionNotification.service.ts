import { prisma } from "../../../lib/prisma";
import { ENV } from "../../../config/env";
import { Role } from "../../../config/roles";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import { getIO } from "../../../socket/socket";
import { Logger } from "../../../utils/logger";
import { getUserIdsByRole } from "../../onboarding/services/onboarding.notification.service";
import { DEFAULT_INDUCTION_TEMPLATES } from "../constants/induction.constants";
import { toDateKey } from "../utils/workingDays.util";

const logger = Logger.getInstance();

export interface InductionParticipantDetail {
  requestId: string;
  recordKind: "Employee" | "Candidate";
  employeeId: string | null;
  candidateId: string | null;
  fullName: string;
  employeeNo: string | null;
  employeeIdCode: string | null;
  email: string | null;
  contactNumber: string | null;
  nicOrPassport: string | null;
  nationality: string | null;
  divisionName: string;
  subdivisionName: string;
  department: string | null;
  designation: string | null;
  localOrExpat: "Local" | "Expat";
  inductionType: "New Joiner" | "Refresher";
  dueDate: string;
  joiningDate: string | null;
  bookingStatus: string;
  workLocation: string | null;
}

export type InductionRecipientRoleToken = Role | "EMPLOYEE";

export interface InductionDispatchOptions {
  eventKey: string;
  variables: Record<string, string | number | null | undefined>;
  divisionCode?: string;
  subdivisionCode?: string;
  toRoles: InductionRecipientRoleToken[];
  ccRoles?: InductionRecipientRoleToken[];
  overrideRecipients?: boolean;
  extraToEmails?: string[];
  extraToUserIds?: string[];
  redirectUrl?: string;
  requestIdsToLog?: string[];
  reminderType?: string;
  triggeredById?: string;
  isCron?: boolean;
}

function renderTemplate(
  template: string,
  variables: Record<string, string | number | null | undefined>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    const value = variables[key];
    return value === null || value === undefined ? "" : String(value);
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildParticipantHtmlTable(
  participants: InductionParticipantDetail[],
): string {
  if (participants.length === 0) return "";

  const rowsHtml = participants
    .map((p) => {
      const codeLabel = p.employeeIdCode || p.employeeNo || "—";
      const roleDept = [p.designation, p.department].filter(Boolean).join(" / ") || "—";
      const contactLine = [p.email, p.contactNumber].filter(Boolean).join("<br/>") || "—";
      const divLabel = `${p.divisionName} / ${p.subdivisionName}`;
      return `
        <tr>
          <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; vertical-align:top;">
            <div style="font-weight:600; color:#0f172a;">${escapeHtml(p.fullName)}</div>
            <div style="font-size:11px; color:#64748b;">${escapeHtml(p.recordKind)} · ${escapeHtml(p.localOrExpat)} · ${escapeHtml(p.inductionType)}</div>
          </td>
          <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; vertical-align:top; color:#334155;">${escapeHtml(codeLabel)}</td>
          <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; vertical-align:top; color:#334155;">
            <div>${escapeHtml(divLabel)}</div>
            <div style="font-size:11px; color:#64748b;">${escapeHtml(roleDept)}</div>
          </td>
          <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; vertical-align:top; color:#334155;">
            <div>${escapeHtml(p.nicOrPassport || "—")}</div>
            ${p.nationality ? `<div style="font-size:11px; color:#64748b;">${escapeHtml(p.nationality)}</div>` : ""}
          </td>
          <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; vertical-align:top; color:#334155;">${contactLine}</td>
          <td style="padding:8px 10px; border-bottom:1px solid #e2e8f0; vertical-align:top; color:#334155; white-space:nowrap;">${escapeHtml(p.dueDate)}</td>
        </tr>`;
    })
    .join("");

  return `
    <div style="margin:20px 0;">
      <p style="margin:0 0 8px; font-size:13px; font-weight:700; color:#0f172a;">
        Candidate / Employee Details (${participants.length})
      </p>
      <div style="overflow-x:auto; border:1px solid #e2e8f0; border-radius:8px;">
        <table style="width:100%; border-collapse:collapse; font-size:12px; text-align:left;">
          <thead>
            <tr style="background:#f8fafc; color:#475569;">
              <th style="padding:8px 10px; border-bottom:1px solid #e2e8f0;">Name / Category</th>
              <th style="padding:8px 10px; border-bottom:1px solid #e2e8f0;">Emp ID / No</th>
              <th style="padding:8px 10px; border-bottom:1px solid #e2e8f0;">Division / Role</th>
              <th style="padding:8px 10px; border-bottom:1px solid #e2e8f0;">NIC / Passport</th>
              <th style="padding:8px 10px; border-bottom:1px solid #e2e8f0;">Email / Contact</th>
              <th style="padding:8px 10px; border-bottom:1px solid #e2e8f0;">Due Date</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    </div>`;
}

function buildParticipantTextSummary(
  participants: InductionParticipantDetail[],
): string {
  if (participants.length === 0) return "";
  const lines = participants.slice(0, 15).map((p) => {
    const parts = [
      p.fullName,
      p.employeeIdCode || p.employeeNo ? `ID: ${p.employeeIdCode || p.employeeNo}` : null,
      `${p.recordKind} · ${p.localOrExpat} · ${p.inductionType}`,
      `${p.divisionName} / ${p.subdivisionName}`,
      p.designation,
      p.nicOrPassport ? `NIC/Passport: ${p.nicOrPassport}` : null,
      p.email,
      p.contactNumber,
      `Due: ${p.dueDate}`,
    ].filter(Boolean);
    return `• ${parts.join(" | ")}`;
  });
  if (participants.length > 15) {
    lines.push(`• ...and ${participants.length - 15} more employee(s)`);
  }
  return lines.join("\n");
}

function buildHtmlEmail(
  subject: string,
  bodyText: string,
  actionUrl?: string,
  participants: InductionParticipantDetail[] = [],
): string {
  const escapedSubject = escapeHtml(subject);
  const escapedBody = escapeHtml(bodyText).replace(/\n/g, "<br/>");
  const detailsBlock = buildParticipantHtmlTable(participants);

  const ctaBlock = actionUrl
    ? `<div style="margin: 24px 0;">
         <a href="${escapeHtml(actionUrl)}" style="background-color:#2563eb;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600;display:inline-block;">Open Induction Portal</a>
       </div>`
    : "";

  return `
    <div style="font-family: Arial, sans-serif; background:#f8fafc; padding:24px;">
      <div style="max-width:740px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:28px;">
        <h2 style="margin:0 0 16px; color:#0f172a; font-size:18px;">${escapedSubject}</h2>
        <p style="color:#334155; font-size:14px; line-height:1.6;">${escapedBody}</p>
        ${detailsBlock}
        ${ctaBlock}
        <hr style="border:none; border-top:1px solid #e2e8f0; margin:24px 0;" />
        <p style="font-size:12px; color:#64748b; margin:0;">Port City BPO – PortCALM HR Induction System</p>
      </div>
    </div>
  `;
}

export class InductionNotificationService {
  private async resolveTemplate(eventKey: string) {
    const dbTemplate = await prisma.inductionNotificationTemplate.findUnique({
      where: { eventKey },
    });
    if (dbTemplate) {
      return dbTemplate;
    }
    const fallback = DEFAULT_INDUCTION_TEMPLATES.find((t) => t.eventKey === eventKey);
    if (!fallback) {
      return {
        eventKey,
        label: eventKey,
        subjectTemplate: `Induction Notification – ${eventKey}`,
        emailBodyTemplate: "{{reason}}",
        inAppTitleTemplate: `Induction Update`,
        inAppMessageTemplate: "{{reason}}",
        isActive: true,
      };
    }
    return { ...fallback, isActive: true };
  }

  private async resolveUsersForRoles(
    roles: Role[],
    divisionCode?: string,
    subdivisionCode?: string,
  ): Promise<{ userIds: string[]; emails: string[]; names: string[] }> {
    const idLists = await Promise.all(
      roles.map((r) =>
        getUserIdsByRole(
          r,
          // Without a divisionCode, only the exact sub-division's head matches.
          // Bookings with no sub-division store the divisionCode as subdivisionCode.
          r === Role.DIVISION_HEAD &&
            subdivisionCode &&
            subdivisionCode !== divisionCode
            ? undefined
            : divisionCode,
          subdivisionCode,
        ),
      ),
    );
    const uniqueIds = [...new Set(idLists.flat())];
    if (uniqueIds.length === 0) {
      return { userIds: [], emails: [], names: [] };
    }

    const users = await prisma.user.findMany({
      where: {
        id: { in: uniqueIds },
        isActive: true,
        isDeleted: false,
      },
      select: { id: true, email: true, name: true },
    });

    return {
      userIds: users.map((u) => u.id),
      emails: users.map((u) => u.email).filter(Boolean),
      names: [
        ...new Set(
          users.map((u) => u.name?.trim()).filter(Boolean) as string[],
        ),
      ],
    };
  }

  private getFallbackRecipientName(roles: InductionRecipientRoleToken[]): string {
    if (roles.includes(Role.ONBOARDING_HEAD) && roles.length === 1) {
      return "Onboarding Head";
    }
    if (roles.includes(Role.HRBP_HEAD) || roles.includes(Role.DIVISION_HEAD)) {
      if (!roles.includes(Role.DIVISION_ER) && !roles.includes(Role.HRBP)) {
        return "HRBP Head / Division Head";
      }
    }
    if (roles.includes("EMPLOYEE") && roles.length === 1) {
      return "Employee";
    }
    return "ER / HRBP Team";
  }

  private async resolveParticipantDetails(
    requestIds?: string[],
  ): Promise<InductionParticipantDetail[]> {
    const ids = [...new Set((requestIds ?? []).filter(Boolean))];
    if (ids.length === 0) return [];

    const rows = await prisma.inductionRequest.findMany({
      where: { id: { in: ids } },
      include: {
        candidate: {
          select: {
            id: true,
            employeeId: true,
            employeeNo: true,
            fullName: true,
            email: true,
            contactNumber: true,
            nicOrPassport: true,
            nationality: true,
            joiningDate: true,
            commencementDate: true,
            positionAppliedFor: true,
            workLocation: true,
            department: { select: { name: true } },
            designation: { select: { title: true } },
          },
        },
        employee: {
          select: {
            id: true,
            employeeId: true,
            employeeNo: true,
            fullName: true,
            email: true,
            contactNumber: true,
            nicOrPassport: true,
            nationality: true,
            joiningDate: true,
            commencementDate: true,
            positionAppliedFor: true,
            workLocation: true,
            department: { select: { name: true } },
            designation: { select: { title: true } },
          },
        },
      },
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
    });

    if (rows.length === 0) return [];

    const divCodes = [...new Set(rows.map((r) => r.divisionCode).filter(Boolean))];
    const subCodes = [
      ...new Set(rows.map((r) => r.subdivisionCode).filter(Boolean) as string[]),
    ];

    const [divisions, subDivisions] = await Promise.all([
      divCodes.length > 0
        ? prisma.divisions.findMany({
            where: { productCode: { in: divCodes } },
            select: { productCode: true, companyName: true },
          })
        : Promise.resolve([]),
      subCodes.length > 0
        ? prisma.subDivisions.findMany({
            where: { lobCode: { in: subCodes } },
            select: { lobCode: true, lobName: true },
          })
        : Promise.resolve([]),
    ]);

    const divMap = new Map(divisions.map((d) => [d.productCode, d.companyName]));
    const subMap = new Map(subDivisions.map((s) => [s.lobCode, s.lobName]));

    return rows.map((r) => {
      const person = r.employee ?? r.candidate;
      const joinDateRaw = person?.joiningDate ?? person?.commencementDate ?? null;
      return {
        requestId: r.id,
        recordKind: r.employee ? "Employee" : "Candidate",
        employeeId: r.employeeId,
        candidateId: r.candidateId,
        fullName: person?.fullName || "Employee",
        employeeNo: person?.employeeNo ?? null,
        employeeIdCode: person?.employeeId ?? null,
        email: person?.email ?? null,
        contactNumber: person?.contactNumber ?? null,
        nicOrPassport: person?.nicOrPassport ?? null,
        nationality: person?.nationality ?? null,
        divisionName: divMap.get(r.divisionCode) || r.divisionCode,
        subdivisionName: r.subdivisionCode
          ? subMap.get(r.subdivisionCode) || r.subdivisionCode
          : "All Sub-divisions",
        department: person?.department?.name ?? null,
        designation:
          person?.designation?.title ?? person?.positionAppliedFor ?? null,
        localOrExpat: r.isExpat ? "Expat" : "Local",
        inductionType:
          r.inductionType === "NEW_JOINER" ? "New Joiner" : "Refresher",
        dueDate: toDateKey(r.dueDate),
        joiningDate: joinDateRaw ? toDateKey(joinDateRaw) : null,
        bookingStatus: r.bookingStatus,
        workLocation: person?.workLocation ?? null,
      };
    });
  }

  async dispatch(options: InductionDispatchOptions): Promise<void> {
    const [tpl, participants] = await Promise.all([
      this.resolveTemplate(options.eventKey),
      this.resolveParticipantDetails(options.requestIdsToLog),
    ]);
    if (!tpl.isActive) return;

    const tplToRoles = (
      "toRoles" in tpl && Array.isArray(tpl.toRoles) ? tpl.toRoles : []
    ) as InductionRecipientRoleToken[];
    const tplCcRoles = (
      "ccRoles" in tpl && Array.isArray(tpl.ccRoles) ? tpl.ccRoles : []
    ) as InductionRecipientRoleToken[];
    const tplToEmails = (
      "toEmails" in tpl && Array.isArray(tpl.toEmails) ? tpl.toEmails : []
    ) as string[];
    const tplCcEmails = (
      "ccEmails" in tpl && Array.isArray(tpl.ccEmails) ? tpl.ccEmails : []
    ) as string[];

    const useTemplateRoles =
      !options.overrideRecipients &&
      (tplToRoles.length > 0 || tplToEmails.length > 0);

    const effectiveToRoleTokens: InductionRecipientRoleToken[] = useTemplateRoles
      ? tplToRoles
      : options.toRoles;
    const effectiveCcRoleTokens: InductionRecipientRoleToken[] = [
      ...new Set(
        (options.overrideRecipients
          ? [...(options.ccRoles ?? []), ...tplCcRoles]
          : useTemplateRoles
            ? tplCcRoles
            : (options.ccRoles ?? [])
        ).filter((r) => !effectiveToRoleTokens.includes(r)),
      ),
    ];

    const toSystemRoles = effectiveToRoleTokens.filter(
      (r): r is Role => r !== "EMPLOYEE",
    );
    const ccSystemRoles = effectiveCcRoleTokens.filter(
      (r): r is Role => r !== "EMPLOYEE",
    );

    const [toResolved, ccResolved] = await Promise.all([
      toSystemRoles.length > 0
        ? this.resolveUsersForRoles(
            toSystemRoles,
            options.divisionCode,
            options.subdivisionCode,
          )
        : Promise.resolve({ userIds: [], emails: [], names: [] }),
      ccSystemRoles.length > 0
        ? this.resolveUsersForRoles(
            ccSystemRoles,
            options.divisionCode,
            options.subdivisionCode,
          )
        : Promise.resolve({ userIds: [], emails: [], names: [] }),
    ]);

    const participantEmails = [
      ...new Set(
        participants
          .map((p) => p.email?.trim().toLowerCase())
          .filter(Boolean) as string[],
      ),
    ];

    const participantDetailsText = buildParticipantTextSummary(participants);
    const primary = participants[0];
    const resolvedRecipientName =
      options.variables.recipientName &&
      String(options.variables.recipientName).trim()
        ? String(options.variables.recipientName).trim()
        : toResolved.names.length > 0
          ? toResolved.names.slice(0, 3).join(" / ")
          : effectiveToRoleTokens.includes("EMPLOYEE") && primary?.fullName
            ? primary.fullName
            : this.getFallbackRecipientName(effectiveToRoleTokens);

    const employeeIdsSummary =
      [
        ...new Set(
          participants
            .map((p) => p.employeeIdCode || p.employeeNo)
            .filter(Boolean) as string[],
        ),
      ].join(", ") || "N/A";

    const resolvedJoiningLabel = primary?.joiningDate
      ? primary.joiningDate
      : primary?.dueDate
        ? `Due: ${primary.dueDate}`
        : "—";

    const enrichedVariables: Record<string, string | number | null | undefined> = {
      ...(primary
        ? {
            employeeName: primary.fullName,
            employeeIdCode: primary.employeeIdCode ?? primary.employeeNo ?? "",
            employeeNo: primary.employeeNo ?? "",
            employeeEmail: primary.email ?? "",
            employeeContact: primary.contactNumber ?? "",
            nicOrPassport: primary.nicOrPassport ?? "",
            designation: primary.designation ?? "",
            department: primary.department ?? "",
            joiningDate: resolvedJoiningLabel,
          }
        : {}),
      employeeNames: participants.map((p) => p.fullName).join(", "),
      employeeIdsSummary,
      employeeList: participants
        .slice(0, 20)
        .map((p) => {
          const id = p.employeeIdCode || p.employeeNo;
          return id ? `${p.fullName} (${id})` : p.fullName;
        })
        .join(", ") +
        (participants.length > 20 ? ` (+${participants.length - 20} more)` : ""),
      employeeDetails: participantDetailsText,
      participantDetailsText,
      ...options.variables,
      recipientName: resolvedRecipientName,
      ...(primary
        ? {
            divisionName: primary.divisionName,
            subdivisionName: primary.subdivisionName,
          }
        : {}),
    };

    const subject = renderTemplate(tpl.subjectTemplate, enrichedVariables)
      .replace(/\s{2,}/g, " ")
      .trim();
    const emailBody = renderTemplate(tpl.emailBodyTemplate, enrichedVariables)
      .replace(/\s{2,}/g, " ")
      .trim();
    const inAppTitle = renderTemplate(tpl.inAppTitleTemplate, enrichedVariables)
      .replace(/\s{2,}/g, " ")
      .trim();
    const renderedInAppMessage = renderTemplate(
      tpl.inAppMessageTemplate,
      enrichedVariables,
    )
      .replace(/\s{2,}/g, " ")
      .trim();
    const inAppMessage =
      participants.length > 0
        ? `${renderedInAppMessage}\n\nDetails:\n${participantDetailsText}`
        : renderedInAppMessage;
    const candidateNameTag =
      participants.length === 1
        ? `${participants[0].fullName}${
            participants[0].employeeIdCode || participants[0].employeeNo
              ? ` (${participants[0].employeeIdCode || participants[0].employeeNo})`
              : ""
          }`
        : participants.length > 1
          ? `${participants.length} people: ${participants
              .slice(0, 3)
              .map((p) => p.fullName)
              .join(", ")}${participants.length > 3 ? "..." : ""}`
          : null;
    const linkedEmployeeId =
      participants.length === 1 && participants[0].employeeId
        ? participants[0].employeeId
        : null;

    const allUserIds = [
      ...new Set([
        ...toResolved.userIds,
        ...ccResolved.userIds,
        ...(options.extraToUserIds ?? []),
      ]),
    ];

    const toEmails = [
      ...new Set(
        [
          ...toResolved.emails,
          ...(effectiveToRoleTokens.includes("EMPLOYEE") ? participantEmails : []),
          ...tplToEmails,
          ...(options.extraToEmails ?? []),
        ]
          .map((e) => e?.trim())
          .filter(Boolean) as string[],
      ),
    ];
    const toEmailSet = new Set(toEmails.map((e) => e.toLowerCase()));
    const ccEmails = [
      ...new Set(
        [
          ...ccResolved.emails,
          ...(effectiveCcRoleTokens.includes("EMPLOYEE") ? participantEmails : []),
          ...tplCcEmails,
        ]
          .map((e) => e?.trim())
          .filter((e): e is string => Boolean(e) && !toEmailSet.has(e.toLowerCase())),
      ),
    ];

    const fullRedirectUrl = options.redirectUrl
      ? `${ENV.FRONTEND_URL.replace(/\/+$/, "")}${options.redirectUrl}`
      : `${ENV.FRONTEND_URL.replace(/\/+$/, "")}/onboarding/induction`;

    // 1. In-App Notifications + Socket.IO
    if (allUserIds.length > 0) {
      let io: ReturnType<typeof getIO> | null = null;
      try {
        io = getIO();
      } catch {
        io = null;
      }

      await Promise.all(
        allUserIds.map(async (userId) => {
          try {
            const notification = await prisma.notification.create({
              data: {
                userId,
                employeeId: linkedEmployeeId,
                candidateName: candidateNameTag,
                title: inAppTitle,
                message: inAppMessage,
                type: "action",
                priority:
                  options.eventKey.includes("ESCALATION") ||
                  options.eventKey.includes("OVERDUE")
                    ? "high"
                    : "medium",
                isRead: false,
                isActionRequired: true,
                actionUrl: options.redirectUrl ?? "/onboarding/induction",
                metadata: {
                  event: options.eventKey,
                  redirectUrl: options.redirectUrl ?? "/onboarding/induction",
                  divisionCode: options.divisionCode ?? null,
                  subdivisionCode: options.subdivisionCode ?? null,
                  participants: participants.slice(0, 50) as any,
                },
              },
            });
            if (io) {
              io.to(userId).emit("new-notification", notification);
            }
          } catch (err) {
            logger.error(
              `[InductionNotification] In-app notification failed for ${userId}`,
              err,
            );
          }
        }),
      );
    }

    // 2. Queue Email via BullMQ (processed by email.worker.ts)
    let emailStatus: "QUEUED" | "FAILED" | "SKIPPED" = "SKIPPED";
    let errorMessage: string | undefined;

    if (toEmails.length > 0) {
      try {
        const queued = await emailQueueService.queueInductionNotification({
          to: toEmails,
          cc: ccEmails.length > 0 ? ccEmails : undefined,
          subject,
          html: buildHtmlEmail(subject, emailBody, fullRedirectUrl, participants),
          isCron: options.isCron,
          dedupeKey: options.requestIdsToLog?.join(",") || options.eventKey,
        });
        emailStatus =
          queued && "skipped" in queued && queued.skipped ? "SKIPPED" : "QUEUED";
      } catch (err: any) {
        emailStatus = "FAILED";
        errorMessage = err?.message || "Email queue enqueue failed";
        logger.error(
          `[InductionNotification] Email queue failed for ${options.eventKey}:`,
          err,
        );
      }
    }

    // 3. Reminder Logs (if tied to induction requests)
    if (options.requestIdsToLog?.length) {
      const reminderType = options.reminderType || options.eventKey;
      await prisma.inductionReminderLog
        .createMany({
          data: options.requestIdsToLog.map((requestId) => ({
            requestId,
            reminderType,
            channel: "EMAIL_AND_IN_APP",
            recipientRoles: [
              ...effectiveToRoleTokens,
              ...effectiveCcRoleTokens,
            ].map(String),
            recipientEmails: toEmails,
            ccEmails,
            status: emailStatus,
            errorMessage: errorMessage ?? null,
            triggeredById: options.triggeredById ?? null,
          })),
        })
        .catch((err) => {
          logger.error("[InductionNotification] Failed to write reminder logs:", err);
        });
    }
  }
}

export const inductionNotificationService = new InductionNotificationService();
