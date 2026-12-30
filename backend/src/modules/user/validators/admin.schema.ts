// backend/src/modules/user/validators/admin.schema.ts

import { string, z } from "zod";
import { CandidateEventType } from "../../../../prisma/generated/prisma/enums";
// import { Role } from "../../../config/roles";
import { MODULE_CODES } from "../../../config/moduleCodes";

// const passwordSchema = z
//   .string()
//   .min(8)
//   .max(100)
//   .regex(
//     /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/,
//     "Password must contain uppercase, lowercase, number and special character"
//   );

const ModuleCodeEnum = z.enum(MODULE_CODES);

// Define the module permission schema
const modulePermissionSchema = z.object({
  id: z.string().optional(),
  moduleCode: ModuleCodeEnum,
  canRead: z.boolean().default(false),
  canWrite: z.boolean().default(false),
  // canApprove: z.boolean().default(false),
});

export const setupSuperAdminSchema = z
  .object({
    name: z.string().min(2).max(100),
    email: z.string().email(),
    password: z.string().min(8).max(100),
    confirmPassword: z.string(),
    phone: z
      .string()
      .regex(/^\+?[1-9]\d{1,14}$/)
      .optional(),
    team: z.string().optional(),
    modules: z.array(modulePermissionSchema).optional().default([]), // Add modules field
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const createSuperAdminSchema = setupSuperAdminSchema;

export const createUserSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  role: string().min(2).max(100),
  divisionId: z.number().int().positive().optional(),
  phone: z
    .string()
    .regex(/^\+?[1-9]\d{1,14}$/)
    .optional(),
  password: z.string().min(8).max(100).optional(),
  sendWelcomeEmail: z.boolean().optional().default(true),
  modules: z.array(modulePermissionSchema).optional().default([]), // Add modules field
  tags: z.array(z.enum(["TEST"])).optional().default([]),
});

export const updateUserSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  email: z.string().email().optional(),
  role: string().min(2).max(100).optional(),
  phone: z
    .string()
    .regex(/^\+?[1-9]\d{1,14}$/)
    .optional()
    .nullable(),
  // password: z.string().min(8).max(100).optional(),
  team: z.string().optional(),
  isActive: z.boolean().optional(),
  tags: z.array(z.enum(["TEST"])).optional(),
});

export const createUserGroupSchema = z.object({
  name: z.string().min(1, "Group name is required").max(255),
  userIds: z
    .array(z.string().uuid())
    .min(2, "Select at least 2 user accounts to group"),
});

export const addUsersToGroupSchema = z.object({
  userIds: z.array(z.string().uuid()).min(1, "Select at least 1 user to add"),
});

export const markDivisionTestSchema = z.object({
  isTest: z.boolean(),
});

export const createRoleSchema = z.object({
  // body: z.object({
  role: z.string().min(2).max(100),
  displayName: z.string("display name is required"),
  description: z.string().min(2).max(100).optional(),
  modules: z.array(modulePermissionSchema).default([]), // Add modules field
  isSystemRole: z.boolean().optional().default(false),
  // }),
});

// export const createRolesSchema = z.object({
//     name: z.string().min(2).max(100),
//     description: z.string().min(2).max(100).optional(),
//     modules: z.array(modulePermissionSchema).default([]),
// });

// Schema with enum validation for role names
export const roleSchema = z.object({
  name: z.string().min(2).max(100),
  displayName: z.string("display name is required").min(2).max(100),
  description: z
    .string()
    .min(10, "Description must be at least 10 characters")
    .max(500, "Description must not exceed 500 characters")
    .trim(),
  isSystemRole: z.literal(true), // All your roles have isSystemRole: true
  modules: z.array(modulePermissionSchema),
});

// Schema for the array with uniqueness validation
export const rolesArraySchema = z
  .array(roleSchema)
  .min(1, "At least one role is required")
  .refine(
    (roles) => {
      const names = roles.map((r) => r.name);
      return new Set(names).size === names.length;
    },
    { message: "Role names must be unique" },
  );

export const editPermissionSchema = z.object({
  modules: z.array(modulePermissionSchema),
  roleId: z.string(),
});

// Optional: If you need a separate schema just for updating modules
export const updateUserModulesSchema = z.object({
  modules: z.array(modulePermissionSchema),
});

// ============ Branch DTOs ============

export const branchSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1, "Branch name is required").max(255),
  code: z.string().min(1, "Branch code is required").max(50),
  swiftCode: z.string().min(1, "Swift code is required").max(50),
});

export type BranchInput = z.infer<typeof branchSchema>;

// ============ Bank DTOs ============

export const createBankSchema = z.object({
  name: z.string().min(1, "Bank name is required").max(255),
  code: z.string().min(1, "Bank code is required").max(50),
  branches: z.array(branchSchema.omit({ id: true })).optional(),
});

