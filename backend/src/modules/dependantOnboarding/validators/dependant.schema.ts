import { z } from "zod";

export const AddDependantSchema = z.object({
  relationWithCandidate: z.enum(["SPOUSE", "CHILDREN"]),
  passportNumber: z.string().min(1),
  passportPlaceIssued: z.string().min(1),
  passportDateIssued: z.string().min(1),
  passportDateExpiry: z.string().min(1),
  passportNationality: z.string().min(1),
  passportFullName: z.string().min(1),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).optional(),
  dateOfBirth: z.string().optional(),
  departureCountry: z.string().optional(),
  applicantHeight: z.coerce
    .number()
    .int("Applicant height must be a whole number (cm)")
    .positive("Applicant height must be greater than 0")
    .optional(),
  identificationMarks: z.string().optional(),
  naturalizationDate: z.string().optional(),
  naturalizationPlace: z.string().optional(),
  formerNationality: z.string().optional(),
});

export const UpdateDependantSchema = AddDependantSchema.omit({
  relationWithCandidate: true,
}).partial();

export const CommentSchema = z.object({
  comment: z.string().optional(),
});

export const RequiredCommentSchema = z.object({
  comment: z.string().min(1, "Comment is required"),
});
