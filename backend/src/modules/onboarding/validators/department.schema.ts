import { z } from "zod";

export const CreateDepartmentSchema = z.object({
  name: z.string().min(1, "Department name is required").trim(),
});