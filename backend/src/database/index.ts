// src/database/index.ts
import { Logger } from "../utils/logger";
import { MongoDatabase } from "./mongo";
import { PostgresDatabase } from "./postgres";
import { prismaSecondary } from "../lib/prismaSecondary";
import { ENV } from "../config/env";

export class DatabaseManager {
  private static instance: DatabaseManager;
  private mongoDb: MongoDatabase;
  private postgresDb: PostgresDatabase;
  private logger: Logger;

  private constructor() {
    this.mongoDb = MongoDatabase.getInstance();
    this.postgresDb = PostgresDatabase.getInstance();
    this.logger = Logger.getInstance();
  }

  // Singleton pattern to get the DatabaseManager instance
  public static getInstance(): DatabaseManager {
    if (!DatabaseManager.instance) {
      DatabaseManager.instance = new DatabaseManager();
    }
    return DatabaseManager.instance;
  }

  // Connect to all databases
  public async connect(): Promise<void> {
    const connections: Promise<void>[] = [
      this.mongoDb.connect(),
      this.postgresDb.connect(),
    ];

    if (ENV.DATABASE_URL_POSTGRES_SECONDARY) {
      connections.push(prismaSecondary.$connect());
    }

    await Promise.all(connections);
    this.logger.info("🚀 All databases connected!");
  }

  // Disconnect from all databases
  public async disconnect(): Promise<void> {
    const disconnections: Promise<void>[] = [
      this.mongoDb.disconnect(),
      this.postgresDb.disconnect(),
    ];

    if (ENV.DATABASE_URL_POSTGRES_SECONDARY) {
      disconnections.push(prismaSecondary.$disconnect());
    }

    await Promise.allSettled(disconnections);
    this.logger.info("🔌 All databases disconnected.");
  }

  // Expose Prisma client from Postgres
  public get prisma() {
    return this.postgresDb.prisma;
  }

  // Expose secondary Prisma client
  public get prismaSecondary() {
    return prismaSecondary;
  }

  // Expose MongoDB instance if needed
  public get mongo() {
    return this.mongoDb;
  }
}
