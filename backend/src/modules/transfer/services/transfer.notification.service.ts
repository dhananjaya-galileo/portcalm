import { prisma } from "../../../lib/prisma";
import { getIO } from "../../../socket/socket";
import { Logger } from "../../../utils/logger";

const logger = Logger.getInstance();

export interface TransferNotifyPayload {
  title: string;
  message: string;
  transferRequestId: string;
  employeeName: string;
  event: string;
  redirectUrl?: string;
}

async function getUsersBySubdivisionRole(
  subdivisionCode: string,
  field: "hrbpId" | "hrbpHeadId" | "divisionHeadId" | "divisionErId",
): Promise<string[]> {
  const subdivision = await prisma.subDivisions.findUnique({
    where: { lobCode: subdivisionCode },
    select: { [field]: true },
  });

  const userId = (subdivision as any)?.[field];
  return userId ? [userId] : [];
}

async function persistAndEmit(userIds: string[], payload: TransferNotifyPayload) {
  if (!userIds.length) return;

  try {
    const io = getIO();
    const unique = [...new Set(userIds)];

    const created = await prisma.$transaction(
      unique.map((userId) =>
        prisma.notification.create({
          data: {
            userId,
            title: payload.title,
            message: payload.message,
            type: "action",
            priority: "high",
            isActionRequired: true,
            candidateName: payload.employeeName,
            metadata: {
              transferRequestId: payload.transferRequestId,
              event: payload.event,
              redirectUrl: payload.redirectUrl ?? null,
            },
          },
        }),
      ),
    );

    created.forEach((n) => io.to(n.userId).emit("new-notification", n));
    logger.info(`[TransferNotification] Emitted "${payload.event}" to ${unique.length} user(s)`);
  } catch (err) {
    logger.error("TransferNotification persistAndEmit failed:", err);
  }
}

export class TransferNotificationService {
  /** Step 1: Old Division ER initiates → notify Old HRBP Head */
  async notifyOldHrbpHead(employeeName: string, transferRequestId: string, fromSubdivisionCode: string) {
    const userIds = await getUsersBySubdivisionRole(fromSubdivisionCode, "hrbpHeadId");
    await persistAndEmit(userIds, {
      title: "New Internal Transfer Request",
      message: `A transfer request has been initiated for ${employeeName}. Please review and forward.`,
      transferRequestId,
      employeeName,
      event: "TRANSFER_INITIATED",
      redirectUrl: `/hrbp-head/transfers/${transferRequestId}`,
    });
  }

  /** Step 2: Old HRBP Head approves → notify New HRBP */
  async notifyNewHrbp(employeeName: string, transferRequestId: string, toSubdivisionCode: string) {
    const userIds = await getUsersBySubdivisionRole(toSubdivisionCode, "hrbpId");
    await persistAndEmit(userIds, {
      title: "Transfer Request Pending Your Review",
      message: `${employeeName} transfer has been forwarded to your subdivision for review.`,
      transferRequestId,
      employeeName,
      event: "TRANSFER_FORWARDED_TO_NEW_HRBP",
      redirectUrl: `/hrbp/transfers/${transferRequestId}`,
    });
  }

  /** Step 3: New HRBP approves → notify New Division Head */
  async notifyNewDivisionHead(employeeName: string, transferRequestId: string, toSubdivisionCode: string) {
    const userIds = await getUsersBySubdivisionRole(toSubdivisionCode, "divisionHeadId");
    await persistAndEmit(userIds, {
      title: "Transfer Request Pending Final Approval",
      message: `${employeeName} transfer has been approved by HRBP and requires your final approval.`,
      transferRequestId,
      employeeName,
      event: "TRANSFER_PENDING_FINAL_APPROVAL",
      redirectUrl: `/division-head/transfers/${transferRequestId}`,
    });
  }

  /** Final approval: notify New Division ER + New HRBP (to generate letter) */
  async notifyOnFinalApproval(employeeName: string, transferRequestId: string, toSubdivisionCode: string) {
    const [erIds, hrbpIds] = await Promise.all([
      getUsersBySubdivisionRole(toSubdivisionCode, "divisionErId"),
      getUsersBySubdivisionRole(toSubdivisionCode, "hrbpId"),
    ]);

    await persistAndEmit(erIds, {
      title: "Employee Transfer Completed",
      message: `${employeeName} has been successfully transferred to your subdivision.`,
      transferRequestId,
      employeeName,
      event: "TRANSFER_COMPLETED",
      redirectUrl: `/division-er/transfers/${transferRequestId}`,
    });

    await persistAndEmit(hrbpIds, {
      title: "Employee Transfer Completed",
      message: `${employeeName} has been successfully transferred to your subdivision.`,
      transferRequestId,
      employeeName,
      event: "TRANSFER_COMPLETED",
      redirectUrl: `/hrbp/transfers/${transferRequestId}`,
    });
  }

