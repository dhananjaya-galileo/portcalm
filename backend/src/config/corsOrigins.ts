// Origins the browser may call the API from. Always an explicit list: never `true`
// (reflect any Origin) and never "*", because credentials (cookies) are allowed.
const DEV_DEFAULTS = ["http://localhost:3000", "http://localhost:3001"];

const split = (value: string | undefined): string[] =>
  (value ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter((o) => o && o !== "*");

export const resolveCorsOrigins = (
  corsOrigin: string,
  frontendUrl: string | undefined,
  isDevelopment: boolean,
): string[] => {
  const configured = split(corsOrigin);
  if (!isDevelopment) return configured;
  // Development: a "*" in CORS_ORIGIN no longer reflects every origin. The frontend
  // URL and localhost are allowed instead, so a mislabelled environment cannot fall open.
  return [...new Set([...configured, ...split(frontendUrl), ...DEV_DEFAULTS])];
};
