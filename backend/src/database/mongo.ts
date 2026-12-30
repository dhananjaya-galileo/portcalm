// src/database/MongoDatabase.ts

import mongoose from "mongoose";
import { ENV } from "../config/env";
import { Logger } from "../utils/logger";

export class MongoDatabase {
  private static instance: MongoDatabase;
  private logger = Logger.getInstance();

  private isConnected = false;

  private constructor() {
    // Private constructor to enforce singleton
  }

  /**
   * Get the singleton instance of MongoDatabase
   */
  public static getInstance(): MongoDatabase {
    if (!MongoDatabase.instance) {
      MongoDatabase.instance = new MongoDatabase();
    }
    return MongoDatabase.instance;
  }

  /**
   * Connect to MongoDB if not already connected
   */
  public async connect(): Promise<void> {
    if (ENV.AUDIT_LOG_STORAGE !== "mongo") {
      this.logger.info("AUDIT_LOG_STORAGE is not 'mongo' — skipping MongoDB connection");
      return;
    }

    if (!ENV.DATABASE_URL_MONGODB) {
      this.logger.warn("⚠️ DATABASE_URL_MONGODB not set — skipping MongoDB connection");
      return;
    }

    if (this.isConnected) {
      this.logger.info("✅ MongoDB already connected");
      return;
    }

    try {
      const dbName =
        new URL(ENV.DATABASE_URL_MONGODB).searchParams.get("appName") ||
        undefined;

      await mongoose.connect(ENV.DATABASE_URL_MONGODB, {
        dbName,
      });

      this.isConnected = true;
      this.logger.info("✅ MongoDB connected successfully");

      // Set up event listeners
      mongoose.connection.on("disconnected", () => {
        this.logger.warn("⚠️ MongoDB disconnected");
        this.isConnected = false;
      });

      mongoose.connection.on("error", (err) => {
        this.logger.error("❌ MongoDB connection error:", err);
      });

      mongoose.connection.on("reconnected", () => {
        this.logger.info("🔄 MongoDB reconnected");
        this.isConnected = true;
      });
    } catch (error) {
      mongoose.set("bufferCommands", false);
      this.logger.error(
        "❌ Failed to connect to MongoDB — audit logs will not be saved until MongoDB is available:",
        error,
      );
    }
  }

  /**
   * Gracefully disconnect from MongoDB
   */
  public async disconnect(): Promise<void> {
    if (!this.isConnected) {
      this.logger.info("🔌 MongoDB already disconnected");
      return;
    }

    try {
      await mongoose.disconnect();
      this.isConnected = false;
      this.logger.info("🔌 MongoDB disconnected successfully");
    } catch (error) {
      this.logger.error("❌ Error disconnecting from MongoDB:", error);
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
   * Get the raw mongoose instance (useful for models, transactions, etc.)
   */
  public get client(): typeof mongoose {
    return mongoose;
  }
}
