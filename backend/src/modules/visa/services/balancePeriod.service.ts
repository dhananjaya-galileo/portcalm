import * as path from "path";
import * as fs from "fs";
import { addMonths } from "date-fns";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { BalancePeriodRepository } from "../repository/balancePeriod.repository";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { UserRepository } from "../../user/repositories/user.repository";
import { S3Service } from "../../../services/s3.service";
import { DocumentService } from "../../templateEngine/services/document.service";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { Role } from "../../../config/roles";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import { buildDateParts } from "../../../utils/date";
import {
  BALANCE_PERIOD_REMINDERS,
  BALANCE_PERIOD_UPCOMING_MONTHS,
  BalancePeriodReminderKey,
  formatValidityPeriod,
  isBalancePeriodEmployeeActive,
} from "../utils/balancePeriod";
import { colomboDay, isSameDay } from "../utils/visaPenaltyRules";
import { VisaPenaltyService } from "./visaPenalty.service";
import {
  ListBalancePeriodQuery,
  SetBalancePeriodPassportSubmissionInput,
  UploadBalancePeriodStampInput,
} from "../validators/balancePeriod.schema";

const DAY_MS = 24 * 60 * 60 * 1000;

const formatDay = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Colombo" });

/** A balance period reminder that is due today: who it is for and who gets it. */
export interface BalancePeriodReminder {
  visaImmigrationId: string;
  reminder: BalancePeriodReminderKey;
  timeRemaining: string;
  rvExpiryDate: Date;
  employeeId: string;
  employeeName: string;
  holderName: string;
  relation: string;
  emails: string[];
  userIds: string[];
}

/**
 * Balance Period page (Visa Team / Visa Team Head): employees and dependants
 * whose balance period is still to be stamped, the passport acknowledgement,
 * the stamp upload, and the restamping reminders. The DIE submission date and
 * its penalty are handled by VisaPenaltyService.
 */
export class BalancePeriodService {
  private repository = new BalancePeriodRepository();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();
  private divisionsRepository = new DivisionsRepository();
  private userRepository = new UserRepository();
  private s3Service = new S3Service();
  private visaPenaltyService = new VisaPenaltyService();

  async getPending(query: ListBalancePeriodQuery) {
    // Upcoming: RVs expiring within the next 3 months (Sri Lanka days), overdue included
    const upcomingUntil = addMonths(colomboDay(new Date()), BALANCE_PERIOD_UPCOMING_MONTHS);
    upcomingUntil.setTime(upcomingUntil.getTime() + DAY_MS);

    const [{ items, totalCount, holderCounts, viewCounts }, orgUnits] = await Promise.all([
      this.repository.findPendingPaginated({ ...query, upcomingUntil }),
      this.repository.findPendingOrgUnits(),
    ]);

    const people = items.map((i) => ({
      visaImmigrationId: i.id,
      employeeId: i.employeeId,
      isSelf: i.relationWithCandidate === "SELF",
    }));
    const [{ divisionMap, subdivisionMap }, documents] = await Promise.all([
      getDivisionAndSubdivisionNameMaps(
        [...orgUnits.map((o) => o.divisionCode), ...items.map((i) => i.employee.divisionCode)],
        [...orgUnits.map((o) => o.subdivisionCode), ...items.map((i) => i.employee.subdivisionCode)],
      ),
      this.repository.findLatestDocuments(people),
    ]);

    const divisionCodes = [...new Set(orgUnits.map((o) => o.divisionCode))];
    const subdivisions = new Map<string, string>();
    for (const o of orgUnits) {
      if (o.subdivisionCode) subdivisions.set(o.subdivisionCode, o.divisionCode);
    }

    return {
      items: items.map(({ id, employeeId, visaPenalties, previousResidenceVisas, ...vi }) => {
        // Stamped: the stamp is now the current RV and the 6-month RV is archived
        const archived = vi.balancePeriodStatus === "STAMPED" ? previousResidenceVisas[0] : undefined;
        const sixMonthExpiry = archived?.expiryDate ?? vi.residenceVisaExpiryDate;
        // A penalty from an earlier year's balance period isn't this one's
        const latest = visaPenalties[0];
        const penalty =
          latest?.visaExpiryDate && sixMonthExpiry && isSameDay(latest.visaExpiryDate, sixMonthExpiry)
            ? latest
            : null;
        const isSelf = vi.relationWithCandidate === "SELF";
        const own = documents.filter((d) =>
          isSelf ? d.employeeId === employeeId && d.visaImmigrationId === null : d.visaImmigrationId === id,
        );
        // The acknowledgement is regenerated when the date changes; the date is
        // cleared for the next visa year, so without it an older one isn't shown
        const passportAck = vi.balancePeriodPassportSubmissionDate
          ? own.find((d) => d.documentType === DOCUMENT_TYPES.BALANCE_PERIOD_PASSPORT_ACK)
          : undefined;
        return {
          ...vi,
          visaImmigrationId: id,
          penalty,
          passportAcknowledgementFileKey: passportAck?.fileKey ?? null,
          sixMonthRv: archived
            ? { visaNumber: archived.visaNumber, issuedDate: archived.issuedDate, expiryDate: archived.expiryDate }
            : null,
          stampFileKey: archived?.documents[0]?.fileKey ?? null,
          divisionName: divisionMap[vi.employee.divisionCode] ?? null,
          subdivisionName: vi.employee.subdivisionCode
            ? (subdivisionMap[vi.employee.subdivisionCode] ?? null)
            : null,
        };
      }),
      holderCounts,
      viewCounts,
      filterOptions: {
        divisions: divisionCodes
          .map((code) => ({ code, name: divisionMap[code] ?? code }))
          .sort((a, b) => a.name.localeCompare(b.name)),
        subdivisions: [...subdivisions.entries()]
          .map(([code, divisionCode]) => ({ code, name: subdivisionMap[code] ?? code, divisionCode }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      },
      pagination: {
        page: query.page,
        limit: query.limit,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / query.limit)),
      },
    };
  }

