// src/config/env.ts - Triggering nodemon restart
import { z } from "zod";
import "dotenv/config";

class EnvConfig {
  private static instance: EnvConfig;

  private readonly schema = z.object({
    NODE_ENV: z
      .enum(["development", "production", "uat"])
      .default("development"),
    PORT: z.coerce.number().default(3000),
    DATABASE_URL_MONGODB: z.string().url().optional(),
    AUDIT_LOG_STORAGE: z.enum(["mongo", "postgres"]).default("postgres"),
    DATABASE_URL_POSTGRES: z.string().url(),
    DATABASE_URL_POSTGRES_SECONDARY: z.string().url().optional(),
    JWT_SECRET: z.string(),
    BODY_SIZE_LIMIT: z.string(),
    CORS_ORIGIN: z.string(),
    JWT_EXPIRES_IN: z.string().default("15m"),
    RESET_PASSWORD_EXPIRES_IN: z.coerce.number().default(1), //hours
    EMAIL_PROVIDER: z.enum(["brevo", "resend"]).default("brevo"),
    BREVO_API_KEY: z.string(),
    BREVO_SENDER_EMAIL: z.string(),
    BREVO_SENDER_NAME: z.string(),
    BREVO_WEBHOOK_TOKEN: z.string(), // shared secret Brevo appends as ?token= on webhook calls
    RESEND_API_KEY: z.string().optional(),
    RESEND_SENDER_EMAIL: z.string().optional(),
    RESEND_SENDER_NAME: z.string().optional(),
    // Ops alerts. Must not go through Brevo: they fire precisely when Brevo is not delivering.
    // Email goes through AWS SES; the chat webhook (Slack / Google Chat) is optional.
    OPS_ALERT_EMAILS: z
      .string()
      .default("")
      .transform((v) => v.split(",").map((e) => e.trim()).filter(Boolean)),
    OPS_ALERT_FROM: z.string().default("Sonar Alerts <alerts@portcitybpo.lk>"),
    OPS_ALERT_WEBHOOK_URL: z.string().url().optional(),
    BREVO_CREDIT_ALERT_THRESHOLD: z.coerce.number().default(2000),
    EMAIL_BACKLOG_ALERT_THRESHOLD: z.coerce.number().default(200),
    EMAIL_HOST: z.string().optional(),
    EMAIL_PORT: z.coerce.number().optional(),
    EMAIL_USER: z.string().optional(),
    EMAIL_PASS: z.string().optional(),
    EMAIL_FROM: z.string().optional(),
    WP_URL: z.string().url().optional(),
    WP_USERNAME: z.string().trim(),
    WP_PASSWORD: z.string().trim(),
    REDIS_HOST: z.string(),
    REDIS_PORT: z.string(),
    FRONTEND_URL: z.string(),
    GATEWAY_SECRET: z.string().optional(),
    REDIS_PASSWORD: z.string().optional(),
    AWS_ACCESS_KEY_ID: z.string(),
    AWS_SECRET_ACCESS_KEY: z.string(),
    AWS_BUCKET_NAME: z.string(),
    AWS_BUCKET_PREFIX: z.string(),
    AWS_REGION: z.string(),
    LOGO_URL: z
      .string()
      .default(
        "https://sonar-buckets.s3.ap-southeast-1.amazonaws.com/sonar/assets/PortCityBpo.png",
      ),
    ENABLE_INACTIVE_EMPLOYEE_SEEDER: z
      .string()
      .default("false")
      .transform((v) => v === "true"),
    ENABLE_DIVISION_ER_JOINING_DATE_BACKFILL_SEEDER: z
      .string()
      .default("false")
      .transform((v) => v === "true"),
    ENABLE_EMPLOYEE_JOINING_DATE_BACKFILL_SEEDER: z
      .string()
      .default("false")
      .transform((v) => v === "true"),
    ENABLE_EXPAT_HEALTH_CHECK_DATE_BACKFILL_SEEDER: z
      .string()
      .default("false")
      .transform((v) => v === "true"),
    // Document owner check (F-01). "log" records would-be denials only;
    // "enforce" returns 403. Flip to "enforce" once the logs are clean.
    DOCUMENT_ACCESS_MODE: z.enum(["log", "enforce"]).default("log"),
    ENABLE_REPORT_SCHEDULE_EMAIL: z
      .string()
      .default("false")
      .transform((v) => v === "true"),
    // When true, BrevoMailerService logs instead of sending via Brevo. Local/dev only.
    EMAIL_SIMULATE_LOCALLY: z
      .string()
      .default("false")
      .transform((v) => v === "true"),
    LOGIN_MAX_ATTEMPTS: z.coerce.number().default(4),
    // Request rate limits (see security/rateLimiter.ts). Counted per 15 minutes by default.
    RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().min(1).default(15),
    // Ceiling per IP address (high on purpose: many users can share one office address)
    RATE_LIMIT_IP_MAX: z.coerce.number().int().min(1).default(100),
    // Failed logins per IP + email, and password-reset requests per IP + email
    RATE_LIMIT_LOGIN_ATTEMPTS: z.coerce.number().int().min(1).default(10),
    RATE_LIMIT_FORGOT_REQUESTS: z.coerce.number().int().min(1).default(5),
    // Multiplies every limit above (test environments with many testers on one address)
    RATE_LIMIT_MULTIPLIER: z.coerce.number().min(1).default(1),
    // "redis" shares counters between instances and survives restarts; "memory" is per process
    RATE_LIMIT_STORE: z.enum(["redis", "memory"]).default("redis"),
    // true only when the backend is reachable through Cloudflare alone (see clientIp.middleware.ts)
    TRUST_CF_CONNECTING_IP: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
    LOGIN_BLOCK_DURATION_HOURS: z.coerce.number().default(24),
    FORGOT_PASSWORD_COOLDOWN_MINUTES: z.coerce.number().default(15),
    SESSION_IDLE_TIMEOUT_MINUTES: z.coerce.number().default(30),
    SESSION_ABSOLUTE_TIMEOUT_HOURS: z.coerce.number().default(8),
    SESSION_ABSOLUTE_TIMEOUT_HOURS_REMEMBER_ME: z.coerce.number().default(168),
    /** How long (seconds) a browser tab is considered open without a heartbeat. */
    SESSION_PRESENCE_TIMEOUT_SECONDS: z.coerce.number().default(90),
    TURNSTILE_SECRET_KEY: z.string().optional(),
    EMAIL_UPDATE_COOLDOWN_HOURS: z.coerce.number().default(24),
    LE_BATCH_MAX_SIZE: z.coerce.number().default(10),
    PCEC_BATCH_MAX_SIZE: z.coerce.number().default(30),
  });

