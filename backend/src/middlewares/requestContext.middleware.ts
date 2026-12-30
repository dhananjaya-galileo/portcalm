import type { Request, Response, NextFunction } from "express";
import { UAParser } from "ua-parser-js";
import geoip from "geoip-lite";
import { requestContext, type DeviceInfo, type LocationInfo } from "../context/requestContext";

function extractIp(req: Request): string | undefined {
  // `req.ip` already follows the proxy settings (and CF-Connecting-IP when enabled in
  // app.ts). The first X-Forwarded-For entry is whatever the client sent, so it is not read.
  const raw = req.ip ?? req.socket?.remoteAddress ?? "";

  // Normalize IPv4-mapped IPv6 (e.g. ::ffff:192.168.1.1 → 192.168.1.1)
  if (raw.startsWith("::ffff:")) return raw.slice(7);

  // Normalize IPv6 loopback to familiar form
  if (raw === "::1") return "127.0.0.1";

  return raw || undefined;
}

function parseDeviceInfo(userAgent?: string): DeviceInfo | undefined {
  if (!userAgent) return undefined;

  const parser = new UAParser(userAgent);
  const browser = parser.getBrowser();
  const os = parser.getOS();
  const device = parser.getDevice();

  return {
    browser: browser.name,
    browserVersion: browser.version,
    os: os.name,
    osVersion: os.version,
    deviceType: device.type ?? "desktop",
    deviceVendor: device.vendor,
    deviceModel: device.model,
  };
}

function lookupLocation(ip?: string): LocationInfo | undefined {
  if (!ip || ip === "127.0.0.1" || ip === "::1") return undefined;

  const geo = geoip.lookup(ip);
  if (!geo) return undefined;

  return {
    country: geo.country,
    region: geo.region,
    city: geo.city,
    timezone: geo.timezone,
    ll: geo.ll as [number, number],
  };
}

export function requestContextMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  const ip = extractIp(req);
  const userAgent = req.headers["user-agent"];

  requestContext.run(
    {
      user: (req as any).user,
      ip,
      userAgent,
      referer: req.headers["referer"],
      path: req.originalUrl,
      method: req.method,
      deviceInfo: parseDeviceInfo(userAgent),
      location: lookupLocation(ip),
    },
    next
  );
}
