import { arrivalLetterRepository } from "../repositories/arrivalLetter.repository";
import { DailyArrivalLetterPdfGenerator } from "../../templateEngine/pdf-templates/dailyArrivalLetterPdfGenerator";
import { S3Service } from "../../../services/s3.service";
import { UserSignService } from "../../user/services/userSign.service";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { Role } from "../../../config/roles";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { generateArrivalLetterDieEmail } from "../../../templates/arrivalLetterEmails";
import { Logger } from "../../../utils/logger";
import { prisma } from "../../../lib/prisma";
import { ENV } from "../../../config/env";
import { logAudit } from "../../audit/hooks/manualAuditHook";
import path from "path";
import fs from "fs";

const logger = Logger.getInstance();

/** Arrivals this many days away (or fewer) are flagged "Urgent". */
const URGENT_WITHIN_DAYS = 2;

export class ArrivalLetterService {
  private pdfGenerator = new DailyArrivalLetterPdfGenerator();
  private s3Service = new S3Service();
  private userSignService = new UserSignService();
  private appNotificationService = new AppNotificationService();

  private getOrdinalDate(dateInput: Date | string): string {
    const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
    const day = d.getUTCDate();
    const monthNames = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];
    const month = monthNames[d.getUTCMonth()];
    const year = d.getUTCFullYear();

    let suffix = "th";
    if (day % 10 === 1 && day !== 11) suffix = "st";
    else if (day % 10 === 2 && day !== 12) suffix = "nd";
    else if (day % 10 === 3 && day !== 13) suffix = "rd";

