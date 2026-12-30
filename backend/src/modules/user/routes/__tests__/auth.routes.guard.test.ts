// Regression for audit finding 3. Mounting the express routers needs the whole
// app, so these are SOURCE-TEXT GUARDS: the ungated POST /create-user route must
// not be live in auth.routes.ts, and the admin creation route must stay gated.
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const read = (f: string) => fs.readFileSync(path.resolve(__dirname, "..", f), "utf8");
// Drop // line comments so commented-out code does not count as live.
const stripLineComments = (s: string) => s.replace(/^\s*\/\/.*$/gm, "");

describe("user-creation routes (source-text guard, audit finding 3)", () => {
  it("auth.routes.ts has no live /create-user route", () => {
    expect(stripLineComments(read("auth.routes.ts"))).not.toMatch(/create-user/);
  });

  it("auth.routes.ts has no live route that calls AuthController.createUser", () => {
    expect(stripLineComments(read("auth.routes.ts"))).not.toMatch(/AuthController\.createUser/);
  });

  it("admin.routes.ts POST / (create user) is authenticated and restricted to SUPER_ADMIN", () => {
    const src = stripLineComments(read("admin.routes.ts"));
    const m = /router\.post\(\s*"\/",([\s\S]*?)userController\.createUser/.exec(src);
    expect(m).not.toBeNull();
    expect(m![1]).toMatch(/authenticate/);
    expect(m![1]).toMatch(/requireRole\(\[\s*Role\.SUPER_ADMIN\s*\]\)/);
    expect(m![1]).toMatch(/validate\(createUserSchema\)/);
  });
});
