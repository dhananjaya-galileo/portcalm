import { z } from "zod";

export const loginSchema = 
  z.object({
    email: z.string("email is not given").email(),
    password: z.string("password is not given").min(1),
    rememberMe: z.boolean().optional().default(false),
    turnstileToken: z.string().optional(),
});

/**
 * Forgot Password Schema
 * POST /forgot-password
 */
export const forgotPasswordSchema = z.object({
    email: z
      .string()
      .email("Invalid email address")
      .min(1, "Email is required"),
});

export const checkZohoLoginHintSchema = z.object({
  email: z
    .string()
    .email("Invalid email address")
    .min(1, "Email is required"),
});

/**
 * Reset Password Schema
 * POST /reset-password
 */
export const resetPasswordSchema = z.object({
    // email: z
    //   .string()
    //   .email("Invalid email address")
    //   .min(1, "Email is required"),

    token: z
      .string()
      .min(1, "Reset token is required"),

    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128, "Password is too long")
      // .regex(
      //   /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
      //   "Password must contain uppercase, lowercase, and number"
      // )
      ,
});

/**
 * Types (optional but recommended)
 */
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
