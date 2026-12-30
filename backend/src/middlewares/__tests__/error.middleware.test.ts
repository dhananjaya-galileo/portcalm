import { describe, it, expect, vi, beforeEach } from "vitest";
import { ZodError, z } from "zod";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/client";

const errorLog = vi.fn();
vi.mock("../../utils/logger", () => ({
  Logger: { getInstance: () => ({ error: errorLog, info: vi.fn(), warn: vi.fn() }) },
}));


function run(handle: any, err: any) {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  handle(err, { method: "GET", originalUrl: "/x" }, res, vi.fn());
  return res;
}

const body = (res: any) => res.json.mock.calls[0][0];

describe.each(["production", "development", "test"])("global error handler (NODE_ENV=%s)", (nodeEnv) => {
  let handle: any;
  let ErrorHandler: any;

  beforeEach(async () => {
    errorLog.mockClear();
    vi.resetModules();
    vi.stubEnv("NODE_ENV", nodeEnv);
    ErrorHandler = (await import("../errorHandler.middleware")).default;
    handle = (await import("../error.middleware")).default;
  });

  it("keeps the message and status of ErrorHandler errors", () => {
    const res = run(handle, new ErrorHandler("Candidate not found", 404));
    expect(res.status).toHaveBeenCalledWith(404);
    expect(body(res)).toEqual({ status: 404, success: false, message: "Candidate not found" });
  });

  it("returns the unchanged 400 shape for ZodError", () => {
    const parsed = z.object({ email: z.string().email() }).safeParse({ email: "nope" });
    const zerr = (parsed as any).error as ZodError;
    const res = run(handle, zerr);
    expect(res.status).toHaveBeenCalledWith(400);
    const b = body(res);
    expect(b.status).toBe(400);
    expect(b.success).toBe(false);
    expect(b.message).toMatch(/^email: /);
  });

  it("hides the message of a plain Error with a secret-looking message", () => {
    const res = run(handle, new Error("connect ECONNREFUSED postgresql://user:hunter2@db:5432/app"));
    expect(res.status).toHaveBeenCalledWith(500);
    expect(body(res)).toEqual({ status: 500, success: false, message: "Internal Server Error" });
    expect(JSON.stringify(body(res))).not.toContain("hunter2");
    // real error is still logged server-side
    expect(errorLog).toHaveBeenCalled();
  });

  it("hides an unmapped Prisma error", () => {
    const perr = new PrismaClientKnownRequestError('Invalid `prisma.user.findMany()` invocation: column "ssn" does not exist', {
      code: "P2022",
      clientVersion: "7.0.0",
    });
    const res = run(handle, perr);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(body(res).message).toBe("Internal Server Error");
  });

  it("hides TypeError and non-Error throws", () => {
    expect(body(run(handle, new TypeError("Cannot read properties of undefined"))).message).toBe("Internal Server Error");
    expect(body(run(handle, "boom: token=abc")).message).toBe("Internal Server Error");
  });
});