  private async getPendingPerson(visaImmigrationId: string) {
    const vi = await this.repository.findForBalancePeriod(visaImmigrationId);
    if (!vi) throw new ErrorHandler("Visa immigration record not found", 404);
    if (!isBalancePeriodEmployeeActive(vi.employee)) {
      throw new ErrorHandler("This employee is no longer active.", 400);
    }
    if (vi.balancePeriodStatus !== "REQUIRED") {
      throw new ErrorHandler("The balance period is not pending for this person.", 400);
    }
    return vi;
  }

  /**
   * Record when the passport was handed over for the balance period and
   * generate the passport acknowledgement (same format as the RV one, dated
   * the submission date). Both can be redone until the DIE submission date is
   * saved, which the penalty is worked out from.
   */
  async setPassportSubmissionDate(visaImmigrationId: string, input: SetBalancePeriodPassportSubmissionInput) {
    const vi = await this.getPendingPerson(visaImmigrationId);
    if (vi.balancePeriodDieSubmissionDate) {
      throw new ErrorHandler(
        "The DIE submission date is already saved, so the passport submission date can no longer be changed.",
        409,
      );
    }

    const submissionDate = input.balancePeriodPassportSubmissionDate;
    const isSelf = vi.relationWithCandidate === "SELF";
    const dateParts = buildDateParts(submissionDate);
    // Same fields the RV acknowledgement uses for an employee / a dependant
    const buffer = await DocumentService.generatePdf(
      path.resolve(__dirname, "../templates/Passport_Acknowledgement.docx"),
      {
        id: dateParts.day,
        id_suffix: dateParts.suffix,
        id_my: dateParts.monthyear,
        full_name: (isSelf ? vi.employee.fullName : vi.passportFullName) || "",
        passport_no: (isSelf ? vi.employee.nicOrPassport : vi.passportNumber) || "",
        nationality: (isSelf ? vi.employee.nationality : vi.passportNationality) || "",
      },
    );
    const fileKey = this.s3Service.generateEntityKey(
      isSelf ? "employees" : "visa-immigration",
      isSelf ? vi.employeeId : vi.id,
      DOCUMENT_TYPES.BALANCE_PERIOD_PASSPORT_ACK,
    );
    await this.s3Service.uploadFile({ key: fileKey, body: buffer, contentType: "application/pdf" });

    const saved = await this.repository.setPassportSubmissionDate(visaImmigrationId, submissionDate);
    if (!saved) {
      throw new ErrorHandler("The balance period changed in the meantime. Please refresh and try again.", 409);
    }
    await this.employeeMasterDataRepository.addEmployeeDocument(
      vi.employeeId,
      {
        documentType: DOCUMENT_TYPES.BALANCE_PERIOD_PASSPORT_ACK,
        fileName: `${DOCUMENT_TYPES.BALANCE_PERIOD_PASSPORT_ACK}.pdf`,
        fileKey,
        fileSize: buffer.length,
        mimeType: "application/pdf",
        contractEndDate: vi.employee.contractEndDate,
      },
      isSelf ? undefined : vi.id,
    );

    // The passport submission: check the balance period penalty now, again on
    // every change of the date until the DIE submission date is saved
    const { penalty } = await this.visaPenaltyService.evaluateAtPassportSubmission(visaImmigrationId, true);

    return { id: visaImmigrationId, balancePeriodPassportSubmissionDate: submissionDate, fileKey, penalty };
  }

