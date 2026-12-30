import { z } from "zod";

const LevelEnum = z.enum(["JUNIOR", "ENTRY_MID", "SENIOR"]);

export const CreateDesignationSchema = z.object({
  title: z.string().min(1, "Title is required").trim(),
  level: LevelEnum,
});

export const UpdateDesignationSchema = z.object({
  title: z.string().min(1, "Title is required").trim().optional(),
  level: LevelEnum.optional(),
});
