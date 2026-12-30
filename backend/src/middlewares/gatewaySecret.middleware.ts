import { timingSafeEqual } from "crypto";
import type { NextFunction, Request, Response } from "express";

// Compare in constant time. timingSafeEqual needs equal lengths, so a length
// mismatch is rejected first (the length of the secret is not itself secret).
const safeEqual = (a: string, b: string): boolean => {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
};

/**
 * Only accept requests that carry the gateway's secret in `x-gateway-secret`.
 * A missing secret on this side rejects everything (fail closed) instead of
 * letting requests without the header through.
 */
export const requireGatewaySecret =
  (expectedSecret: string | undefined) =>
  (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers["x-gateway-secret"];
    const received = Array.isArray(header) ? header[0] : header;

    if (!expectedSecret || !received || !safeEqual(received, expectedSecret)) {
      return res.status(403).json({ message: "Forbidden" });
    }

    next();
  };
