import { prisma } from "../../../lib/prisma";
import { EmployeeEventType } from "../../../../prisma/generated/prisma/enums";

export class RenewalEventRepository {
  /** The employee's most recent RENEWAL request, or null when none was raised. */
  async findLatestRenewalEvent(employeeId: string) {
    return prisma.employeeEvent.findFirst({
      where: { employeeId, eventType: EmployeeEventType.RENEWAL },
      orderBy: { createdAt: "desc" },
      select: { status: true, createdAt: true },
    });
  }

  /**
   * Of the given ids, the RENEWAL events whose employee is in the given divisions
   * (and subdivisions, when any). No divisions = no events, so a user without a
   * division assigned can't act on any division's renewals.
   */
  async findRenewalEventIdsInScope(
    eventIds: string[],
    productCodes: string[],
    lobCodes: string[],
  ): Promise<string[]> {
    const events = await prisma.employeeEvent.findMany({
      where: {
        id: { in: eventIds },
        eventType: EmployeeEventType.RENEWAL,
        employee: {
          isDeleted: false,
          divisionCode: { in: productCodes },
          ...(lobCodes.length ? { subdivisionCode: { in: lobCodes } } : {}),
        },
      },
      select: { id: true },
    });
    return events.map((e) => e.id);
  }

  /** Of the given employee ids, those in the given divisions (and subdivisions, when any). */
  async findEmployeeIdsInScope(
    employeeIds: string[],
    productCodes: string[],
    lobCodes: string[],
  ): Promise<string[]> {
    const employees = await prisma.employee.findMany({
      where: {
        id: { in: employeeIds },
        isDeleted: false,
        divisionCode: { in: productCodes },
        ...(lobCodes.length ? { subdivisionCode: { in: lobCodes } } : {}),
      },
      select: { id: true },
    });
    return employees.map((e) => e.id);
  }
}
