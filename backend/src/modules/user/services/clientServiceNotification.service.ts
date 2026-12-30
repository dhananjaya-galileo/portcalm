import { Role } from "../../../config/roles";
import { getIO } from "../../../socket/socket";
import { Logger } from "../../../utils/logger";
import { NotificationRepository } from "../../hris/repository/notification.repository";
import { UserRepository } from "../repositories/user.repository";

const logger = Logger.getInstance();

const CLIENT_SERVICE_ROLES: string[] = [
  Role.CLIENT_SERVICE_HEAD,
  Role.CLIENT_SERVICE_TEAM,
];

export interface NewSubDivisionInfo {
  lobName: string;
  lobCode: string;
}

/**
 * Notifies every Client Service Head / Team user when a new Division or
 * Sub-Division is created. A new unit has no Client Service assignment yet, so
 * all users holding these roles are the recipients.
 *
 * Notifications are best-effort: a failure here must never fail the
 * division / sub-division creation that triggered it.
 */
export class ClientServiceNotificationService {
  private userRepo = new UserRepository();
  private notificationRepo = new NotificationRepository();

  async notifyDivisionCreated(
    division: { companyName: string; productCode: string },
    subDivisions: NewSubDivisionInfo[],
  ): Promise<void> {
    const subCount = subDivisions.length;
    await this.notify({
      title: "New Division Created",
      message:
        `Division "${division.companyName}" (${division.productCode}) has been created` +
        (subCount > 0
          ? ` with ${subCount} sub-division${subCount > 1 ? "s" : ""}.`
          : "."),
      event: "DIVISION_CREATED",
      divisionCode: division.productCode,
    });
  }

  async notifySubDivisionsCreated(
    division: { companyName: string; productCode: string },
    subDivisions: NewSubDivisionInfo[],
  ): Promise<void> {
    if (!subDivisions.length) return;

    const names = subDivisions.map((s) => `${s.lobName} (${s.lobCode})`);
    await this.notify({
      title:
        subDivisions.length > 1
          ? "New Sub-Divisions Created"
          : "New Sub-Division Created",
      message: `${names.join(", ")} added under division "${division.companyName}" (${division.productCode}).`,
      event: "SUB_DIVISION_CREATED",
      divisionCode: division.productCode,
    });
  }

  /**
   * Division agreement expiring in `weeks` weeks (12 / 8 / 6). Goes to the
   * Client Service users assigned to the division's sub-divisions, or to all
   * Client Service users when none are assigned yet.
   */
  async notifyAgreementExpiry(
    division: { companyName: string; productCode: string },
    weeks: number,
    expiryDateKey: string,
    assignedUserIds: string[],
  ): Promise<void> {
    await this.notify({
      title: `Division Agreement Expiring in ${weeks} Weeks`,
      message: `The agreement for "${division.companyName}" (${division.productCode}) expires on ${expiryDateKey}.`,
      event: "DIVISION_AGREEMENT_EXPIRING",
      divisionCode: division.productCode,
      recipientIds: assignedUserIds,
      type: "warning",
      priority: weeks <= 6 ? "high" : "medium",
      redirectUrl: "/client-service/reports/division-level",
    });
  }

  /**
   * One daily summary for a user whose aging thresholds were crossed, e.g.
   * "Pending DIE (New Visa Applications): 5 items waiting ≥ 10 days".
   */
  async notifyAgingThresholds(
    userId: string,
    breaches: { label: string; count: number; thresholdDays: number }[],
    /** Where the alert opens; HR Data Analysts have their own aging report route. */
    redirectUrl = "/client-service/reports/aging",
  ): Promise<void> {
    if (!breaches.length) return;
    const total = breaches.reduce((sum, b) => sum + b.count, 0);
    await this.notify({
      title: `Aging Alert: ${total} item${total === 1 ? "" : "s"} past your thresholds`,
      message: breaches
        .map(
          (b) =>
            `${b.label}: ${b.count} item${b.count === 1 ? "" : "s"} waiting ≥ ${b.thresholdDays} day${b.thresholdDays === 1 ? "" : "s"}`,
        )
        .join("; "),
      event: "CLIENT_SERVICE_AGING_ALERT",
      divisionCode: "",
      recipientIds: [userId],
      type: "warning",
      priority: "high",
      redirectUrl,
    });
  }

  private async notify(payload: {
    title: string;
    message: string;
    event: string;
    divisionCode: string;
    /** Specific recipients; falls back to every Client Service user when empty. */
    recipientIds?: string[];
    type?: string;
    priority?: string;
    redirectUrl?: string;
  }): Promise<void> {
    try {
      const userIds = payload.recipientIds?.length
        ? payload.recipientIds
        : await this.userRepo.findActiveIdsByRoles(CLIENT_SERVICE_ROLES);
      if (!userIds.length) return;

      const created = await this.notificationRepo.createForUsers(userIds, {
        title: payload.title,
        message: payload.message,
        type: payload.type ?? "info",
        priority: payload.priority ?? "medium",
        isActionRequired: false,
        metadata: {
          event: payload.event,
          divisionCode: payload.divisionCode,
          redirectUrl: payload.redirectUrl ?? "/client-service/dashboard",
        },
      });

      const io = getIO();
      created.forEach((n) => io.to(n.userId).emit("new-notification", n));
      logger.info(
        `[ClientServiceNotification] "${payload.event}" sent to ${created.length} user(s)`,
      );
    } catch (err) {
      logger.error("ClientServiceNotification failed:", err);
    }
  }
}
