// Regression for audit finding 14. Behaviour is covered in
// JwtService.test.ts and middlewares/__tests__/auth.middleware.test.ts; the
// other two verify sites (sessionTimeout.ts, auth.service.ts) need a live
// Redis/DB to run, so these are SOURCE-TEXT GUARDS: every jwt.verify call in
// the backend source must pass an algorithms option.
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const srcRoot = path.resolve(__dirname, "../..");

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === "__tests__" || e.name === "node_modules") continue;
      walk(p, out);
    } else if (/\.ts$/.test(e.name) && !/\.test\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}

describe("jwt.verify pins the algorithm (source-text guard, audit finding 14)", () => {
  const files = walk(srcRoot);
  const calls: { file: string; text: string }[] = [];
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    const re = /jwt\.verify\(([^;]*?)\)\s*(as\b[^;]*)?;/gs;
    let mt: RegExpExecArray | null;
    while ((mt = re.exec(src))) calls.push({ file: path.relative(srcRoot, f), text: mt[0] });
  }

  it("finds the known verify call sites", () => {
    const names = new Set(calls.map((c) => c.file));
    for (const expected of [
      "middlewares/auth.middleware.ts",
      "security/sessionTimeout.ts",
      "security/jwt/JwtService.ts",
      "modules/user/services/auth.service.ts",
    ]) {
      expect([...names].some((n) => n.endsWith(expected))).toBe(true);
    }
  });

  it("every jwt.verify call passes { algorithms: [\"HS256\"] }", () => {
    const bad = calls.filter((c) => !/algorithms:\s*\[\s*["']HS256["']\s*\]/.test(c.text));
    expect(bad.map((b) => b.file)).toEqual([]);
  });
});
