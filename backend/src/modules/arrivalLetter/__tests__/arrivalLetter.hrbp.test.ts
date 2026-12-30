import { beforeEach, describe, expect, it, vi } from "vitest";
import { Role } from "../../../config/roles";

const { mockPrisma, mockNotifyRole, mockLogAudit } = vi.hoisted(() => ({
  mockPrisma: {
    candidate: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
    employee: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
    candidateVisaImmigration: { updateMany: vi.fn() },
    employeeVisaImmigration: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
  },
  mockNotifyRole: vi.fn().mockResolvedValue(undefined),
  mockLogAudit: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../../../lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("../../../utils/auditLogger", () => ({ logAudit: mockLogAudit }));
vi.mock("../../../utils/logger", () => ({
  Logger: {
    getInstance: () => ({
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    }),
  },
}));
vi.mock("../../onboarding/services/onboarding.notification.service", () => ({
  AppNotificationService: class {
    notifyRole = mockNotifyRole;
  },
}));

import { arrivalLetterService } from "../services/arrivalLetter.service";
import { arrivalLetterRepository } from "../repositories/arrivalLetter.repository";

describe("Dependant HRBP arrival notifications & queue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("markPersonArrived passes parent employee divisionCode & subdivisionCode for DEPENDANT", async () => {
    mockPrisma.employeeVisaImmigration.update.mockResolvedValueOnce({ id: "dep-vi-1" });
    mockPrisma.employeeVisaImmigration.findUnique.mockResolvedValueOnce({
      passportFullName: "Jane Doe",
      employee: {
        id: "emp-1",
        fullName: "John Doe",
        divisionCode: "DIV60",
        subdivisionCode: "601",
      },
    });

    await arrivalLetterService.markPersonArrived("dep-vi-1", "DEPENDANT", {
      id: "er-1",
      name: "ER User",
      role: Role.DIVISION_ER,
    });

    expect(mockNotifyRole).toHaveBeenCalledWith(
      Role.HRBP,
      expect.objectContaining({
        candidateId: "emp-1",
        candidateName: "Jane Doe (Dependant of John Doe)",
        divisionCode: "DIV60",
        subdivisionCode: "601",
        event: "HRBP_ARRIVAL_CONFIRMATION_REQUIRED",
        redirectUrl: "/hrbp/arrivals",
      }),
    );
  });

  it("rejectHrbpArrival passes parent employee divisionCode & subdivisionCode to DIVISION_ER for DEPENDANT", async () => {
    mockPrisma.employeeVisaImmigration.update.mockResolvedValueOnce({ id: "dep-vi-1" });
    mockPrisma.employeeVisaImmigration.findUnique.mockResolvedValueOnce({
      passportFullName: "Jane Doe",
      employee: {
        id: "emp-1",
        fullName: "John Doe",
        divisionCode: "DIV60",
        subdivisionCode: "601",
      },
    });

    await arrivalLetterService.rejectHrbpArrival("dep-vi-1", "Did not land", "DEPENDANT", {
      id: "hrbp-1",
      name: "HRBP User",
      role: Role.HRBP,
    });

    expect(mockNotifyRole).toHaveBeenCalledWith(
      Role.DIVISION_ER,
      expect.objectContaining({
        candidateId: "emp-1",
        candidateName: "Jane Doe (Dependant of John Doe)",
        divisionCode: "DIV60",
        subdivisionCode: "601",
        event: "HRBP_ARRIVAL_REJECTED",
        redirectUrl: "/division-er/le-arrival-hcu",
      }),
    );
  });

  it("getHrbpArrivals includes arrived dependants with scope DEPENDANT", async () => {
    mockPrisma.candidate.findMany.mockResolvedValueOnce([]);
    mockPrisma.employee.findMany.mockResolvedValueOnce([]);
    mockPrisma.employeeVisaImmigration.findMany.mockResolvedValueOnce([
      {
        id: "dep-vi-1",
        passportFullName: "Jane Doe",
        passportNumber: "P999",
        passportNationality: "Indian",
        relationWithCandidate: "SPOUSE",
        flightNumber: "UL101",
        arrivalDateTime: new Date("2026-12-03T10:00:00Z"),
        healthCheckAppointment: new Date("2026-12-04T09:00:00Z"),
        healthCheckAppointmentTime: "09:00 AM",
        arrivalStatus: "ARRIVED",
        hrbpConfirmed: false,
        hrbpRejectionReason: null,
        employee: {
          fullName: "John Doe",
          email: "john@example.com",
          divisionCode: "DIV60",
          subdivisionCode: "601",
        },
      },
    ]);

    const rows = await arrivalLetterRepository.getHrbpArrivals(undefined, "PENDING");

    expect(rows).toEqual([
      expect.objectContaining({
        id: "dep-vi-1",
        fullName: "Jane Doe",
        email: "john@example.com",
        passportNumber: "P999",
        designation: "Dependant (Spouse) — John Doe",
        scope: "DEPENDANT",
        divisionCode: "DIV60",
        subdivisionCode: "601",
      }),
    ]);
  });
});
