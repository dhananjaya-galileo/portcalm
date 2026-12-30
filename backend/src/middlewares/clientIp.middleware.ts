import { isIP } from "net";
import type { NextFunction, Request, Response } from "express";

/**
 * Behind Cloudflare, `X-Forwarded-For` is APPENDED to, not replaced: a client can send
 * `X-Forwarded-For: 1.2.3.4` and with `trust proxy: 1` Express resolves `req.ip` to that
 * planted value. Cloudflare always sets `CF-Connecting-IP` to the real connecting address
 * and never carries client-supplied values in it.
 *
 * When enabled, a valid `CF-Connecting-IP` becomes `req.ip`, so every later reader (rate
 * limiter, logs, audit, request context) sees the real client address. Only enable it
 * when the backend is reachable through Cloudflare alone; otherwise anyone who can reach
 * the server directly could send the header themselves.
 */
export const useCloudflareClientIp =
  (enabled: boolean) => (req: Request, _res: Response, next: NextFunction) => {
    if (enabled) {
      const header = req.headers["cf-connecting-ip"];
      const value = (Array.isArray(header) ? header[0] : header)?.trim();
      if (value && isIP(value)) {
        Object.defineProperty(req, "ip", { value, configurable: true, enumerable: true });
      }
    }
    next();
  };
