import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";

// Regression guard: the client signs out and redirects to /login only when the 401 carries an errorCode.
describe("revoked session answer", () => {
  const backend = readFileSync(join(__dirname, "../auth.middleware.ts"), "utf8");
  const client = readFileSync(join(__dirname, "../../../../client/src/api/index.ts"), "utf8");

  it("the backend sends errorCode SESSION_REVOKED when the session row is not valid", () => {
    const block = backend.slice(backend.indexOf("isSessionValid"));
    expect(block.slice(0, 600)).toContain('errorCode: "SESSION_REVOKED"');
  });

  it("the client signs out on SESSION_REVOKED", () => {
    expect(client).toContain('data?.errorCode === "SESSION_REVOKED"');
  });
});
