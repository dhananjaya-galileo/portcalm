import { prisma } from "../../../lib/prisma";
import {
  ArrivalLetterStatusType,
  ArrivalApplicantTypeEnum,
  ArrivalStatusEnum,
  ArrivingPersonInfo,
} from "../types/arrivalLetter.types";

/**
 * Arrival time as printed on the letter (client sample: "8:45:00 PM").
 * Accepts "HH:mm" / "HH:mm:ss" from the time picker; any other stored text is shown as-is.
 */
const formatArrivalTime = (raw: string | null): string => {
  const value = (raw || "").trim();
  if (!value) return "-";
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!m) return value;
  const h24 = Number(m[1]);
  if (h24 > 23) return value;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${m[2]}:${m[3] ?? "00"} ${h24 < 12 ? "AM" : "PM"}`;
};

export class ArrivalLetterRepository {
  /**
   * Helper to get start and end of day in UTC for a YYYY-MM-DD or Date object
   */
  public getDateRange(date: Date | string): { start: Date; end: Date } {
    const d = typeof date === "string" ? new Date(date) : new Date(date);
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth();
    const day = d.getUTCDate();

    const start = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
    const end = new Date(Date.UTC(year, month, day, 23, 59, 59, 999));
    return { start, end };
  }

  async getSettings() {
    let setting = await (prisma as any).arrivalLetterSetting.findFirst();
    if (!setting) {
      setting = await (prisma as any).arrivalLetterSetting.create({
        data: {
          dieRecipientEmails: [
            "controller@immigration.gov.lk",
            "dcports@immigration.gov.lk",
            "aoports@immigration.gov.lk",
            "hoports@immigration.gov.lk",
          ],
          internalCcEmails: [],
          dailyCutoffTime: "17:00",
          leadDaysForGeneration: 3,
          leExpiringWarningDays: 7,
          letterAddress:
            "The Controller General\nDepartment of Immigration and Emigration\nSuhurupaya,\nBattaramulla.",
          signatoryName: "Yudesh Gunaratne",
          signatoryTitle: "General Manager - Operations",
          signatoryPhone: "077-1939733",
          hrHotline: "077-0727152",
          visaOpsContact:
            "Mr. Gehan Wijesinghe, Assistant Manager - Visa Operations, at 077-0666856",
          ccLine:
            "Cc: Chief Immigration Officer, Bandaranaike International Airport, Katunayake.",
        },
      });
    }
    return setting;
  }

  async updateSettings(data: any) {
    const existing = await this.getSettings();
    return (prisma as any).arrivalLetterSetting.update({
      where: { id: existing.id },
      data,
    });
  }

  async findActiveLetterForDate(arrivalDate: Date | string) {
    const { start, end } = this.getDateRange(arrivalDate);
    return (prisma as any).arrivalLetter.findFirst({
      where: {
        arrivalDate: { gte: start, lte: end },
        status: { notIn: ["SUPERSEDED", "CANCELLED"] },
      },
      include: {
        entries: true,
      },
      orderBy: { version: "desc" },
    });
  }

  /** Highest version ever issued for an arrival date (any status, incl. cancelled / superseded); 0 if none. */
  async findLatestVersionForDate(arrivalDate: Date | string): Promise<number> {
    const { start, end } = this.getDateRange(arrivalDate);
    const latest = await (prisma as any).arrivalLetter.findFirst({
      where: { arrivalDate: { gte: start, lte: end } },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    return latest?.version ?? 0;
  }

  /** Approved, not yet sent letters for arrival dates on or after the given day. */
  async findApprovedLettersFromDate(fromDay: Date) {
    return (prisma as any).arrivalLetter.findMany({
      where: {
        arrivalDate: { gte: fromDay },
        status: "APPROVED",
      },
      orderBy: { arrivalDate: "asc" },
    });
  }

  /**
   * Active (not superseded / cancelled) letters for arrival dates on or after the given day
   * that list the given person.
   */
  async findActiveLettersForPerson(
    person: { scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT"; id: string },
    fromDay: Date,
  ) {
    const entryFilter =
      person.scope === "CANDIDATE"
        ? { candidateId: person.id }
        : person.scope === "EMPLOYEE"
          ? { employeeId: person.id }
          : { dependantVisaImmigrationId: person.id };

    return (prisma as any).arrivalLetter.findMany({
      where: {
        arrivalDate: { gte: fromDay },
        status: { notIn: ["SUPERSEDED", "CANCELLED"] },
        entries: { some: entryFilter },
      },
      select: { id: true, arrivalDate: true, status: true, version: true },
    });
  }

  async findLetterById(id: string) {
    return (prisma as any).arrivalLetter.findUnique({
      where: { id },
      include: {
        entries: true,
        auditLogs: {
          orderBy: { createdAt: "desc" },
        },
      },
    });
  }

  async listLetters(params: {
    page?: number;
    limit?: number;
    startDate?: string;
    endDate?: string;
    status?: string;
    search?: string;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.max(1, Math.min(100, params.limit || 10));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.status && params.status !== "ALL") {
      where.status = params.status;
    }

    if (params.startDate || params.endDate) {
      where.arrivalDate = {};
      if (params.startDate) {
        where.arrivalDate.gte = this.getDateRange(params.startDate).start;
      }
      if (params.endDate) {
        where.arrivalDate.lte = this.getDateRange(params.endDate).end;
      }
    }

    if (params.search) {
      where.OR = [
        { letterNo: { contains: params.search, mode: "insensitive" } },
        {
          entries: {
            some: {
              OR: [
                { fullName: { contains: params.search, mode: "insensitive" } },
                { passportNumber: { contains: params.search, mode: "insensitive" } },
                { flightNumber: { contains: params.search, mode: "insensitive" } },
              ],
            },
          },
        },
      ];
    }

    const [total, items] = await Promise.all([
      (prisma as any).arrivalLetter.count({ where }),
      (prisma as any).arrivalLetter.findMany({
        where,
        include: {
          entries: true,
        },
        orderBy: { arrivalDate: "desc" },
        skip,
        take: limit,
      }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async createLetter(data: {
    arrivalDate: Date;
    generatedDate?: Date;
    version?: number;
    status?: ArrivalLetterStatusType;
    isUrgent?: boolean;
    pdfKey?: string;
    letterNo?: string;
    entries: Array<{
      applicantType: ArrivalApplicantTypeEnum;
      candidateId?: string | null;
      employeeId?: string | null;
      dependantVisaImmigrationId?: string | null;
      fullName: string;
      passportNumber: string;
      nationality: string;
      designation: string;
      flightNumber?: string | null;
      arrivalTime?: string | null;
      arrivalDate: Date;
    }>;
  }) {
    const { entries, ...letterData } = data;
    return (prisma as any).arrivalLetter.create({
      data: {
        ...letterData,
        entries: {
          create: entries,
        },
      },
      include: {
        entries: true,
      },
    });
  }

  async updateLetter(
    id: string,
    data: {
      status?: ArrivalLetterStatusType;
      pdfKey?: string;
      approvedBy?: string;
      approvedByName?: string;
      approvedAt?: Date;
      sentAt?: Date;
      sentTo?: string[];
      sentCc?: string[];
      sentBy?: string;
      supersededById?: string;
    },
  ) {
    return (prisma as any).arrivalLetter.update({
      where: { id },
      data,
      include: {
        entries: true,
      },
    });
  }

  async createAuditLog(data: {
    arrivalLetterId: string;
    action: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
    details?: any;
  }) {
    return (prisma as any).arrivalLetterAuditLog.create({
      data,
    });
  }

  /**
   * Find all arriving candidates, employees, and dependants for a given arrival date
   */
  async findArrivingPersonsForDate(arrivalDate: Date | string): Promise<ArrivingPersonInfo[]> {
    const { start, end } = this.getDateRange(arrivalDate);
    const results: ArrivingPersonInfo[] = [];

    // Only arrival details the Division Head has approved (null = rows predating the approval step).
    // Details still pending approval or rejected must not appear on a letter to DIE.
    const flightApproved = {
      OR: [{ flightApprovalStatus: "APPROVED" }, { flightApprovalStatus: null }],
    };

    // 1. Candidates
    const candidates = await prisma.candidate.findMany({
      where: {
        isDeleted: false,
        AND: [
          {
            // The arrival date entered by the Division ER wins; the visa record's expected
            // arrival date is only a fallback when none has been entered (matches effectiveArrival below).
            OR: [
              { arrivalDateTime: { gte: start, lte: end } },
              {
                arrivalDateTime: null,
                visaImmigration: {
                  some: {
                    relationWithCandidate: "SELF",
                    arrivalDateToSriLanka: { gte: start, lte: end },
                  },
                },
              },
            ],
          },
          flightApproved,
        ],
      },
      include: {
        designation: true,
        visaImmigration: true,
      },
    });

    for (const c of candidates) {
      const selfVi = c.visaImmigration?.find(
        (vi) => vi.relationWithCandidate === "SELF" || vi.relationWithCandidate == null,
      );
      const effectiveArrival = c.arrivalDateTime || selfVi?.arrivalDateToSriLanka || start;
      // Only the time actually entered; the arrival date is date-only, so deriving a time from it is wrong.
      const arrivalTime = formatArrivalTime(((c as any).arrivalTime || (selfVi as any)?.arrivalTime) ?? null);

      results.push({
        id: c.id,
        applicantType: "CANDIDATE",
        fullName: c.fullName || c.nameWithInitials || "Candidate",
        passportNumber: c.nicOrPassport || "-",
        nationality: (c as any).nationality || selfVi?.departureCountry || "Foreign",
        designation: c.designation?.title || (c as any).positionAppliedFor || "-",
        flightNumber: c.flightNumber || selfVi?.flightNumber || "-",
        arrivalTime: arrivalTime || "-",
        arrivalDate: effectiveArrival,
        divisionCode: c.divisionCode,
        subdivisionCode: c.subdivisionCode,
      });
    }

    // 2. Employees (Main Expat Employees)
    const employees = await prisma.employee.findMany({
      where: {
        isDeleted: false,
        isExpat: true,
        arrivalDateTime: { gte: start, lte: end },
        ...flightApproved,
      },
      include: {
        designation: true,
        visaImmigration: true,
      },
    });

    for (const e of employees) {
      const selfVi = e.visaImmigration?.find(
        (vi) => vi.relationWithCandidate === "SELF" || vi.relationWithCandidate == null,
      );
      // Only the time actually entered; the arrival date is date-only, so deriving a time from it is wrong.
      const arrivalTime = formatArrivalTime(((e as any).arrivalTime || (selfVi as any)?.arrivalTime) ?? null);

      results.push({
        id: e.id,
        applicantType: "EMPLOYEE",
        fullName: e.fullName || e.nameWithInitials || "Employee",
        passportNumber: e.nicOrPassport || "-",
        nationality: (e as any).nationality || selfVi?.departureCountry || "Foreign",
        designation: e.designation?.title || "-",
        flightNumber: e.flightNumber || selfVi?.flightNumber || "-",
        arrivalTime: arrivalTime || "-",
        arrivalDate: e.arrivalDateTime || start,
        divisionCode: e.divisionCode,
        subdivisionCode: e.subdivisionCode,
      });
    }

    // 3. Dependants (EmployeeVisaImmigration with relation != SELF)
    const dependants = await prisma.employeeVisaImmigration.findMany({
      where: {
        relationWithCandidate: {
          not: "SELF",
        },
        AND: [
          {
            OR: [
              { arrivalDateTime: { gte: start, lte: end } },
              { arrivalDateTime: null, arrivalDateToSriLanka: { gte: start, lte: end } },
            ],
          },
          flightApproved,
        ],
      },
      include: {
        employee: true,
      },
    });

    for (const d of dependants) {
      const depName = (d as any).fullName || (d as any).name || `Dependant of ${d.employee?.fullName || "Employee"}`;
      const passport = (d as any).passportNumber || (d as any).nicOrPassport || "-";
      const nationality = d.departureCountry || (d.employee as any)?.nationality || "Foreign";
      const arrivalTime = formatArrivalTime((d as any).arrivalTime ?? null);

      results.push({
        id: d.id,
        applicantType: "DEPENDANT",
        fullName: depName,
        passportNumber: passport,
        nationality,
        designation: "Dependant", // Per business rule clarification
        flightNumber: d.flightNumber || "-",
        arrivalTime: arrivalTime || "-",
        arrivalDate: d.arrivalDateTime || d.arrivalDateToSriLanka || start,
        divisionCode: d.employee?.divisionCode,
        subdivisionCode: d.employee?.subdivisionCode,
      });
    }

    return results;
  }

  async markPersonArrived(
    id: string,
    scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT",
    confirmedBy: string,
    arrivalDateTime?: string | Date,
  ) {
    const now = new Date();
    const arrivalDate = arrivalDateTime ? new Date(arrivalDateTime) : now;
    const updateData = {
      arrivalStatus: "ARRIVED" as any,
      arrivalDateTime: arrivalDate,
      arrivalConfirmedAt: now,
      arrivalConfirmedBy: confirmedBy,
      hrbpConfirmed: false,
      hrbpRejectionReason: null,
    };
    if (scope === "CANDIDATE") {
      const res = await prisma.candidate.update({
        where: { id },
        data: updateData as any,
      });
      await prisma.candidateVisaImmigration.updateMany({
        where: { candidateId: id },
        data: updateData as any,
      });
      return res;
    } else if (scope === "EMPLOYEE") {
      const res = await prisma.employee.update({
        where: { id },
        data: updateData as any,
      });
      await prisma.employeeVisaImmigration.updateMany({
        where: { employeeId: id },
        data: updateData as any,
      });
      return res;
    } else {
      return prisma.employeeVisaImmigration.update({
        where: { id },
        data: updateData as any,
      });
    }
  }

  async markPersonArrivalNotConfirmed(id: string, scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT") {
    if (scope === "CANDIDATE") {
      return prisma.candidate.update({
        where: { id },
        data: {
          arrivalStatus: "ARRIVAL_NOT_CONFIRMED" as any,
        } as any,
      });
    } else if (scope === "EMPLOYEE") {
      return prisma.employee.update({
        where: { id },
        data: {
          arrivalStatus: "ARRIVAL_NOT_CONFIRMED" as any,
        } as any,
      });
    } else {
      return prisma.employeeVisaImmigration.update({
        where: { id },
        data: {
          arrivalStatus: "ARRIVAL_NOT_CONFIRMED" as any,
        } as any,
      });
    }
  }

  async getHrbpArrivals(search?: string, status?: string) {
    const statusFilter: Record<string, unknown> = {
      arrivalStatus: "ARRIVED",
    };
    if (status === "CONFIRMED") {
      statusFilter.hrbpConfirmed = true;
    } else if (status === "REJECTED") {
      statusFilter.hrbpConfirmed = false;
      statusFilter.hrbpRejectionReason = { not: null };
    } else if (status === "PENDING") {
      statusFilter.hrbpConfirmed = false;
      statusFilter.hrbpRejectionReason = null;
    }

    const term = search?.trim();
    const candidateWhere: any = {
      ...statusFilter,
      ...(term
        ? {
            OR: [
              { fullName: { contains: term, mode: "insensitive" } },
              { email: { contains: term, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const employeeWhere: any = { ...candidateWhere };

    const dependantWhere: any = {
      ...statusFilter,
      relationWithCandidate: { not: "SELF" },
      employee: { isDeleted: false },
      ...(term
        ? {
            OR: [
              { passportFullName: { contains: term, mode: "insensitive" } },
              { passportNumber: { contains: term, mode: "insensitive" } },
              { employee: { fullName: { contains: term, mode: "insensitive" } } },
              { employee: { email: { contains: term, mode: "insensitive" } } },
            ],
          }
        : {}),
    };

    const [candidates, employees, dependants] = await Promise.all([
      prisma.candidate.findMany({
        where: candidateWhere,
        include: { visaImmigration: true, designation: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.employee.findMany({
        where: employeeWhere,
        include: { visaImmigration: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.employeeVisaImmigration.findMany({
        where: dependantWhere,
        include: {
          employee: {
            select: {
              fullName: true,
              email: true,
              divisionCode: true,
              subdivisionCode: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const mappedCandidates = candidates.map((c) => {
      const selfVi = c.visaImmigration?.find(
        (v) => v.relationWithCandidate === "SELF" || v.relationWithCandidate == null,
      ) ?? c.visaImmigration?.[0];
      return {
        id: c.id,
        fullName: c.fullName,
        email: c.email,
        passportNumber: selfVi?.passportNumber || "-",
        nationality: c.nationality || selfVi?.passportNationality || "Foreign",
        designation: c.designation?.title || "Employee",
        flightNumber: c.flightNumber,
        arrivalDateTime: c.arrivalDateTime,
        healthCheckAppointment: selfVi?.healthCheckAppointment,
        healthCheckAppointmentTime: selfVi?.healthCheckAppointmentTime,
        arrivalStatus: c.arrivalStatus,
        hrbpConfirmed: (c as any).hrbpConfirmed ?? false,
        hrbpRejectionReason: (c as any).hrbpRejectionReason || null,
        scope: "CANDIDATE" as const,
        divisionCode: c.divisionCode,
        subdivisionCode: c.subdivisionCode,
      };
    });

    const mappedEmployees = employees.map((e) => {
      const selfVi = e.visaImmigration?.find(
        (v) => v.relationWithCandidate === "SELF" || v.relationWithCandidate == null,
      ) ?? e.visaImmigration?.[0];
      return {
        id: e.id,
        fullName: e.fullName,
        email: e.email,
        passportNumber: selfVi?.passportNumber || "-",
        nationality: e.nationality || "Foreign",
        designation: e.positionAppliedFor || "Employee",
        flightNumber: e.flightNumber,
        arrivalDateTime: e.arrivalDateTime,
        healthCheckAppointment: selfVi?.healthCheckAppointment,
        healthCheckAppointmentTime: selfVi?.healthCheckAppointmentTime,
        arrivalStatus: e.arrivalStatus,
        hrbpConfirmed: (e as any).hrbpConfirmed ?? false,
        hrbpRejectionReason: (e as any).hrbpRejectionReason || null,
        scope: "EMPLOYEE" as const,
        divisionCode: e.divisionCode,
        subdivisionCode: e.subdivisionCode,
      };
    });

    const mappedDependants = dependants.map((d) => {
      const relationLabel = d.relationWithCandidate
        ? d.relationWithCandidate.charAt(0) + d.relationWithCandidate.slice(1).toLowerCase()
        : "Dependant";
      return {
        id: d.id,
        fullName: d.passportFullName,
        email: d.employee?.email ?? null,
        passportNumber: d.passportNumber || "-",
        nationality: d.passportNationality || "Foreign",
        designation: d.employee?.fullName
          ? `Dependant (${relationLabel}) — ${d.employee.fullName}`
          : `Dependant (${relationLabel})`,
        flightNumber: d.flightNumber,
        arrivalDateTime: d.arrivalDateTime,
        healthCheckAppointment: d.healthCheckAppointment,
        healthCheckAppointmentTime: d.healthCheckAppointmentTime,
        arrivalStatus: d.arrivalStatus,
        hrbpConfirmed: d.hrbpConfirmed ?? false,
        hrbpRejectionReason: d.hrbpRejectionReason || null,
        scope: "DEPENDANT" as const,
        divisionCode: d.employee?.divisionCode ?? null,
        subdivisionCode: d.employee?.subdivisionCode ?? null,
      };
    });

    return [...mappedCandidates, ...mappedEmployees, ...mappedDependants];
  }

  async confirmHrbpArrival(id: string, scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT") {
    const data = {
      hrbpConfirmed: true,
      hrbpRejectionReason: null,
    };
    if (scope === "CANDIDATE") {
      return prisma.candidate.update({
        where: { id },
        data: data as any,
      });
    } else if (scope === "EMPLOYEE") {
      return prisma.employee.update({
        where: { id },
        data: data as any,
      });
    } else {
      return prisma.employeeVisaImmigration.update({
        where: { id },
        data: data as any,
      });
    }
  }

  async rejectHrbpArrival(id: string, reason: string, scope: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT") {
    const data = {
      hrbpConfirmed: false,
      hrbpRejectionReason: reason,
      arrivalStatus: "ARRIVAL_NOT_CONFIRMED" as any,
    };
    if (scope === "CANDIDATE") {
      return prisma.candidate.update({
        where: { id },
        data: data as any,
      });
    } else if (scope === "EMPLOYEE") {
      return prisma.employee.update({
        where: { id },
        data: data as any,
      });
    } else {
      return prisma.employeeVisaImmigration.update({
        where: { id },
        data: data as any,
      });
    }
  }
}

export const arrivalLetterRepository = new ArrivalLetterRepository();

