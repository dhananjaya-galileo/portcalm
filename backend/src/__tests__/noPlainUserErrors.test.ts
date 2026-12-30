import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import ErrorHandler from "../middlewares/errorHandler.middleware";
import { BaseService } from "../core/BaseService";

// The error handler shows a message only for ErrorHandler errors; a plain `new Error("...")` reaches the user
// as "Internal Server Error". A message written for the user must therefore use ErrorHandler with a status code.
// Infrastructure and wrapper messages ("Failed to ...", "${err.message}", S3, LibreOffice ...) stay plain on purpose.
const ROOTS = ["src/modules", "src/utils"];
const INTERNAL = /(\$\{\s*(err|error|e)\b[^}]*message|s3\b|redis|bullmq|not implemented|prisma|database|econn|timeout|libreoffice|convert)/i;

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return d.name === "__tests__" ? [] : files(p);
    return p.endsWith(".ts") ? [p] : [];
  });
}

describe("user-facing errors use ErrorHandler", () => {
  it("has no plain Error with a user-facing message in modules or utils", () => {
    const offenders: string[] = [];
    for (const root of ROOTS) {
      for (const f of files(path.resolve(root))) {
        const src = fs.readFileSync(f, "utf8");
        for (const m of src.matchAll(/throw new Error\(\s*(["'`])((?:\\.|(?!\1)[\s\S])*)\1/g)) {
          const msg = m[2];
          if (INTERNAL.test(msg) || /^\s*Failed to/.test(msg)) continue;
          const line = src.slice(0, m.index).split("\n").length;
          offenders.push(`${path.relative(process.cwd(), f)}:${line}  ${msg.slice(0, 70)}`);
        }
      }
    }
    expect(offenders, "use `throw new ErrorHandler(message, statusCode)` for messages the user should see").toEqual([]);
  });

  it("the signing wrappers keep an ErrorHandler message instead of wrapping it in a plain Error", () => {
    for (const f of ["src/modules/hris/services/behavioral-issue.service.ts", "src/modules/hris/services/unauthorized-absence.service.ts"]) {
      const src = fs.readFileSync(path.resolve(f), "utf8");
      expect(src, f).toMatch(/Failed to process document signing[\s\S]{0,40}/);
      expect(src, f).toMatch(/if \(err instanceof ErrorHandler\) throw err;/);
    }
  });

  it("has no hand-rolled `err.statusCode = N` errors: they are plain Errors and show as Internal Server Error", () => {
    const offenders: string[] = [];
    for (const f of files(path.resolve("src/modules"))) {
      const src = fs.readFileSync(f, "utf8");
      for (const m of src.matchAll(/\.statusCode = \d{3}/g)) {
        offenders.push(`${path.relative(process.cwd(), f)}:${src.slice(0, m.index).split("\n").length}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("BaseService.throwError and ensureExists give an ErrorHandler for client errors", () => {
    class Probe extends BaseService {
      run(status: number) {
        this.throwError("Visible message", status, ["detail"]);
      }
      missing() {
        this.ensureExists(null, "Nothing here");
      }
    }
    const probe = new Probe();
    for (const status of [400, 403, 404, 409]) {
      try {
        probe.run(status);
        expect.fail("must throw");
      } catch (e: any) {
        expect(e).toBeInstanceOf(ErrorHandler);
        expect(e.statusCode).toBe(status);
        expect(e.message).toBe("Visible message");
        expect(e.errors).toEqual(["detail"]);
      }
    }
    try {
      probe.missing();
      expect.fail("must throw");
    } catch (e: any) {
      expect(e).toBeInstanceOf(ErrorHandler);
      expect(e.statusCode).toBe(404);
    }
    // 500 stays a plain Error: its text is not meant for the user
    try {
      probe.run(500);
      expect.fail("must throw");
    } catch (e: any) {
      expect(e).not.toBeInstanceOf(ErrorHandler);
      expect(e.statusCode).toBe(500);
    }
  });
});