  /**
   * Upload the balance period stamp. The 6-month RV goes to the RV history,
   * the stamp becomes the current RV and the balance period is STAMPED (it
   * leaves the page). Only after the passport went to DIE for it.
   */
  async uploadStamp(
    visaImmigrationId: string,
    file: Express.Multer.File | undefined,
    input: UploadBalancePeriodStampInput,
  ) {
    try {
      if (!file) throw new ErrorHandler("Upload the balance period stamp.", 400);
      const vi = await this.getPendingPerson(visaImmigrationId);
      const { residenceVisaNumber: currentNumber, residenceVisaIssuedDate: currentIssued, residenceVisaExpiryDate: currentExpiry } = vi;
      if (!currentNumber || !currentIssued || !currentExpiry) {
        throw new ErrorHandler("This person's current RV details are incomplete, so the balance period can't be stamped.", 400);
      }
      if (!vi.balancePeriodDieSubmissionDate) {
        throw new ErrorHandler("Enter the DIE submission date first.", 400);
      }
      const { residenceVisaIssuedDate: issued, residenceVisaExpiryDate: expiry } = input;
      if (colomboDay(issued) < colomboDay(vi.balancePeriodDieSubmissionDate)) {
        throw new ErrorHandler(
          `The issue date cannot be before the DIE submission date (${formatDay(vi.balancePeriodDieSubmissionDate)}).`,
          400,
        );
      }
      if (colomboDay(expiry) <= colomboDay(currentExpiry)) {
        throw new ErrorHandler(
          `The expiry date must be after the current RV's expiry (${formatDay(currentExpiry)}).`,
          400,
        );
      }
      const visaNumber = input.residenceVisaNumber ?? currentNumber;
      if (visaNumber !== currentNumber && (await this.repository.isResidenceVisaNumberTaken(visaNumber, vi.id))) {
        throw new ErrorHandler("This RV number is already recorded for another person.", 409);
      }

      const isSelf = vi.relationWithCandidate === "SELF";
      const fileKey = this.s3Service.generateEntityKey(
        isSelf ? "employees" : "visa-immigration",
        isSelf ? vi.employeeId : vi.id,
        DOCUMENT_TYPES.BALANCE_PERIOD_RV_STAMP,
        undefined,
        (path.extname(file.originalname).replace(".", "") || "pdf").toLowerCase(),
      );
      await this.s3Service.uploadFile({ key: fileKey, body: fs.readFileSync(file.path), contentType: file.mimetype });

      const extension = path.extname(file.originalname).toLowerCase() || ".pdf";
      const stamped = await this.repository.stampBalancePeriod(
        {
          id: vi.id,
          employeeId: vi.employeeId,
          isSelf,
          residenceVisaNumber: currentNumber,
          residenceVisaIssuedDate: currentIssued,
          residenceVisaExpiryDate: currentExpiry,
          residenceVisaPaymentDate: vi.residenceVisaPaymentDate,
          residenceVisaApplicationType: vi.residenceVisaApplicationType,
          residenceVisaValidityPeriod: vi.residenceVisaValidityPeriod,
          passportNumber: vi.passportNumber,
          passportDateIssued: vi.passportDateIssued,
          passportDateExpiry: vi.passportDateExpiry,
          passportPlaceIssued: vi.passportPlaceIssued,
        },
        {
          residenceVisaNumber: visaNumber,
          residenceVisaIssuedDate: issued,
          residenceVisaExpiryDate: expiry,
          validityPeriod: formatValidityPeriod(issued, expiry),
        },
        {
          fileName: `${DOCUMENT_TYPES.BALANCE_PERIOD_RV_STAMP}${extension}`,
          fileKey,
          fileSize: file.size,
          mimeType: file.mimetype,
          contractEndDate: vi.employee.contractEndDate,
        },
      );
      if (!stamped) {
        throw new ErrorHandler("The balance period changed in the meantime. Please refresh and try again.", 409);
      }

      return {
        id: visaImmigrationId,
        balancePeriodStatus: "STAMPED" as const,
        residenceVisaNumber: visaNumber,
        residenceVisaIssuedDate: issued,
        residenceVisaExpiryDate: expiry,
        fileKey,
      };
    } finally {
      if (file?.path && fs.existsSync(file.path)) fs.unlinkSync(file.path);
    }
  }

