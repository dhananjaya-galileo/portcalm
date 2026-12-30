import rateLimit from "express-rate-limit";
import { Request, Response } from "express";

const createRateLimiter = (
  windowMs: number,
  max: number,
  message: string
) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req: Request, res: Response) => {
      res.status(429).json({
        success: false,
        message,
      });
    },
  });

/** Global limiter — applies to all requests */
export const globalLimiter = createRateLimiter(
  15 * 60 * 1000,
  100,
  "Too many requests. Please try again later."
);

/** Stricter limiter for auth routes */
export const authLimiter = createRateLimiter(
  15 * 60 * 1000,
  10,
  "Too many authentication attempts. Please try again later."
);

/** OTP / password-reset limiter */
export const otpLimiter = createRateLimiter(
  15 * 60 * 1000,
  5,
  "Too many OTP requests. Please try again later."
);
