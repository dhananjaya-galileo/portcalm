import { prisma } from "../../../lib/prisma";

const TRACKING_SELECT = {
  isFormSubmitted: true,
  formSubmittedAt: true,
  isRegistered: true,
  registeredAt: true,
  isBCardUpdated: true,
  bCardUpdatedAt: true,
} as const;

/** In-service employee (EPF tracking stops when an employee leaves). */
const IN_SERVICE = {
  isDeleted: false,
  employmentStatus: { notIn: ["RESIGNED" as const, "TERMINATED" as const, "DISCONTINUED" as const] },
};

export class EpfTrackingRepository {
  /**
   * In-service employees with their EPF items. Joiners before the tracking
   * start date are included too: they count as done unless an HRBP has
   * un-ticked something for them (see EpfTrackingService).
   */
  async findTrackedEmployees(filter: {
    productCodes: string[];
    lobCodes: string[];
    nationalities?: string[];
    joinedFrom?: Date;
    joinedTo?: Date;
  }) {
    const joiningDate =
      filter.joinedFrom || filter.joinedTo
        ? {
            ...(filter.joinedFrom ? { gte: filter.joinedFrom } : {}),
            ...(filter.joinedTo ? { lte: filter.joinedTo } : {}),
          }
        : undefined;
    return prisma.employee.findMany({
      where: {
        ...IN_SERVICE,
        divisionCode: { in: filter.productCodes },
        subdivisionCode: { in: filter.lobCodes },
        ...(filter.nationalities?.length
          ? { nationality: { in: filter.nationalities, mode: "insensitive" as const } }
          : {}),
        ...(joiningDate ? { joiningDate } : {}),
      },
      select: {
        id: true,
        employeeId: true,
        fullName: true,
        nicOrPassport: true,
        nationality: true,
        divisionCode: true,
        subdivisionCode: true,
        joiningDate: true,
        epfTracking: { select: TRACKING_SELECT },
      },
    });
  }

  /** One employee, for an HRBP marking an item. */
  async findEmployeeForMarking(employeeId: string) {
    return prisma.employee.findFirst({
      where: { id: employeeId, ...IN_SERVICE },
      select: {
        id: true,
        subdivisionCode: true,
        joiningDate: true,
        epfTracking: { select: TRACKING_SELECT },
      },
    });
  }

  /**
   * Sets one item's flag / date / user (row is created on first mark).
   * `createDefaults` seeds the other items when the row doesn't exist yet,
   * e.g. all done for an employee who joined before tracking started.
   */
  async setItem(
    employeeId: string,
    fields: { flag: string; at: string; by: string },
    done: boolean,
    userId: string,
    createDefaults: Record<string, boolean> = {},
  ) {
    const data = {
      [fields.flag]: done,
      [fields.at]: done ? new Date() : null,
      [fields.by]: done ? userId : null,
    };
    return prisma.employeeEpfTracking.upsert({
      where: { employeeId },
      update: data,
      create: { employeeId, ...createDefaults, ...data },
      select: { ...TRACKING_SELECT, updatedAt: true },
    });
  }

  /**
   * Primary HRBP and HRBP members of each active sub-division (not the HRBP
   * Head): the recipients of EPF reminders.
   */
  async findHrbpsBySubDivision(lobCodes: string[]) {
    return prisma.subDivisions.findMany({
      where: { isActive: true, lobCode: { in: lobCodes } },
      select: {
        lobCode: true,
        lobName: true,
        hrbpId: true,
        hrbpMembers: { select: { userId: true } },
      },
    });
  }
}