  /**
   * Balance period reminders due on `today` (Sri Lanka day): people still
   * waiting for the balance period whose 6-month RV expires in exactly 3
   * months, 6 weeks or 4 weeks, and whose passport hasn't gone to DIE yet.
   * Only works out who gets what — sending is the job's.
   * Recipients: the subdivision's Division ER, Division Head, HRBP and HRBP
   * Head, the Visa Team and Visa Team Head, and the employee.
   */
  async getDueReminders(today: Date = new Date()): Promise<BalancePeriodReminder[]> {
    const day = colomboDay(today);
    const targets = BALANCE_PERIOD_REMINDERS.map((r) => ({
      ...r,
      date: "months" in r ? addMonths(day, r.months) : new Date(day.getTime() + r.days * DAY_MS),
    }));
    const from = new Date(Math.min(...targets.map((t) => t.date.getTime())));
    const to = new Date(Math.max(...targets.map((t) => t.date.getTime())) + DAY_MS);

    const candidates = await this.repository.findReminderCandidates(from, to);
    if (candidates.length === 0) return [];

    const visaTeam = await this.userRepository.findActiveContactsByRoles([Role.VISA_TEAM, Role.VISA_TEAM_HEAD]);
    const employeeEmails = [...new Set(candidates.map((c) => c.employee.email).filter((e): e is string => !!e))];
    const employeeUsers = await this.userRepository.findByEmailsAndRoles(employeeEmails, [Role.EMPLOYEE]);
    const subdivisionContacts = new Map<string, { id: string; email: string }[]>();

    const reminders: BalancePeriodReminder[] = [];
    for (const c of candidates) {
      if (!c.residenceVisaExpiryDate) continue;
      const target = targets.find((t) => isSameDay(t.date, c.residenceVisaExpiryDate!));
      if (!target) continue;

      const code = c.employee.subdivisionCode;
      if (code && !subdivisionContacts.has(code)) {
        subdivisionContacts.set(code, await this.divisionsRepository.getSubdivisionContactsByLobCode(code));
      }
      const division = code ? (subdivisionContacts.get(code) ?? []) : [];
      const employeeUser = employeeUsers.find(
        (u) => u.email && c.employee.email && u.email.toLowerCase() === c.employee.email.toLowerCase(),
      );

      reminders.push({
        visaImmigrationId: c.id,
        reminder: target.key,
        timeRemaining: target.label,
        rvExpiryDate: c.residenceVisaExpiryDate,
        employeeId: c.employee.id,
        employeeName: c.employee.fullName,
        holderName: c.passportFullName,
        relation: c.relationWithCandidate ?? "DEPENDANT",
        emails: [
          ...new Set(
            [...division.map((u) => u.email), ...visaTeam.map((u) => u.email), c.employee.email].filter(
              (e): e is string => !!e,
            ),
          ),
        ],
        userIds: [
          ...new Set([...division.map((u) => u.id), ...visaTeam.map((u) => u.id), ...(employeeUser ? [employeeUser.id] : [])]),
        ],
      });
    }
    return reminders;
  }
}