  /** Letter approved by GM → notify Old Division ER + HRBP to begin Move-Out */
  async notifyOldDivisionMoveOut(employeeName: string, transferRequestId: string, fromSubdivisionCode: string) {
    const [erIds, hrbpIds] = await Promise.all([
      getUsersBySubdivisionRole(fromSubdivisionCode, "divisionErId"),
      getUsersBySubdivisionRole(fromSubdivisionCode, "hrbpId"),
    ]);

    await persistAndEmit(erIds, {
      title: "Move-Out Checklist Required",
      message: `The Internal Transfer Letter for ${employeeName} has been finalized. Please complete the Move-Out checklist.`,
      transferRequestId,
      employeeName,
      event: "TRANSFER_MOVE_OUT_REQUIRED",
      redirectUrl: `/division-er/transfers/move-out/${transferRequestId}`,
    });

    await persistAndEmit(hrbpIds, {
      title: "Move-Out Checklist Required",
      message: `The Internal Transfer Letter for ${employeeName} has been finalized. Please complete the Move-Out checklist.`,
      transferRequestId,
      employeeName,
      event: "TRANSFER_MOVE_OUT_REQUIRED",
      redirectUrl: `/hrbp/transfers/move-out/${transferRequestId}`,
    });
  }

  /** Move-Out checklist submitted → notify Old Division Head for approval */
  async notifyOldDivisionHeadMoveOutApproval(employeeName: string, transferRequestId: string, fromSubdivisionCode: string) {
    const userIds = await getUsersBySubdivisionRole(fromSubdivisionCode, "divisionHeadId");
    await persistAndEmit(userIds, {
      title: "Move-Out Checklist Pending Your Approval",
      message: `The Move-Out checklist for ${employeeName} has been submitted and requires your approval.`,
      transferRequestId,
      employeeName,
      event: "TRANSFER_MOVE_OUT_PENDING_APPROVAL",
      redirectUrl: `/division-head/transfers/move-out/${transferRequestId}`,
    });
  }

  /** Old-side Division Head approves Move-Out → notify New Division ER + HRBP to begin Move-In */
  async notifyNewDivisionMoveIn(employeeName: string, transferRequestId: string, toSubdivisionCode: string) {
    const [erIds, hrbpIds] = await Promise.all([
      getUsersBySubdivisionRole(toSubdivisionCode, "divisionErId"),
      getUsersBySubdivisionRole(toSubdivisionCode, "hrbpId"),
    ]);

    await persistAndEmit(erIds, {
      title: "Move-In Required",
      message: `${employeeName} has completed Move-Out and is ready for Move-In in your division.`,
      transferRequestId,
      employeeName,
      event: "TRANSFER_MOVE_IN_REQUIRED",
      redirectUrl: `/division-er/transfers/move-in/${transferRequestId}`,
    });

    await persistAndEmit(hrbpIds, {
      title: "Move-In Required",
      message: `${employeeName} has completed Move-Out and is ready for Move-In in your division.`,
      transferRequestId,
      employeeName,
      event: "TRANSFER_MOVE_IN_REQUIRED",
      redirectUrl: `/hrbp/transfers/move-in/${transferRequestId}`,
    });
  }

  /** Activation complete → notify Old Division ER + HRBP that the transfer is closed */
  async notifyOldDivisionTransferCompleted(employeeName: string, transferRequestId: string, fromSubdivisionCode: string) {
    const [erIds, hrbpIds] = await Promise.all([
      getUsersBySubdivisionRole(fromSubdivisionCode, "divisionErId"),
      getUsersBySubdivisionRole(fromSubdivisionCode, "hrbpId"),
    ]);

    await persistAndEmit(erIds, {
      title: "Employee Transfer Completed",
      message: `${employeeName} has been fully transferred out of your subdivision.`,
      transferRequestId,
      employeeName,
      event: "TRANSFER_COMPLETED",
      redirectUrl: `/division-er/transfers/${transferRequestId}`,
    });

    await persistAndEmit(hrbpIds, {
      title: "Employee Transfer Completed",
      message: `${employeeName} has been fully transferred out of your subdivision.`,
      transferRequestId,
      employeeName,
      event: "TRANSFER_COMPLETED",
      redirectUrl: `/hrbp/transfers/${transferRequestId}`,
    });
  }

  /** Rejection at any step: notify Old Division ER */
  async notifyRejected(employeeName: string, transferRequestId: string, fromSubdivisionCode: string) {
    const userIds = await getUsersBySubdivisionRole(fromSubdivisionCode, "divisionErId");
    await persistAndEmit(userIds, {
      title: "Transfer Request Rejected",
      message: `The transfer request for ${employeeName} has been rejected.`,
      transferRequestId,
      employeeName,
      event: "TRANSFER_REJECTED",
      redirectUrl: `/division-er/transfers/${transferRequestId}`,
    });
  }
}
