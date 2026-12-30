import { format } from "date-fns";
import { PassportValidityRepository } from "../repository/passportValidity.repository";
import { ConfigRepository } from "../../config/repository/config.repository";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { UserRepository } from "../../user/repositories/user.repository";
import { Role } from "../../../config/roles";
import {
  passportValidityDeadline,
  requiredPassportValidityMonths,
  visaPeriodYears,
} from "../utils/passportValidity";

/** Weeks before the passport stops meeting the required validity (same as the visa reminder). */
export const PASSPORT_REMINDER_WEEKS = [6, 4] as const;

const DAY_MS = 24 * 60 * 60 * 1000;
const dayStart = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

export type PassportValidityReminder = {
  employeeId: string;
  employeeName: string;
  subdivisionCode: string | null;
  passportNumber: string;
  passportExpiryDate: Date;
  requiredMonths: number;
  weeksRemaining: number;
};

export class PassportValidityReminderService {
  private repository = new PassportValidityRepository();
  private configRepository = new ConfigRepository();
  private divisionsRepository = new DivisionsRepository();
  private userRepository = new UserRepository();

  /**
   * Employees whose passport will stop meeting the required validity for
   * their visa length exactly 6 or 4 weeks from `now`.
   */
  async getDueReminders(now: Date = new Date()): Promise<PassportValidityReminder[]> {
    const today = dayStart(now);
    const rules = await this.configRepository.getPassportValidityRules();
    const rows = await this.repository.findActiveExpatPassports(today);
    const due: PassportValidityReminder[] = [];

    for (const r of rows) {
      if (!r.passportDateExpiry) continue;
      const requiredMonths = requiredPassportValidityMonths(rules, visaPeriodYears(r));
      const deadline = dayStart(passportValidityDeadline(r.passportDateExpiry, requiredMonths));
      const daysLeft = Math.round((deadline.getTime() - today.getTime()) / DAY_MS);
      const weeks = PASSPORT_REMINDER_WEEKS.find((w) => w * 7 === daysLeft);
      if (!weeks) continue;
      due.push({
        employeeId: r.employee.id,
        employeeName: r.employee.fullName,
        subdivisionCode: r.employee.subdivisionCode,
        passportNumber: r.passportNumber,
        passportExpiryDate: r.passportDateExpiry,
        requiredMonths,
        weeksRemaining: weeks,
      });
    }
    return due;
  }

  /** Division ER, Division Head, HRBP, HRBP Head of the subdivision + Visa Team / Visa Team Head. */
  async getRecipients(subdivisionCode: string | null, visaTeamEmails: string[]): Promise<string[]> {
    const emails = [...visaTeamEmails];
    if (subdivisionCode) {
      const sub = await this.divisionsRepository.getAllSubdivisionEmailsByLobCode(subdivisionCode);
      if (sub) {
        emails.push(
          ...[sub.divisionErEmail, sub.divisionHeadEmail, sub.hrbpEmail, sub.hrbpHeadEmail].filter(
            (e): e is string => Boolean(e),
          ),
        );
      }
    }
    return [...new Set(emails)];
  }

  async getVisaTeamEmails(): Promise<string[]> {
    const users = await this.userRepository.findActiveContactsByRoles([
      Role.VISA_TEAM,
      Role.VISA_TEAM_HEAD,
    ]);
    return users.map((u) => u.email).filter((e): e is string => Boolean(e));
  }

  static formatDate(d: Date) {
    return format(d, "dd/MM/yyyy");
  }
}
