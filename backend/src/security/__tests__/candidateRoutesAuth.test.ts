import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import express from "express";
import type { Server } from "http";
import type { AddressInfo } from "net";

// Keep the data layer out of the test: an anonymous request must be rejected
// by authenticate before any controller or database code runs.
vi.mock("../../lib/prisma", () => ({ prisma: {} }));

import onBoardingReviewerRoutes from "../../modules/onboarding/routes/onBoardingReviewer.routes";
import onboardingApproverRoutes from "../../modules/onboarding/routes/onboardingApprover.routes";
import visaReviewerRoutes from "../../modules/visa/routes/visaReviewer.routes";

const ID = "00000000-0000-0000-0000-000000000000";
let server: Server;
let base: string;

beforeAll(async () => {
  const app = express();
  app.use("/onboarding/:candidateId/reviewer", onBoardingReviewerRoutes);
  app.use("/onboarding/:candidateId/approver", onboardingApproverRoutes);
  app.use("/visa/:candidateId/visa-reviewer", visaReviewerRoutes);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe("anonymous GET on candidate record routes returns 401", () => {
  it.each([
    `/onboarding/${ID}/reviewer/review`,
    `/onboarding/${ID}/approver/start`,
    `/visa/${ID}/visa-reviewer/review`,
  ])("%s", async (path) => {
    const res = await fetch(base + path);
    expect(res.status).toBe(401);
  });
});
