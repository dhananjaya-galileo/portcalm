// Regression for audit finding 45: the multer error handler must not forward
// raw library / OS error text to the client.
import { describe, it, expect, vi, beforeEach } from "vitest";
import multer from "multer";

const log = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("../../utils/logger", () => ({
  Logger: { getInstance: () => ({ error: log.error, info: vi.fn(), warn: vi.fn() }) },
  logger: { error: log.error, info: vi.fn(), warn: vi.fn() },
  default: { error: log.error, info: vi.fn(), warn: vi.fn() },
}));
vi.mock("../../lib/prisma", () => ({ prisma: {} }));

import { createHandleMulterError } from "../upload.middleware";
import ErrorHandler from "../errorHandler.middleware";

const makeRes = () => {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
};

describe("createHandleMulterError (audit finding 45)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("maps LIMIT_FILE_SIZE to a fixed message using the configured limit", () => {
    const res = makeRes();
    createHandleMulterError(7)(new multer.MulterError("LIMIT_FILE_SIZE"), {}, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      error: "File too large. Maximum size is 7MB per file.",
    });
  });

  it("maps LIMIT_FILE_COUNT to a fixed message", () => {
    const res = makeRes();
    createHandleMulterError()(new multer.MulterError("LIMIT_FILE_COUNT"), {}, res, vi.fn());
    expect(res.json.mock.calls[0][0].error).toBe("Too many files. Maximum is 20 files total.");
  });

  it("returns our own ErrorHandler message and status", () => {
    const res = makeRes();
    createHandleMulterError()(new ErrorHandler("Only PDF allowed", 415), {}, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(415);
    expect(res.json.mock.calls[0][0].error).toBe("Only PDF allowed");
  });

  it("hides raw errors (paths, OS codes) behind a generic message and logs them server-side", () => {
    const res = makeRes();
    const raw = new Error("ENOENT: no such file or directory, open '/srv/app/uploads/tmp/abc'");
    createHandleMulterError()(raw, {}, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ success: false, error: "Error uploading file." });
    expect(JSON.stringify(res.json.mock.calls)).not.toMatch(/ENOENT|\/srv\/app/);
    expect(log.error).toHaveBeenCalledTimes(1);
    expect(String(log.error.mock.calls[0][0])).toMatch(/ENOENT/);
  });

  it("calls next() when there is no error", () => {
    const next = vi.fn();
    createHandleMulterError()(undefined, {}, makeRes(), next);
    expect(next).toHaveBeenCalled();
  });
});
