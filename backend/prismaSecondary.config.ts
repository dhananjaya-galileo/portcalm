import "dotenv/config";
import { defineConfig, env } from "prisma/config";
import path from "node:path";

export default defineConfig({
  schema: path.join("prismaSecondary"),
  migrations: {
    path: "prismaSecondary/migrations",
  },
  datasource: {
    url: env("DATABASE_URL_POSTGRES_SECONDARY"),
  },
});