export type CreateBankInput = z.infer<typeof createBankSchema>;

export const updateBankSchema = z.object({
  name: z.string().min(1, "Bank name is required").max(255).optional(),
  code: z.string().min(1, "Bank code is required").max(50).optional(),
  branches: z.array(branchSchema).optional(),
});

export type UpdateBankInput = z.infer<typeof updateBankSchema>;

// ============ Query DTOs ============

export const getBanksQuerySchema = z.object({
  includeBranches: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
});

export type GetBanksQuery = z.infer<typeof getBanksQuerySchema>;

// export const bankIdParamSchema = z.object({
//   id: z.string().transform((val, ctx) => {
//     const parsed = parseInt(val);
//     if (isNaN(parsed)) {
//       ctx.addIssue({
//         code: z.ZodIssueCode.custom,
//         message: "Invalid bank ID",
//       });
//       return z.NEVER;
//     }
//     return parsed;
//   }),
// });
export const bankIdParamSchema = z.object({
  id: z.string().uuid("Invalid bank ID"),
});

export type BankIdParam = z.infer<typeof bankIdParamSchema>;

// ============ ApprovalTemplate Schemas ============

export const createApprovalTemplateSchema = z.object({
  name: z.string().min(1, "Name is required").max(255),
  eventType: z.enum([
    "RENEWAL",
    "RESTAMPING",
    "VISA_TRANSFER",
    "CONTRACT_UPDATE",
  ]),
  isActive: z.boolean().optional().default(true),
});

export type CreateApprovalTemplateInput = z.infer<
  typeof createApprovalTemplateSchema
>;

export const createApprovalTemplateStepSchema = z.object({
  templateId: z.string().uuid("Invalid template ID"),
  stepOrder: z.number().int().positive("Step order must be a positive integer"),
  roleId: z.string().uuid("Invalid role ID"),
  canSendBack: z.boolean().optional().default(true),
});

export type CreateApprovalTemplateStepInput = z.infer<
  typeof createApprovalTemplateStepSchema
>;

export const approvalTemplateIdParamSchema = z.object({
  id: z.string().uuid("Invalid approval template ID"),
});

// ============ CandidateApprovalTemplate Schemas ============

export const createCandidateApprovalTemplateSchema = z.object({
  name: z.string().min(1, "Name is required").max(255),
  eventType: z.nativeEnum(CandidateEventType),
  isActive: z.boolean().optional().default(true),
});

export type CreateCandidateApprovalTemplateInput = z.infer<
  typeof createCandidateApprovalTemplateSchema
>;

export const createCandidateApprovalTemplateStepSchema = z.object({
  templateId: z.string().uuid("Invalid template ID"),
  stepOrder: z.number().int().positive("Step order must be a positive integer"),
  roleId: z.string().uuid("Invalid role ID"),
  canSendBack: z.boolean().optional().default(true),
});

export type CreateCandidateApprovalTemplateStepInput = z.infer<
  typeof createCandidateApprovalTemplateStepSchema
>;

export const candidateApprovalTemplateIdParamSchema = z.object({
  id: z.string().uuid("Invalid candidate approval template ID"),
});

// ============ Email Management Schemas ============

export const emailManagementSearchSchema = z.object({
  email: z.string().min(1, "Email is required"),
  type: z.enum(["candidate", "employee"]),
});

export const updateEmailManagementSchema = z.object({
  newEmail: z.string().email("Invalid email address"),
  updateEmployee: z.boolean().optional().default(false),
});

export type EmailManagementSearchInput = z.infer<typeof emailManagementSearchSchema>;
export type UpdateEmailManagementInput = z.infer<typeof updateEmailManagementSchema>;

// ============ Admin Direct Password Reset Schema ============

export const adminResetPasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128, "Password is too long"),
    confirmPassword: z
      .string()
      .min(1, "Confirm password is required"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const createModulesSchema = z.object({
  modules: z
    .array(
      z.object({
        code: z.string().trim().min(1).max(100),
        name: z.string().trim().min(1).max(200),
        description: z.string().max(1000).nullable().optional(),
        isActive: z.boolean().optional(),
        canRead: z.boolean().optional(),
        canWrite: z.boolean().optional(),
      }),
    )
    .min(1, "At least one module is required"),
});

export const createWorkflowSchema = z.object({
  workflow: z.object({
    code: z.string().trim().min(1).max(100),
    name: z.string().trim().min(1).max(200),
    isActive: z.boolean().optional(),
  }),
  workflowSteps: z.array(
    z.object({
      stepOrder: z.number().int().min(0),
      role: z.string().trim().min(1).max(100),
      conditionField: z.string().max(200).optional(),
      conditionValue: z.string().max(500).optional(),
    }),
  ),
});

export type AdminResetPasswordInput = z.infer<typeof adminResetPasswordSchema>;