  public readonly NODE_ENV: "development" | "production" | "uat";
  public readonly PORT: number;
  public readonly DATABASE_URL_MONGODB: string | undefined;
  public readonly AUDIT_LOG_STORAGE!: "mongo" | "postgres";
  public readonly DATABASE_URL_POSTGRES: string;
  public readonly DATABASE_URL_POSTGRES_SECONDARY: string | undefined;
  public readonly JWT_SECRET: string;
  public readonly BODY_SIZE_LIMIT: string;
  public readonly CORS_ORIGIN: string;
  public readonly JWT_EXPIRES_IN: string;
  public readonly EMAIL_PROVIDER: "brevo" | "resend";
  public readonly BREVO_API_KEY: string;
  public readonly BREVO_SENDER_EMAIL: string;
  public readonly BREVO_SENDER_NAME: string;
  public readonly BREVO_WEBHOOK_TOKEN: string;
  public readonly RESEND_API_KEY: string | undefined;
  public readonly RESEND_SENDER_EMAIL: string | undefined;
  public readonly RESEND_SENDER_NAME: string | undefined;
  public readonly OPS_ALERT_EMAILS: string[];
  public readonly OPS_ALERT_FROM: string;
  public readonly OPS_ALERT_WEBHOOK_URL: string | undefined;
  public readonly BREVO_CREDIT_ALERT_THRESHOLD: number;
  public readonly EMAIL_BACKLOG_ALERT_THRESHOLD: number;
  public readonly EMAIL_HOST: string | undefined;
  public readonly EMAIL_PORT: number | undefined;
  public readonly EMAIL_USER: string | undefined;
  public readonly EMAIL_PASS: string | undefined;
  public readonly EMAIL_FROM: string | undefined;
  public readonly WP_URL: string | undefined;
  public readonly WP_USERNAME: string;
  public readonly WP_PASSWORD: string;
  public readonly RESET_PASSWORD_EXPIRES_IN: number;
  public readonly REDIS_HOST: string;
  public readonly REDIS_PORT: string;
  public readonly FRONTEND_URL: string;
  public readonly GATEWAY_SECRET: string | undefined;
  public readonly REDIS_PASSWORD: string | undefined;
  public readonly AWS_ACCESS_KEY_ID: string;
  public readonly AWS_SECRET_ACCESS_KEY: string;
  public readonly AWS_BUCKET_NAME: string;
  public readonly AWS_BUCKET_PREFIX: string;
  public readonly AWS_REGION: string;

