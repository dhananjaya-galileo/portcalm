// src/database/PostgresDatabase.ts

// import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { ENV } from "../config/env";
import { Logger } from "../utils/logger"
import { PrismaClient } from "../../prisma/generated/prisma/client";

export class PostgresDatabase {
  private static instance: PostgresDatabase;
  private logger: Logger;

  private pool: Pool;
  private adapter: PrismaPg;
  public prisma: PrismaClient;

  private isConnected = false;

  private constructor() {
    this.pool = new Pool({
      connectionString: process.env.DATABASE_URL,
    });

    this.adapter = new PrismaPg(this.pool);

    this.prisma = new PrismaClient({
      adapter: this.adapter,
      log: ENV.isDevelopment ? ["query", "info", "warn", "error"] : ["error"],
    });

    this.logger = Logger.getInstance();
  }

  /**
   * Get the singleton instance of PostgresDatabase
   */
  public static getInstance(): PostgresDatabase {
    if (!PostgresDatabase.instance) {
      PostgresDatabase.instance = new PostgresDatabase();
    }
    return PostgresDatabase.instance;
  }

  /**
   * Connect to PostgreSQL if not already connected
   */
  public async connect(): Promise<void> {
    if (this.isConnected) {
      this.logger.info("✅ PostgreSQL already connected")
      return;
    }

    try {
      await this.prisma.$connect();
      this.isConnected = true;
      this.logger.info("✅ PostgreSQL connected successfully");
    } catch (error) {
      this.logger.error("❌ Failed to connect to PostgreSQL:", error);
      throw error;
    }
  }

  /**
   * Gracefully disconnect from PostgreSQL
   */
  public async disconnect(): Promise<void> {
    if (!this.isConnected) {
      this.logger.info("🔌 PostgreSQL already disconnected");
      return;
    }

    try {
      await this.prisma.$disconnect();
      this.isConnected = false;
      this.logger.info("🔌 PostgreSQL disconnected successfully");
    } catch (error) {
      this.logger.error("❌ Error disconnecting from PostgreSQL:", error);
      throw error;
    }
  }

  /**
   * Check current connection status
   */
  public get connected(): boolean {
    return this.isConnected;
  }

  /**
   * Optional: Close the underlying PG pool (useful for tests or full cleanup)
   */
  public async closePool(): Promise<void> {
    await this.pool.end();
    this.logger.info("🗑️ PostgreSQL pool terminated");
  }
}
