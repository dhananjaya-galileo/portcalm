import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import { join, relative } from "path";

// Fails when a route file has a commented-out authenticate or requireRole
// call. A commented-out guard silently turns a protected route into a public one.

const SRC = join(__dirname, "../..");
const COMMENTED_GUARD = /^\s*\/\/.*\b(authenticate|requireRole)\b/;

// File (relative to backend/src) -> maximum number of commented guard lines
// tolerated, with the reason. Keep entries narrow: a new commented guard in
// any of these files still fails once the count is exceeded.
const ALLOWED: Record<string, { max: number; reason: string }> = {
  "modules/mailResilience/routes/mailResilienceWebhook.routes.ts": {
    max: 1,
    reason: "Comment explaining why the Brevo inbound webhook is intentionally public.",
  },
  "modules/onboarding/routes/candidate.routes.ts": {
    max: 2,
    reason: "Fully commented-out dead route (router.delete /:id), not registered.",
  },
  "modules/onboarding/routes/seniorManagerHr.routes.ts": {
    max: 8,
    reason: "Fully commented-out dead routes (/start, /approve), not registered.",
  },
  "modules/user/routes/auth.routes.ts": {
    max: 2,
    reason: "Fully commented-out dead route (create-user), not registered.",
  },
  "modules/user/routes/admin.routes.ts": {
    max: 6,
    reason: "Tracked and fixed on branch war-room/sec-admin-routes; remove this entry once merged.",
  },

};

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (name === "node_modules" || name === "__tests__") return [];
    if (statSync(full).isDirectory()) return routeFiles(full);
    return name.endsWith(".routes.ts") ? [full] : [];
  });
}

describe("route files keep their guards", () => {
  const files = routeFiles(SRC);

  it("finds route files to scan", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it.each(files.map((f) => [relative(SRC, f), f]))("%s has no commented-out authenticate/requireRole", (rel, full) => {
    const hits = readFileSync(full, "utf8")
      .split(/\r?\n/)
      .map((line, i) => ({ line, n: i + 1 }))
      .filter(({ line }) => COMMENTED_GUARD.test(line));
    const allowed = ALLOWED[rel]?.max ?? 0;
    expect(
      hits.length,
      `commented-out guard in ${rel}: ${hits.map((h) => `L${h.n}`).join(", ")}`,
    ).toBeLessThanOrEqual(allowed);
  });
});
