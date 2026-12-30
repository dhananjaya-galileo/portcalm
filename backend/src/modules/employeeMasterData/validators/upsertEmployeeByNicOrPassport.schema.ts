import { z } from "zod";

export const UpsertEmployeeByNicOrPassportSchema = z.object({
  nicOrPassport: z
    .string()
    .min(1, { message: "NIC/Passport number is required" })
    .max(20, { message: "NIC/Passport number cannot exceed 20 characters" }),
});

export type UpsertEmployeeByNicOrPassportInput = z.infer<
  typeof UpsertEmployeeByNicOrPassportSchema
>;
