export interface GatewayConfig {
  gatewaySecret: string;
  targetUrl: string;
  frontendOrigins: string[];
}

const REQUIRED = ["GATEWAY_SECRET", "TARGET_URL", "FRONTEND_URL"] as const;

/**
 * Reads and validates the environment the gateway needs.
 * Throws an error naming every missing variable (never their values).
 * FRONTEND_URL may hold several origins separated by commas.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): GatewayConfig {
  const missing = REQUIRED.filter((name) => !env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(
      `Gateway cannot start: missing required environment variable(s): ${missing.join(", ")}`
    );
  }

  const frontendOrigins = env.FRONTEND_URL!.split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  if (frontendOrigins.length === 0) {
    throw new Error(
      "Gateway cannot start: FRONTEND_URL contains no usable origin"
    );
  }

  return {
    gatewaySecret: env.GATEWAY_SECRET!,
    targetUrl: env.TARGET_URL!,
    frontendOrigins,
  };
}
