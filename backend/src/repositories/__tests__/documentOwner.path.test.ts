import { describe, expect, it, vi } from "vitest";

vi.mock("../../lib/prisma", () => ({ prisma: {} }));

import { parseKeyPath } from "../documentOwner.repository";

describe("parseKeyPath", () => {
  it.each([
    ["candidates/C1/NIC_1.pdf", { type: "candidate", id: "C1" }],
    ["candidate/C1/NIC_1.pdf", { type: "candidate", id: "C1" }],
    ["visa-approvals/C1/X_1.pdf", { type: "candidate", id: "C1" }],
    ["employees/E1/NIC_1.pdf", { type: "employee-or-candidate", id: "E1" }],
    ["RV-REQUEST/E1/X_1.pdf", { type: "employee-or-candidate", id: "E1" }],
    ["visa-immigration/V1/X_1.pdf", { type: "visa-immigration", id: "V1" }],
    ["candidate-visa-immigration/V1/X_1.pdf", { type: "visa-immigration", id: "V1" }],
    ["employee-visa-immigration/V1/X_1.pdf", { type: "visa-immigration", id: "V1" }],
    ["central-employees/CE1/X_1.pdf", { type: "central", id: "CE1" }],
    ["user/U1/USER-SIGN_1.png", { type: "user", id: "U1" }],
    ["onboarding-drafts/D1/X_1.pdf", { type: "draft", id: "D1" }],
    ["DIE/B1/X_1.pdf", { type: "die", id: "B1" }],
    ["DIE_DEPENDANT/B1/X_1.pdf", { type: "die", id: "B1" }],
    ["PCEC/B1/X_1.pdf", { type: "shared" }],
    ["le-batch/B1/X_1.pdf", { type: "shared" }],
    ["arrival_letters/B1/X_1.pdf", { type: "shared" }],
    ["fx/B1/X_1.pdf", { type: "shared" }],
    ["TR/B1/X_1.pdf", { type: "shared" }],
    ["visa-cancellations/B1/X_1.pdf", { type: "shared" }],
  ])("%s", (key, expected) => {
    expect(parseKeyPath(key)).toEqual(expected);
  });

  it.each([
    "C1/ENTRY_VISA_PAYMENT_SLIP/X_1.pdf",
    "C1/ENTRY_VISA_REISSUE_PAYMENT_SLIP/X_1.pdf",
    "C1/REISSUE_PAYMENT_SLIP/X_1.pdf",
  ])("swapped payment slip key %s belongs to the candidate in the first segment", (key) => {
    expect(parseKeyPath(key)).toEqual({ type: "candidate", id: "C1" });
  });

  it("returns null for unknown suffix, too-short and prefixed-only spellings", () => {
    expect(parseKeyPath("mystery/x/y_1.pdf")).toBeNull();
    expect(parseKeyPath("candidates")).toBeNull();
    expect(parseKeyPath("uat/candidates/C1/NIC_1.pdf")).toBeNull(); // unprefixed variant is tried separately
  });
});
