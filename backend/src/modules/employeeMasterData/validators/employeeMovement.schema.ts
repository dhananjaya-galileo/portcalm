import { z } from "zod";
import { HealthCheckStatusEnum } from "../../onboarding/validators/candidate.schema";

const dateString = (label: string) =>
  z
    .string({ message: `${label} is required` })
    .trim()
    .min(1, { message: `${label} is required` })
    .refine((v) => !Number.isNaN(Date.parse(v)), {
      message: `${label} must be a valid date`,
    });

const optionalDateString = (label: string) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : undefined))
    .refine((v) => v === undefined || !Number.isNaN(Date.parse(v)), {
      message: `${label} must be a valid date`,
    });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const CreateEmployeeRejoinSchema = z.object({
  employeeNo: z
    .string({ message: "Employee No is required" })
    .trim()
    .min(1, { message: "Employee No is required" })
    .max(50),
  rejoinDate: dateString("Rejoin date"),
  previousInactiveDate: optionalDateString("Previous inactive date"),
  previousSubdivisionCode: optionalText(100),
  previousDesignationId: optionalText(100),
  remarks: optionalText(1000),
});

export const CreateEmployeeInternalTransferSchema = z.object({
  groupDateOfJoin: dateString("Group date of join"),
  transferDate: dateString("Transfer date"),
  fromSubdivisionCode: optionalText(100),
  toSubdivisionCode: optionalText(100),
  fromDesignationId: optionalText(100),
  toDesignationId: optionalText(100),
  previousInactiveDate: optionalDateString("Previous inactive date"),
  remarks: optionalText(1000),
});

export const HealthCheckHistorySchema = z.object({
  healthCheckPassedDate: dateString("Passed date"),
  healthCheckAppointment: optionalDateString("Appointment date"),
  healthCheckAppointmentTime: optionalText(20),
  healthCheckResultStatus: HealthCheckStatusEnum.optional(),
});

export type CreateEmployeeRejoinInput = z.infer<typeof CreateEmployeeRejoinSchema>;
export type CreateEmployeeInternalTransferInput = z.infer<
  typeof CreateEmployeeInternalTransferSchema
>;
export type HealthCheckHistoryInput = z.infer<typeof HealthCheckHistorySchema>;