  public readonly isDevelopment: boolean;
  public readonly isProduction: boolean;
  public readonly isTest: boolean;

  public readonly LOGO_URL: string;
  public readonly ENABLE_INACTIVE_EMPLOYEE_SEEDER: boolean;
  public readonly ENABLE_DIVISION_ER_JOINING_DATE_BACKFILL_SEEDER: boolean;
  public readonly ENABLE_EMPLOYEE_JOINING_DATE_BACKFILL_SEEDER: boolean;
  public readonly ENABLE_EXPAT_HEALTH_CHECK_DATE_BACKFILL_SEEDER: boolean;
  public readonly ENABLE_REPORT_SCHEDULE_EMAIL: boolean;
  public readonly DOCUMENT_ACCESS_MODE: "log" | "enforce";
  public readonly EMAIL_SIMULATE_LOCALLY: boolean;
  public readonly LOGIN_MAX_ATTEMPTS: number;
  public readonly RATE_LIMIT_WINDOW_MINUTES: number;
  public readonly RATE_LIMIT_IP_MAX: number;
  public readonly RATE_LIMIT_LOGIN_ATTEMPTS: number;
  public readonly RATE_LIMIT_FORGOT_REQUESTS: number;
  public readonly RATE_LIMIT_MULTIPLIER: number;
  public readonly RATE_LIMIT_STORE: "redis" | "memory";
  public readonly TRUST_CF_CONNECTING_IP: boolean;
  public readonly LOGIN_BLOCK_DURATION_HOURS: number;
  public readonly FORGOT_PASSWORD_COOLDOWN_MINUTES: number;
  public readonly SESSION_IDLE_TIMEOUT_MINUTES: number;
  public readonly SESSION_ABSOLUTE_TIMEOUT_HOURS: number;
  public readonly SESSION_ABSOLUTE_TIMEOUT_HOURS_REMEMBER_ME: number;
  public readonly SESSION_PRESENCE_TIMEOUT_SECONDS: number;
  public readonly TURNSTILE_SECRET_KEY: string | undefined;
  public readonly EMAIL_UPDATE_COOLDOWN_HOURS!: number;
  public readonly LE_BATCH_MAX_SIZE: number;
  public readonly PCEC_BATCH_MAX_SIZE!: number;

