import { z } from "zod";
import { Role } from "../../../config/roles";

const REQUESTABLE_ROLES = [
  Role.EMPLOYEE,
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
  Role.HRBP,
  Role.HRBP_HEAD,
] as const;

const SIGNATORY_ROLES = [
  Role.HR_OPS,
  Role.HR_MANAGER,
  Role.HRBP,
  Role.HRBP_HEAD,
  Role.DIVISION_HEAD,
  Role.SENIOR_MANAGER_HR,
  Role.GM,
  Role.CEO,
  Role.COO,
] as const;

export const CreateLetterTypeSchema = z.object({
  name: z.string().min(1, "Name is required"),
  code: z.string().min(1, "Code is required").toUpperCase(),
  allowedRoles: z
    .array(z.enum(REQUESTABLE_ROLES))
    .min(1, "At least one role must be allowed")
    .default([]),
  approverRole: z.enum(SIGNATORY_ROLES).optional(),
});

export const UpdateLetterTypeRolesSchema = z.object({
  allowedRoles: z
    .array(z.enum(REQUESTABLE_ROLES))
    .min(1, "At least one role must be allowed"),
});

export const UpdateLetterTypeSignApproveSchema = z.object({
  approverRole: z.enum(SIGNATORY_ROLES).nullable().optional(),
});

export const ToggleLetterTypeSchema = z.object({
  isActive: z.boolean(),
});

export const RaiseRequestSchema = z.object({
  letterTypeId: z.string().uuid("Invalid letter type ID"),
  reason: z.string().optional(),
});

// ER / HRBP / HRBP Head raise a request on behalf of a specific employee
export const RaiseForEmployeeSchema = z.object({
  employeeId: z.string().uuid("Invalid employee ID"),
  letterTypeId: z.string().uuid("Invalid letter type ID"),
  reason: z.string().optional(),
});

// Reject a request (HR Ops at generation, approver at approval): reason is mandatory
export const RejectSchema = z.object({
  reason: z.string().trim().min(5, "Please give a reason (at least 5 characters)").max(1000),
});

// Cancel / withdraw an official letter request (reason mandatory)
export const CancelWithdrawLetterSchema = z.object({
  type: z.enum(["CANCEL", "WITHDRAW"]),
  reason: z.string().trim().min(1, "Reason is required").max(1000),
});

// Division Head decision on a pending cancel / withdraw request
export const CancelWithdrawLetterDecisionSchema = z.object({
  comment: z.string().trim().max(1000).optional(),
});

export type CreateLetterTypeInput = z.infer<typeof CreateLetterTypeSchema>;
export type RaiseRequestInput = z.infer<typeof RaiseRequestSchema>;
export type RaiseForEmployeeInput = z.infer<typeof RaiseForEmployeeSchema>;
export type UpdateLetterTypeRolesInput = z.infer<typeof UpdateLetterTypeRolesSchema>;
export type UpdateLetterTypeApproverInput = z.infer<typeof UpdateLetterTypeSignApproveSchema>;
