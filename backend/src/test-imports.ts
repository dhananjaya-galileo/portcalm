console.log("1. Starting import test...");

let logger: any = null;

try {
  console.log("2. Importing ENV...");
  const { ENV } = require("./config/env");
  console.log("ENV imported:", ENV);
} catch (e) {
  console.error("ENV import failed:", e);
  process.exit(1);
}

try {
  console.log("3. Importing Logger...");
  const { Logger } = require("./utils/logger");
  logger = Logger.getInstance();
  console.log("Logger imported");
} catch (e) {
  console.error("Logger import failed:", e);
  process.exit(1);
}

try {
  logger.info("4. Importing DatabaseManager...");
  const { DatabaseManager: _DatabaseManager } = require("./database");
  logger.info("DatabaseManager imported");
} catch (e) {
  logger.error("DatabaseManager import failed:", e);
  process.exit(1);
}

try {
  logger.info("5. Importing App...");
  const { App: _App } = require("./app");
  logger.info("App imported");
} catch (e) {
  logger.error("App import failed:", e);
  process.exit(1);
}

logger.info("All imports successful!");