  private constructor() {
    const parsed = this.schema.safeParse(process.env);

    if (!parsed.success) {
      console.error("❌ Invalid or missing environment variables:\n");
      parsed.error.issues.forEach((issue) => {
        const path = issue.path.length > 0 ? issue.path.join(".") : "(root)";
        console.error(`   • ${path}: ${issue.message}`);
      });
      console.error("\n   Fix the issues above and restart the server.");
      process.exit(1);
    }

    const data = parsed.data;

    // Cross-field validation
    if (data.AUDIT_LOG_STORAGE === "mongo" && !data.DATABASE_URL_MONGODB) {
      console.error(
        "❌ AUDIT_LOG_STORAGE is set to 'mongo' but DATABASE_URL_MONGODB is not provided.\n" +
          "   Either set DATABASE_URL_MONGODB or change AUDIT_LOG_STORAGE to 'postgres'.",
      );
      process.exit(1);
    }

    if (
      data.AUDIT_LOG_STORAGE === "postgres" &&
      !data.DATABASE_URL_POSTGRES_SECONDARY
    ) {
      console.error(
        "❌ AUDIT_LOG_STORAGE is set to 'postgres' but DATABASE_URL_POSTGRES is not provided.\n" +
          "   Either set DATABASE_URL_POSTGRES or change AUDIT_LOG_STORAGE to 'mongo'.",
      );
      process.exit(1);
    }

    if (
      data.EMAIL_PROVIDER === "resend" &&
      (!data.RESEND_API_KEY || !data.RESEND_SENDER_EMAIL)
    ) {
      console.error(
        "❌ EMAIL_PROVIDER is set to 'resend' but RESEND_API_KEY / RESEND_SENDER_EMAIL is not provided.\n" +
          "   Either set both or change EMAIL_PROVIDER to 'brevo'.",
      );
      process.exit(1);
    }

    // In production every request must come through the gateway, which proves it by
    // sending this secret. Without a secret on the backend the check cannot work, so
    // refuse to start rather than let requests through.
    if (data.NODE_ENV === "production" && !data.GATEWAY_SECRET?.trim()) {
      console.error(
        "❌ GATEWAY_SECRET is not set in production. The backend only accepts requests that " +
          "carry the gateway's secret.\n" +
          "   Set the same GATEWAY_SECRET on the gateway and the backend.",
      );
      process.exit(1);
    }

    // CORS is configured with credentials: true (see app.ts), so a wildcard origin
    // outside development would reflect any Origin header for credentialed
    // requests — effectively no CORS protection at all. Only an explicit,
    // comma-separated allowlist is a legal value in real environments.
    if (data.NODE_ENV !== "development" && data.CORS_ORIGIN.trim() === "*") {
      console.error(
        "❌ CORS_ORIGIN is '*' outside development. With credentials enabled this allows " +
          "any origin to make credentialed requests.\n" +
          "   Set CORS_ORIGIN to an explicit comma-separated allowlist of trusted origins.",
      );
      process.exit(1);
    }

    this.NODE_ENV = data.NODE_ENV;
    this.PORT = data.PORT;
    this.DATABASE_URL_MONGODB = data.DATABASE_URL_MONGODB;
    this.AUDIT_LOG_STORAGE = data.AUDIT_LOG_STORAGE;
    this.DATABASE_URL_POSTGRES = data.DATABASE_URL_POSTGRES;
    this.DATABASE_URL_POSTGRES_SECONDARY = data.DATABASE_URL_POSTGRES_SECONDARY;
    this.JWT_SECRET = data.JWT_SECRET;
    this.BODY_SIZE_LIMIT = data.BODY_SIZE_LIMIT;
    this.CORS_ORIGIN = data.CORS_ORIGIN;
    this.JWT_EXPIRES_IN = data.JWT_EXPIRES_IN;
    this.EMAIL_PROVIDER = data.EMAIL_PROVIDER;
    this.BREVO_API_KEY = data.BREVO_API_KEY;
    this.BREVO_SENDER_EMAIL = data.BREVO_SENDER_EMAIL;
    this.BREVO_SENDER_NAME = data.BREVO_SENDER_NAME;
    this.BREVO_WEBHOOK_TOKEN = data.BREVO_WEBHOOK_TOKEN;
    this.RESEND_API_KEY = data.RESEND_API_KEY;
    this.RESEND_SENDER_EMAIL = data.RESEND_SENDER_EMAIL;
    this.RESEND_SENDER_NAME = data.RESEND_SENDER_NAME;
    this.OPS_ALERT_EMAILS = data.OPS_ALERT_EMAILS;
    this.OPS_ALERT_FROM = data.OPS_ALERT_FROM;
    this.OPS_ALERT_WEBHOOK_URL = data.OPS_ALERT_WEBHOOK_URL;
    this.BREVO_CREDIT_ALERT_THRESHOLD = data.BREVO_CREDIT_ALERT_THRESHOLD;
    this.EMAIL_BACKLOG_ALERT_THRESHOLD = data.EMAIL_BACKLOG_ALERT_THRESHOLD;
    this.EMAIL_HOST = data.EMAIL_HOST;
    this.EMAIL_PORT = data.EMAIL_PORT;
    this.EMAIL_USER = data.EMAIL_USER;
    this.EMAIL_PASS = data.EMAIL_PASS;
    this.EMAIL_FROM = data.EMAIL_FROM;
    this.WP_URL = data.WP_URL;
    this.WP_USERNAME = data.WP_USERNAME;
    this.WP_PASSWORD = data.WP_PASSWORD;
    this.RESET_PASSWORD_EXPIRES_IN = data.RESET_PASSWORD_EXPIRES_IN;
    this.REDIS_HOST = data.REDIS_HOST;
    this.REDIS_PORT = data.REDIS_PORT;
    this.FRONTEND_URL = data.FRONTEND_URL;
    this.GATEWAY_SECRET = data.GATEWAY_SECRET?.trim() || undefined;
    this.REDIS_PASSWORD = data.REDIS_PASSWORD;

    this.AWS_ACCESS_KEY_ID = data.AWS_ACCESS_KEY_ID;
    this.AWS_SECRET_ACCESS_KEY = data.AWS_SECRET_ACCESS_KEY;
    this.AWS_BUCKET_NAME = data.AWS_BUCKET_NAME;
    this.AWS_BUCKET_PREFIX = data.AWS_BUCKET_PREFIX;
    this.AWS_REGION = data.AWS_REGION;

    this.isDevelopment = this.NODE_ENV === "development";
    this.isProduction = this.NODE_ENV === "production";
    this.isTest = this.NODE_ENV === "uat";

    this.LOGO_URL = data.LOGO_URL;
    this.ENABLE_INACTIVE_EMPLOYEE_SEEDER = data.ENABLE_INACTIVE_EMPLOYEE_SEEDER;
    this.ENABLE_DIVISION_ER_JOINING_DATE_BACKFILL_SEEDER =
      data.ENABLE_DIVISION_ER_JOINING_DATE_BACKFILL_SEEDER;
    this.ENABLE_EMPLOYEE_JOINING_DATE_BACKFILL_SEEDER =
      data.ENABLE_EMPLOYEE_JOINING_DATE_BACKFILL_SEEDER;
    this.ENABLE_EXPAT_HEALTH_CHECK_DATE_BACKFILL_SEEDER =
      data.ENABLE_EXPAT_HEALTH_CHECK_DATE_BACKFILL_SEEDER;
    this.ENABLE_REPORT_SCHEDULE_EMAIL = data.ENABLE_REPORT_SCHEDULE_EMAIL;
    this.DOCUMENT_ACCESS_MODE = data.DOCUMENT_ACCESS_MODE;
    this.EMAIL_SIMULATE_LOCALLY = data.EMAIL_SIMULATE_LOCALLY;
    this.LOGIN_MAX_ATTEMPTS = data.LOGIN_MAX_ATTEMPTS;
    this.RATE_LIMIT_WINDOW_MINUTES = data.RATE_LIMIT_WINDOW_MINUTES;
    this.RATE_LIMIT_IP_MAX = data.RATE_LIMIT_IP_MAX;
    this.RATE_LIMIT_LOGIN_ATTEMPTS = data.RATE_LIMIT_LOGIN_ATTEMPTS;
    this.RATE_LIMIT_FORGOT_REQUESTS = data.RATE_LIMIT_FORGOT_REQUESTS;
    this.RATE_LIMIT_MULTIPLIER = data.RATE_LIMIT_MULTIPLIER;
    this.RATE_LIMIT_STORE = data.RATE_LIMIT_STORE;
    this.TRUST_CF_CONNECTING_IP = data.TRUST_CF_CONNECTING_IP;
    this.LOGIN_BLOCK_DURATION_HOURS = data.LOGIN_BLOCK_DURATION_HOURS;
    this.FORGOT_PASSWORD_COOLDOWN_MINUTES =
      data.FORGOT_PASSWORD_COOLDOWN_MINUTES;
    this.SESSION_IDLE_TIMEOUT_MINUTES = data.SESSION_IDLE_TIMEOUT_MINUTES;
    this.SESSION_ABSOLUTE_TIMEOUT_HOURS = data.SESSION_ABSOLUTE_TIMEOUT_HOURS;
    this.SESSION_ABSOLUTE_TIMEOUT_HOURS_REMEMBER_ME =
      data.SESSION_ABSOLUTE_TIMEOUT_HOURS_REMEMBER_ME;
    this.SESSION_PRESENCE_TIMEOUT_SECONDS =
      data.SESSION_PRESENCE_TIMEOUT_SECONDS;
    this.TURNSTILE_SECRET_KEY = data.TURNSTILE_SECRET_KEY;
    this.EMAIL_UPDATE_COOLDOWN_HOURS = data.EMAIL_UPDATE_COOLDOWN_HOURS;
    this.LE_BATCH_MAX_SIZE = data.LE_BATCH_MAX_SIZE;
    this.PCEC_BATCH_MAX_SIZE = data.PCEC_BATCH_MAX_SIZE;
  }

  public static getInstance(): EnvConfig {
    if (!EnvConfig.instance) {
      EnvConfig.instance = new EnvConfig();
    }
    return EnvConfig.instance;
  }
}

export const ENV = EnvConfig.getInstance();

export type EnvType = {
  NODE_ENV: "development" | "production" | "uat";
  PORT: number;
  DATABASE_URL_MONGODB: string;
  DATABASE_URL_POSTGRES: string;
  JWT_SECRET: string;
  BODY_SIZE_LIMIT: string;
  CORS_ORIGIN: string;
  JWT_EXPIRES_IN: string;
  EMAIL_HOST?: string;
  EMAIL_PORT?: number;
  EMAIL_USER?: string;
  EMAIL_PASS?: string;
  EMAIL_FROM?: string;
  BASE_URL: string;
  isDevelopment: boolean;
  isProduction: boolean;
  isTest: boolean;
};
