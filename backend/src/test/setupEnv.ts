// Fake configuration for unit tests, so the suite runs on any machine without a
// .env file and never touches real services. Values are placeholders only.
// Set before any module loads config/env.ts (dotenv does not override these).
const fake: Record<string, string> = {
  NODE_ENV: "development",
  DATABASE_URL_POSTGRES: "postgresql://test:test@localhost:5432/test",
  DATABASE_URL_POSTGRES_SECONDARY: "postgresql://test:test@localhost:5432/test_audit",
  JWT_SECRET:"test-jwt-secret-not-real",
  BODY_SIZE_LIMIT: "1mb",
  CORS_ORIGIN: "http://localhost:3000",
  BREVO_API_KEY: "test",
  BREVO_SENDER_EMAIL: "test@example.invalid",
  BREVO_SENDER_NAME: "Test",
  BREVO_WEBHOOK_TOKEN: "test",
  WP_USERNAME: "test",
  WP_PASSWORD: "test",
  REDIS_HOST: "localhost",
  REDIS_PORT: "6379",
  FRONTEND_URL: "http://localhost:3000",
  AWS_ACCESS_KEY_ID: "test",
  AWS_SECRET_ACCESS_KEY: "test",
  AWS_BUCKET_NAME: "test-bucket",
  AWS_BUCKET_PREFIX: "test",
  AWS_REGION: "ap-southeast-1",
};
for (const [key, value] of Object.entries(fake)) process.env[key] = value;
