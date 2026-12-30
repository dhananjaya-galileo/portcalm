import { describe, expect, it, vi } from "vitest";
import { requireGatewaySecret } from "../gatewaySecret.middleware";

const run = (expected: string | undefined, header?: string | string[]) => {
  const req = { headers: header === undefined ? {} : { "x-gateway-secret": header } } as any;
  const json = vi.fn();
  const res = { status: vi.fn().mockReturnValue({ json }) } as any;
  const next = vi.fn();
  requireGatewaySecret(expected)(req, res, next);
  return { res, json, next };
};

describe("requireGatewaySecret", () => {
  it("lets the request through with the right header", () => {
    const { next, res } = run("s3cret", "s3cret");
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it("rejects a missing header with 403", () => {
    const { next, res } = run("s3cret");
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it("rejects a wrong header, including one of a different length", () => {
    for (const bad of ["wrong!", "s3cret-and-more", ""]) {
      const { next, res } = run("s3cret", bad);
      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(403);
    }
  });

  it("rejects everything when the backend has no secret, even a request with no header", () => {
    for (const expected of [undefined, ""]) {
      const noHeader = run(expected);
      expect(noHeader.next).not.toHaveBeenCalled();
      expect(noHeader.res.status).toHaveBeenCalledWith(403);
      const withHeader = run(expected, "anything");
      expect(withHeader.next).not.toHaveBeenCalled();
    }
  });

  it("uses the first value when the header is repeated", () => {
    expect(run("s3cret", ["s3cret", "x"]).next).toHaveBeenCalledOnce();
    expect(run("s3cret", ["x", "s3cret"]).next).not.toHaveBeenCalled();
  });
});