    return `${day}${suffix} ${month} ${year}`;
  }

  private formatDateForFilename(dateInput: Date | string): string {
    const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
    const dd = String(d.getUTCDate()).padStart(2, "0");
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const yyyy = d.getUTCFullYear();
    return `${dd}.${mm}.${yyyy}`;
  }

  async getSettings() {
    return arrivalLetterRepository.getSettings();
  }

  /** Whole days from today (UTC day) to the given arrival day. Negative = arrival date is in the past. */
  private daysUntil(arrivalDay: Date): number {
    const now = new Date();
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    return Math.floor((arrivalDay.getTime() - today) / (1000 * 60 * 60 * 24));
  }

  private toArrivalDay(input: Date | string): Date {
    const d = new Date(input);
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }

  /**
   * Single entry point for "arrival details were saved/approved" (Division ER / Division Head flows).
   * - Past arrival dates never produce a letter.
   * - Inside the lead window (today .. today + leadDays) the letter is generated / regenerated now,
   *   so arrivals entered after the daily generation run are not missed.
   * - Further out, an already generated letter for that date is regenerated; otherwise the
   *   daily generation job picks it up when the date enters the lead window.
   */
  async handleArrivalDetailsChanged(
    arrivalDateInput: Date | string,
    actor?: { id: string; name: string; role: string },
    person?: { scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT"; id: string },
  ) {
    const arrivalDay = this.toArrivalDay(arrivalDateInput);

    // If the person's arrival date moved, rebuild the letters of their previous date(s) without them
    // (or cancel them when nobody is left).
    if (person) {
      await this.removePersonFromOtherDateLetters(person, arrivalDay, actor);
    }

    const diffDays = this.daysUntil(arrivalDay);

    if (diffDays < 0) {
      logger.info(
        `[ArrivalLetter] Arrival date ${arrivalDay.toISOString().split("T")[0]} is in the past; no letter generated`,
      );
      return null;
    }

    const settings = await this.getSettings();
    const leadDays = settings.leadDaysForGeneration ?? 3;
    const isUrgent = diffDays <= URGENT_WITHIN_DAYS;

    if (diffDays <= leadDays) {
      return this.generateOrUpdateDailyLetter(arrivalDay, isUrgent, actor);
    }

    const existing = await arrivalLetterRepository.findActiveLetterForDate(arrivalDay);
    if (existing) {
      return this.generateOrUpdateDailyLetter(arrivalDay, isUrgent, actor);
    }
    return null;
  }

  /** Arrival details rejected by the Division Head: rebuild every upcoming letter that lists the person. */
  async removePersonFromUpcomingLetters(
    person: { scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT"; id: string },
    actor?: { id: string; name: string; role: string },
  ) {
    return this.removePersonFromOtherDateLetters(person, null, actor);
  }

  /**
   * Rebuilds upcoming letters that still list the person, except the one for `keepArrivalDay`
   * (their current date). The person drops out because they are no longer arriving on that date
   * or their details are no longer approved.
   */
  private async removePersonFromOtherDateLetters(
    person: { scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT"; id: string },
    keepArrivalDay: Date | null,
    actor?: { id: string; name: string; role: string },
  ) {
    const today = this.toArrivalDay(new Date());
    const letters = await arrivalLetterRepository.findActiveLettersForPerson(person, today);

    for (const letter of letters) {
      const letterDay = this.toArrivalDay(letter.arrivalDate);
      if (keepArrivalDay && letterDay.getTime() === keepArrivalDay.getTime()) continue;

      logger.info(
        `[ArrivalLetter] ${person.scope} ${person.id} no longer on ${letterDay.toISOString().split("T")[0]}; regenerating that date's letter`,
      );
      // Regenerates without the person (supersedes the old version), or cancels it if nobody is left.
      await this.generateOrUpdateDailyLetter(
        letterDay,
        this.daysUntil(letterDay) <= URGENT_WITHIN_DAYS,
        actor,
      );
    }
  }

  private async cancelLetterWithNoArrivals(
    letter: { id: string; status: string },
    dateFormatted: string,
    actor?: { id: string; name: string; role: string },
  ) {
    await arrivalLetterRepository.updateLetter(letter.id, { status: "CANCELLED" });
    await arrivalLetterRepository.createAuditLog({
      arrivalLetterId: letter.id,
      action: "CANCELLED",
      actorId: actor?.id,
      actorName: actor?.name || "System",
      actorRole: actor?.role || "SYSTEM",
      details: { reason: "No arrivals remain for this date (arrival details changed)" },
    });

    // A letter DIE has already received now lists people who are not arriving that day.
    if (letter.status === "SENT") {
      try {
        await this.appNotificationService.notifyRole(Role.VISA_TEAM, {
          title: "Sent Arrival Letter Cancelled",
          message: `The arrival letter for ${dateFormatted} was already sent to DIE, but no one is arriving on that date any more. Please inform DIE if required.`,
          candidateId: letter.id,
          event: "ARRIVAL_LETTER_CANCELLED",
          redirectUrl: `/visa/team/arrival-letters`,
        });
      } catch (err) {
        logger.warn(`Could not notify Visa Team about cancelled arrival letter ${letter.id}:`, err);
      }
    }
  }

  /**
   * Daily generation job: makes sure every arrival date from today to today + leadDays has a letter.
   * Dates that already have an active letter are skipped (they are regenerated on change instead),
   * so a missed run or a late entry is caught on the next run without creating duplicate versions.
   */
  async generateMissingLettersInLeadWindow(actor: { id: string; name: string; role: string }) {
    const settings = await this.getSettings();
    const leadDays = settings.leadDaysForGeneration ?? 3;
    const today = this.toArrivalDay(new Date());
    const generated: any[] = [];

    for (let offset = 0; offset <= leadDays; offset++) {
      const arrivalDay = new Date(today.getTime() + offset * 24 * 60 * 60 * 1000);
      const existing = await arrivalLetterRepository.findActiveLetterForDate(arrivalDay);
      if (existing) continue;

      const letter = await this.generateOrUpdateDailyLetter(
        arrivalDay,
        offset <= URGENT_WITHIN_DAYS,
        actor,
      );
      if (letter) generated.push(letter);
    }
    return generated;
  }

  /**
   * Dispatch job: sends APPROVED (not yet sent) letters for today or later.
   * Urgent letters go out as soon as they are approved; the rest go out once the daily cut-off
   * time has passed (so a letter approved after the cut-off is still sent the same day).
   */
  async dispatchApprovedLetters(isPastCutoff: boolean, fromDay: Date) {
    const letters = await arrivalLetterRepository.findApprovedLettersFromDate(this.toArrivalDay(fromDay));
    const dispatched: string[] = [];

    for (const letter of letters) {
      if (!letter.isUrgent && !isPastCutoff) continue;
      try {
        await this.sendArrivalLetterToDie(letter.id, {
          id: "system",
          name: "Automated Dispatcher",
          role: "SYSTEM",
        });
        dispatched.push(letter.id);
      } catch (err) {
        logger.error(`[ArrivalLetter] Failed to dispatch letter ${letter.id}:`, err);
      }
    }
    return dispatched;
  }

  async updateSettings(data: any, actor?: { id: string; name: string }) {
    const updated = await arrivalLetterRepository.updateSettings(data);
    logger.info(`ArrivalLetterSettings updated by ${actor?.name || "System"}`);
    return updated;
  }

  async listLetters(params: {
    page?: number;
    limit?: number;
    startDate?: string;
    endDate?: string;
    status?: string;
    search?: string;
  }) {
    return arrivalLetterRepository.listLetters(params);
  }

  async getLetterById(id: string) {
    const letter = await arrivalLetterRepository.findLetterById(id);
    if (!letter) throw new ErrorHandler("Arrival letter not found", 404);

    let presignedUrl = null;
    if (letter.pdfKey) {
      try {
        presignedUrl = await this.s3Service.getSignedDownloadUrl(letter.pdfKey);
      } catch (err) {
        logger.warn(`Could not generate presigned download URL for arrival letter ${id}:`, err);
      }
    }

    return {
      ...letter,
      downloadUrl: presignedUrl,
    };
  }

  /**
   * Generates or regenerates a consolidated arrival letter for a specific arrival date.
   * If a letter already exists for that date, it marks the existing one as SUPERSEDED
   * and creates a new version.
   */
  async generateOrUpdateDailyLetter(
    arrivalDateInput: Date | string,
    isUrgent = false,
    actor?: { id: string; name: string; role: string },
  ) {
    const arrivalDate =
      typeof arrivalDateInput === "string" ? new Date(arrivalDateInput) : arrivalDateInput;
    const dateFormatted = this.getOrdinalDate(arrivalDate);
    const settings = await this.getSettings();

    // 1. Fetch arriving candidates, employees, and dependants
    const arrivingPersons = await arrivalLetterRepository.findArrivingPersonsForDate(arrivalDate);
    if (arrivingPersons.length === 0) {
      logger.info(`No arriving persons found for ${dateFormatted}`);
      // Everyone on the existing letter has moved to another date: the letter is no longer valid.
      const staleLetter = await arrivalLetterRepository.findActiveLetterForDate(arrivalDate);
      if (staleLetter) {
        await this.cancelLetterWithNoArrivals(staleLetter, dateFormatted, actor);
      }
      return null;
    }

    // 2. Check if a letter already exists for this date
    const existingLetter = await arrivalLetterRepository.findActiveLetterForDate(arrivalDate);
    // Continue numbering after cancelled / superseded versions so letter numbers never repeat for a date.
    const nextVersion = (await arrivalLetterRepository.findLatestVersionForDate(arrivalDate)) + 1;

    // 3. Prepare PDF Data
    const applicants = arrivingPersons.map((p, idx) => ({
      no: idx + 1,
      fullName: p.fullName,
      passportNumber: p.passportNumber,
      nationality: p.nationality,
      designation: p.designation,
      flightNumber: p.flightNumber,
      arrivalTime: p.arrivalTime,
    }));

    const now = new Date();
    const generatedDateStr = this.getOrdinalDate(now);

    const pdfBuffer = await this.pdfGenerator.generatePDFBuffer({
      letterDate: generatedDateStr,
      arrivalDate: dateFormatted,
      controllerGeneralAddress: settings.letterAddress,
      applicants,
      hrHotline: settings.hrHotline,
      gmName: settings.signatoryName,
      gmTitle: settings.signatoryTitle,
      gmPhone: settings.signatoryPhone,
      visaOpsContact: settings.visaOpsContact,
      ccLine: settings.ccLine,
    });

    // 4. Upload PDF to S3
    const filenameDate = this.formatDateForFilename(arrivalDate);
    const s3Key = this.s3Service.generateEntityKey(
      "arrival_letters",
      filenameDate,
      `Daily_Arrival_Letter_v${nextVersion}`,
      undefined,
      "pdf",
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: pdfBuffer,
      contentType: "application/pdf",
      metadata: {
        arrivalDate: arrivalDate.toISOString(),
        version: String(nextVersion),
      },
    });

    // 5. Create new ArrivalLetter record with its entries (strictly routes to PENDING_APPROVAL)
    const initialStatus = "PENDING_APPROVAL";

    const newLetter = await arrivalLetterRepository.createLetter({
      arrivalDate,
      generatedDate: now,
      version: nextVersion,
      status: initialStatus,
      isUrgent,
      pdfKey: s3Key,
      letterNo: `AL-${filenameDate}-v${nextVersion}`,
      entries: arrivingPersons.map((p) => ({
        applicantType: p.applicantType,
        candidateId: p.applicantType === "CANDIDATE" ? p.id : null,
        employeeId: p.applicantType === "EMPLOYEE" ? p.id : null,
        dependantVisaImmigrationId: p.applicantType === "DEPENDANT" ? p.id : null,
        fullName: p.fullName,
        passportNumber: p.passportNumber,
        nationality: p.nationality,
        designation: p.designation,
        flightNumber: p.flightNumber,
        arrivalTime: p.arrivalTime,
        arrivalDate: p.arrivalDate,
      })),
    });

    // 6. If existing letter existed, supersede it
    if (existingLetter) {
      await arrivalLetterRepository.updateLetter(existingLetter.id, {
        status: "SUPERSEDED",
        supersededById: newLetter.id,
      });

      await arrivalLetterRepository.createAuditLog({
        arrivalLetterId: existingLetter.id,
        action: "SUPERSEDED",
        actorId: actor?.id,
        actorName: actor?.name || "System",
        actorRole: actor?.role || "SYSTEM",
        details: { supersededByLetterId: newLetter.id, newVersion: nextVersion },
      });
    }

    // 7. Log creation audit
    await arrivalLetterRepository.createAuditLog({
      arrivalLetterId: newLetter.id,
      action: existingLetter ? "UPDATED" : "GENERATED",
      actorId: actor?.id,
      actorName: actor?.name || "System",
      actorRole: actor?.role || "SYSTEM",
      details: {
        isUrgent,
        version: nextVersion,
        applicantCount: arrivingPersons.length,
      },
    });

    // 8. Notifications
    if (isUrgent) {
      await this.appNotificationService.notifyRole(Role.VISA_TEAM, {
        title: "Urgent Arrival Letter Generated",
        message: `An urgent arrival letter for ${dateFormatted} has been generated with ${arrivingPersons.length} arriving individual(s). Please review and dispatch.`,
        candidateId: arrivingPersons[0]?.id || "system",
        event: "URGENT_ARRIVAL_LETTER_GENERATED",
        redirectUrl: `/visa/team/arrival-letters`,
      });
    }

    return newLetter;
  }

  async approveArrivalLetter(
    id: string,
    actor: { id: string; name: string; role: string },
    comment?: string,
  ) {
    const letter = await arrivalLetterRepository.findLetterById(id);
    if (!letter) throw new ErrorHandler("Arrival letter not found", 404);

    if (letter.status === "SUPERSEDED" || letter.status === "CANCELLED") {
      throw new ErrorHandler(`Cannot approve a ${letter.status.toLowerCase()} letter`, 400);
    }

    const settings = await arrivalLetterRepository.getSettings();
    if (settings.approverRoleId && settings.approverRoleId !== "ALL") {
      if (actor.role !== settings.approverRoleId && actor.role !== "SUPER_ADMIN") {
        throw new ErrorHandler(
          `Only ${settings.approverRoleId} or Super Admin is authorized to approve arrival letters per system settings.`,
          403,
        );
      }
    }

    // 1. Resolve approver's signature from profile (strictly required, no fallback)
    let signatureBuffer: Buffer | null = null;
    if (actor.id) {
      try {
        signatureBuffer = await this.userSignService.getUserSignBuffer(actor.id);
      } catch (err) {
        logger.warn(`Could not get profile signature for user ${actor.id}:`, err);
      }
    }

    if (!signatureBuffer) {
      throw new ErrorHandler(
        "Please upload your signature in the Profile section first before approving.",
        400,
      );
    }

    // 2. Regenerate PDF with the signature affixed and overwrite in S3
    try {
      const settings = await arrivalLetterRepository.getSettings();
      const applicants = (letter.entries || []).map((e: any, idx: number) => ({
        no: idx + 1,
        fullName: e.fullName,
        passportNumber: e.passportNumber,
        nationality: e.nationality,
        designation: e.designation,
        flightNumber: e.flightNumber,
        arrivalTime: e.arrivalTime,
      }));
      const arrivalDateStr = this.getOrdinalDate(letter.arrivalDate);
      const letterDateStr = this.getOrdinalDate(letter.generatedDate || new Date());

      const signedPdfBuffer = await this.pdfGenerator.generatePDFBuffer({
        letterDate: letterDateStr,
        arrivalDate: arrivalDateStr,
        controllerGeneralAddress: settings.letterAddress,
        applicants,
        hrHotline: settings.hrHotline,
        gmName: settings.signatoryName,
        gmTitle: settings.signatoryTitle,
        gmPhone: settings.signatoryPhone,
        visaOpsContact: settings.visaOpsContact,
        ccLine: settings.ccLine,
        signatureBuffer,
      });

      if (letter.pdfKey) {
        await this.s3Service.uploadFile({
          key: letter.pdfKey,
          body: signedPdfBuffer,
          contentType: "application/pdf",
        });
      }
    } catch (err) {
      // Do not mark APPROVED with an unsigned PDF (no signature / signatory block) in S3.
      logger.error(`Error regenerating signed PDF for arrival letter ${id}:`, err);
      throw new ErrorHandler("Failed to affix signature to the arrival letter. Please try again.", 500);
    }

    const updated = await arrivalLetterRepository.updateLetter(id, {
      status: "APPROVED",
      approvedBy: actor.id,
      approvedByName: actor.name,
      approvedAt: new Date(),
    });

    await arrivalLetterRepository.createAuditLog({
      arrivalLetterId: id,
      action: "APPROVED",
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      details: { comment },
    });

    return updated;
  }

  /**
   * Sends the Daily Arrival Letter to DIE official email address with PDF attached,
   * and CCs internal stakeholders (Visa Head, GM - Ops, Manager HR, plus Settings → internal CC emails).
   */
  async sendArrivalLetterToDie(
    id: string,
    actor: { id: string; name: string; role: string },
    options?: { overrideTo?: string[]; overrideCc?: string[] },
  ) {
    const letter = await arrivalLetterRepository.findLetterById(id);
    if (!letter) throw new ErrorHandler("Arrival letter not found", 404);

    if (letter.status === "SUPERSEDED" || letter.status === "CANCELLED") {
      throw new ErrorHandler(`Cannot send a ${letter.status.toLowerCase()} letter`, 400);
    }

    // Only approved (signed) letters may go to DIE; SENT allows a resend of the same signed letter.
    if (letter.status !== "APPROVED" && letter.status !== "SENT") {
      throw new ErrorHandler("The arrival letter must be approved before it can be sent to DIE", 400);
    }

    const settings = await this.getSettings();

    if (actor.role !== "SYSTEM") {
      if (settings.approverRoleId && settings.approverRoleId !== "ALL") {
        if (actor.role !== settings.approverRoleId && actor.role !== "SUPER_ADMIN") {
          throw new ErrorHandler(
            `Only ${settings.approverRoleId} or Super Admin is authorized to dispatch arrival letters to DIE per system settings.`,
            403,
          );
        }
      }
    }

    // 1. Get internal CC emails for Visa Head, GM, HR Manager
    const internalCcEmails: string[] = [...(settings.internalCcEmails || [])];

    // Find users with roles: VISA_TEAM_HEAD, GM, HR_MANAGER, SENIOR_MANAGER_HR
    const targetRoles = [Role.VISA_TEAM_HEAD, Role.GM, Role.HR_MANAGER, Role.SENIOR_MANAGER_HR];
    const roleUsers = await prisma.user.findMany({
      where: {
        isDeleted: false,
        isActive: true,
        userRoles: {
          some: {
            role: {
              name: { in: targetRoles },
            },
          },
        },
      },
      select: { email: true },
    });

    for (const u of roleUsers) {
      if (u.email && !internalCcEmails.includes(u.email)) {
        internalCcEmails.push(u.email);
      }
    }

    const toEmails = options?.overrideTo || settings.dieRecipientEmails || [];
    const ccEmails = options?.overrideCc || internalCcEmails;

    if (toEmails.length === 0) {
      throw new ErrorHandler("No recipient DIE email addresses configured", 400);
    }

    // 2. Build or fetch PDF buffer
    let pdfBuffer: Buffer;
    if (letter.pdfKey) {
      try {
        const file = await this.s3Service.getFileByKey(letter.pdfKey);
        pdfBuffer = file.buffer;
      } catch {
        // Fallback: regenerate on the fly
        const applicants = (letter.entries || []).map((e: any, idx: number) => ({
          no: idx + 1,
          fullName: e.fullName,
          passportNumber: e.passportNumber,
          nationality: e.nationality,
          designation: e.designation,
          flightNumber: e.flightNumber,
          arrivalTime: e.arrivalTime,
        }));

        // Re-affix the approver's signature (and with it the signatory block) if the letter was approved
        let signatureBuffer: Buffer | null = null;
        if (letter.approvedBy) {
          try {
            signatureBuffer = await this.userSignService.getUserSignBuffer(letter.approvedBy);
          } catch (err) {
            logger.warn(`Could not get approver signature for arrival letter ${id}:`, err);
          }
        }

        pdfBuffer = await this.pdfGenerator.generatePDFBuffer({
          signatureBuffer,
          letterDate: this.getOrdinalDate(letter.generatedDate || new Date()),
          arrivalDate: this.getOrdinalDate(letter.arrivalDate),
          controllerGeneralAddress: settings.letterAddress,
          applicants,
          hrHotline: settings.hrHotline,
          gmName: settings.signatoryName,
          gmTitle: settings.signatoryTitle,
          gmPhone: settings.signatoryPhone,
          visaOpsContact: settings.visaOpsContact,
          ccLine: settings.ccLine,
        });
      }
    } else {
      throw new ErrorHandler("Letter PDF not available", 400);
    }

    const arrivalDateStr = this.getOrdinalDate(letter.arrivalDate);
    const emailContent = generateArrivalLetterDieEmail({
      arrivalDate: arrivalDateStr,
      signatoryName: settings.signatoryName,
      signatoryTitle: settings.signatoryTitle,
      signatoryPhone: settings.signatoryPhone,
    });

    const attachmentFilename = `Daily Arrival Letter - ${this.formatDateForFilename(letter.arrivalDate)}.pdf`;

    // 3. Queue Dispatch Email (processed by BullMQ email worker in QA/UAT/Production)
    await emailQueueService.queueDailyArrivalLetter({
      arrivalLetterId: id,
      to: toEmails,
      cc: ccEmails,
      subject: emailContent.subject,
      html: emailContent.html,
      text: emailContent.text,
      attachmentFilename,
      attachmentBufferBase64: pdfBuffer.toString("base64"),
    });

    // 4. Update Letter Status
    const now = new Date();
    const updated = await arrivalLetterRepository.updateLetter(id, {
      status: "SENT",
      sentAt: now,
      sentTo: toEmails,
      sentCc: ccEmails,
      sentBy: actor.name,
    });

    await arrivalLetterRepository.createAuditLog({
      arrivalLetterId: id,
      action: letter.status === "SENT" ? "RESENT" : "SENT",
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      details: {
        to: toEmails,
        cc: ccEmails,
        attachmentFilename,
      },
    });

    return updated;
  }

  /** Resolves division/subdivision and display name for arrival notifications across scopes. */
  private async resolveArrivalNotificationContext(
    id: string,
    scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
  ): Promise<{
    candidateId: string;
    displayName: string;
    divisionCode?: string;
    subdivisionCode?: string;
  }> {
    if (scope === "CANDIDATE") {
      const candidate = await prisma.candidate.findUnique({
        where: { id },
        select: { fullName: true, divisionCode: true, subdivisionCode: true },
      });
      return {
        candidateId: id,
        displayName: candidate?.fullName || "Candidate",
        divisionCode: candidate?.divisionCode ?? undefined,
        subdivisionCode: candidate?.subdivisionCode ?? undefined,
      };
    }

    if (scope === "EMPLOYEE") {
      const employee = await prisma.employee.findUnique({
        where: { id },
        select: { fullName: true, divisionCode: true, subdivisionCode: true },
      });
      return {
        candidateId: id,
        displayName: employee?.fullName || "Employee",
        divisionCode: employee?.divisionCode ?? undefined,
        subdivisionCode: employee?.subdivisionCode ?? undefined,
      };
    }

    const dep = await prisma.employeeVisaImmigration.findUnique({
      where: { id },
      select: {
        passportFullName: true,
        employee: {
          select: {
            id: true,
            fullName: true,
            divisionCode: true,
            subdivisionCode: true,
          },
        },
      },
    });
    const displayName = dep
      ? dep.employee?.fullName
        ? `${dep.passportFullName} (Dependant of ${dep.employee.fullName})`
        : dep.passportFullName
      : "Dependant";

    return {
      candidateId: dep?.employee?.id ?? id,
      displayName,
      divisionCode: dep?.employee?.divisionCode ?? undefined,
      subdivisionCode: dep?.employee?.subdivisionCode ?? undefined,
    };
  }

  async markPersonArrived(
    id: string,
    scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
    actor: { id: string; name: string; role: string },
    arrivalDateTime?: string | Date,
  ) {
    const updated = await arrivalLetterRepository.markPersonArrived(
      id,
      scope,
      actor.name,
      arrivalDateTime,
    );

    // For Expatriates: Health check date is captured as Onboarding Date & official Date of Joining (DOJ)
    try {
      if (scope === "CANDIDATE") {
        const candidate = await prisma.candidate.findUnique({
          where: { id },
          include: { visaImmigration: true },
        });
        if (candidate && (candidate.isExpat || (candidate.visaImmigration && candidate.visaImmigration.length > 0))) {
          const selfVi = candidate.visaImmigration?.find(
            (v) => v.relationWithCandidate === "SELF" || v.relationWithCandidate == null,
          ) ?? candidate.visaImmigration?.[0];
          const hcDate = selfVi?.healthCheckAppointment;
          if (hcDate) {
            await prisma.candidate.update({
              where: { id },
              data: { joiningDate: hcDate },
            });
            logger.info(
              `Expatriate candidate ${candidate.fullName} DOJ set to health check date: ${new Date(hcDate).toISOString()}`,
            );
          }
        }
      } else if (scope === "EMPLOYEE") {
        const employee = await prisma.employee.findUnique({ where: { id } });
        if (employee && employee.isExpat) {
          const empVi = await prisma.employeeVisaImmigration.findFirst({
            where: { employeeId: id, relationWithCandidate: "SELF" },
          });
          const hcDate = empVi?.healthCheckAppointment;
          if (hcDate) {
            await prisma.employee.update({
              where: { id },
              data: { joiningDate: hcDate },
            });
            logger.info(
              `Expatriate employee ${employee.fullName} DOJ set to health check date: ${new Date(hcDate).toISOString()}`,
            );
          }
        }
      }
    } catch (err) {
      logger.error(`Error auto-setting Expat DOJ on arrival for ${id}:`, err);
    }

    // Notify HRBP for arrival confirmation/approval
    try {
      const ctx = await this.resolveArrivalNotificationContext(id, scope);
      const subjectLabel = scope === "DEPENDANT" ? "Dependant" : scope === "CANDIDATE" ? "Candidate" : "Employee";
      await this.appNotificationService.notifyRole(Role.HRBP, {
        title: `${subjectLabel} Arrival Recorded`,
        message: `${subjectLabel} arrival marked by Division ER for ${ctx.displayName}. Pending HRBP confirmation.`,
        candidateId: ctx.candidateId,
        candidateName: ctx.displayName,
        divisionCode: ctx.divisionCode,
        subdivisionCode: ctx.subdivisionCode,
        event: "HRBP_ARRIVAL_CONFIRMATION_REQUIRED",
        redirectUrl: `/hrbp/arrivals`,
      });
    } catch (err) {
      logger.warn(`Could not send HRBP arrival notification:`, err);
    }

    logger.info(`Person ${id} (${scope}) marked as ARRIVED by ${actor.name}`);
    return { success: true, updated };
  }

  async getHrbpArrivals(search?: string, status?: string) {
    return arrivalLetterRepository.getHrbpArrivals(search, status);
  }

  async confirmHrbpArrival(
    id: string,
    scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT" = "CANDIDATE",
    actor: { id: string; name: string; role?: string; email?: string | null },
  ) {
    const updated = await arrivalLetterRepository.confirmHrbpArrival(id, scope);

    // Audit trail logging
    try {
      await logAudit({
        action: "HRBP_ARRIVAL_CONFIRMED",
        entity: scope === "CANDIDATE" ? "Candidate" : scope === "EMPLOYEE" ? "Employee" : "EmployeeVisaImmigration",
        entityId: id,
        after: {
          hrbpConfirmed: true,
          confirmedAt: new Date(),
          actorName: actor.name,
        },
        context: {
          userId: actor.id,
          userEmail: actor.email,
          role: actor.role || Role.HRBP,
        },
      });
    } catch (auditErr) {
      logger.warn(`Failed to log HRBP confirmation audit:`, auditErr);
    }

    logger.info(`HRBP ${actor.name} CONFIRMED arrival for person ${id} (${scope})`);
    return { success: true, updated, message: "Arrival confirmed successfully" };
  }

  async rejectHrbpArrival(
    id: string,
    reason: string,
    scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT" = "CANDIDATE",
    actor: { id: string; name: string; role?: string; email?: string | null },
  ) {
    if (!reason || !reason.trim()) {
      throw new ErrorHandler("Rejection reason is mandatory", 400);
    }
    const updated = await arrivalLetterRepository.rejectHrbpArrival(id, reason.trim(), scope);

    // Audit trail logging
    try {
      await logAudit({
        action: "HRBP_ARRIVAL_REJECTED",
        entity: scope === "CANDIDATE" ? "Candidate" : scope === "EMPLOYEE" ? "Employee" : "EmployeeVisaImmigration",
        entityId: id,
        after: {
          hrbpConfirmed: false,
          rejectionReason: reason.trim(),
          rejectedAt: new Date(),
          actorName: actor.name,
        },
        context: {
          userId: actor.id,
          userEmail: actor.email,
          role: actor.role || Role.HRBP,
        },
      });
    } catch (auditErr) {
      logger.warn(`Failed to log HRBP rejection audit:`, auditErr);
    }

    const ctx = await this.resolveArrivalNotificationContext(id, scope);
    const subjectLabel = scope === "DEPENDANT" ? "Dependant" : scope === "CANDIDATE" ? "Candidate" : "Employee";

    // Notify Division ER
    try {
      await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
        title: `${subjectLabel} Arrival Rejected by HRBP`,
        message: `Arrival for ${ctx.displayName} was rejected by HRBP (${actor.name}). Reason: ${reason.trim()}`,
        candidateId: ctx.candidateId,
        candidateName: ctx.displayName,
        divisionCode: ctx.divisionCode,
        subdivisionCode: ctx.subdivisionCode,
        event: "HRBP_ARRIVAL_REJECTED",
        redirectUrl: `/division-er/le-arrival-hcu`,
      });
    } catch (err) {
      logger.warn(`Could not send Division ER notification:`, err);
    }

    // Notify Visa Team
    try {
      await this.appNotificationService.notifyRole(Role.VISA_TEAM, {
        title: `${subjectLabel} Arrival Rejected by HRBP`,
        message: `Arrival for ${ctx.displayName} was rejected by HRBP (${actor.name}). Reason: ${reason.trim()}`,
        candidateId: ctx.candidateId,
        candidateName: ctx.displayName,
        event: "HRBP_ARRIVAL_REJECTED",
        redirectUrl: `/visa/team/arrival-letters`,
      });
      await this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
        title: `${subjectLabel} Arrival Rejected by HRBP`,
        message: `Arrival for ${ctx.displayName} was rejected by HRBP (${actor.name}). Reason: ${reason.trim()}`,
        candidateId: ctx.candidateId,
        candidateName: ctx.displayName,
        event: "HRBP_ARRIVAL_REJECTED",
        redirectUrl: `/visa/team/arrival-letters`,
      });
    } catch (err) {
      logger.warn(`Could not send Visa Team notification:`, err);
    }

    logger.info(`HRBP ${actor.name} REJECTED arrival for person ${id} (${scope}). Reason: ${reason.trim()}`);
    return { success: true, updated, message: "Arrival rejected and reopened for Division ER" };
  }
}

export const arrivalLetterService = new ArrivalLetterService();
