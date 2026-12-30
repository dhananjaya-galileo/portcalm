import type { Request, Response, NextFunction } from "express";
import { reportScopeContext } from "../context/reportScopeContext";

/**
 * Marks the request as a read-only, all-divisions report request.
 *
 * Division scope resolution (getDivisionAndSubDivisionCodesByUserId in
 * HrbpHeadDataRepository / HrbpDataRepository) then returns every active
 * division, so existing report services can be reused for the HRBP dashboard
 * without changing them. Requests without this mark resolve scope exactly as
 * before.
 *
 * Only GET requests are allowed through: routes that change data must keep
 * the caller's assigned scope.
 */
export function allDivisionsReportScope(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (req.method !== "GET") {
    return res.status(405).json({ success: false, message: "Read-only endpoint" });
  }

  reportScopeContext.run({ allDivisions: true }, next);
}
