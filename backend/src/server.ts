import { App } from "./app";
import { DatabaseManager } from "./database";
import { Logger } from "./utils/logger";
import { ENV } from "./config/env";
import { startProbationCron, processProbationNotifications } from "./jobs/probation.job";
import { startPoliceClearanceReminderCron } from "./jobs/policeClearanceReminder.job";
import { startOfferResponseReminderCron } from "./jobs/offerResponseReminder.job";
import { startOfferAutoWithdrawCron } from "./jobs/offerAutoWithdraw.job";
import { startInvitationLetterExpiryCron } from "./jobs/invitationLetterExpiry.job";
import { startBillingCron } from "./jobs/billing.job";
import { startPayrollCycleAutoCreateCron } from "./jobs/payrollCycleAutoCreate.job";
import { startPayrollConfirmationReminderCron } from "./jobs/payrollConfirmationReminder.job";
import { startContractRenewalCron } from "./jobs/contractRenewal.job";
import { startCandidateArrivalDateReminderCron } from "./jobs/candidateArrivalDateReminder.job";
import { startDocumentReminderCron } from "./jobs/documentReminder.job";
import { startLogArchivalCron } from "./jobs/logArchival.job";
import { startLwdOffboardingCron, processLwdOffboarding } from "./jobs/discontinuationOffboarding.job";
import {
  startInternalTransferActivationCron,
  processScheduledTransferActivations,
} from "./jobs/internalTransferActivation.job";
import { startNotificationCleanupCron } from "./jobs/notificationCleanup.job";
// Disabled until further notice: visa renewal reminder emails paused per client requirement.
// import { startVisaRenewalReminderCron } from "./jobs/visaRenewalReminder.job";
import { startPassportValidityReminderCron } from "./jobs/passportValidityReminder.job";
import { startBalancePeriodReminderCron } from "./jobs/balancePeriodReminder.job";
import { startReportScheduleCron } from "./jobs/reportSchedule.job";
import { startRevenueReportEmailCron } from "./jobs/revenueReportEmail.job";
import { startUnauthorizedAbsenceCron } from "./jobs/unauthorizedAbsence.job";
import { startDivisionAgreementExpiryCron } from "./jobs/divisionAgreementExpiry.job";
import { startClientServiceAgingAlertCron } from "./jobs/clientServiceAgingAlert.job";
import { startEpfTrackingReminderCron } from "./jobs/epfTrackingReminder.job";
import { startHrbpAgingAlertCron } from "./jobs/hrbpAgingAlert.job";
import { startEmailHealthProbeCron, processEmailHealthProbe } from "./jobs/emailHealthProbe.job";
import { startArrivalLetterCron } from "./jobs/arrivalLetterGeneration.job";
import { startArrivalConfirmationReminderCron } from "./jobs/arrivalConfirmationReminder.job";
import { startInductionReminderCron } from "./jobs/inductionReminder.job";
import { initSocket } from "./socket/socket";
import { SeedRunner } from "./seeders/SeedRunner";

export class Server {
  private app: App | null = null;
  private dbManager: DatabaseManager;
  private logger: Logger;
  private serverInstance: any = null;

  constructor() {
    this.logger = Logger.getInstance();
    this.dbManager = DatabaseManager.getInstance();

    // Setup graceful shutdown handlers immediately
    this.setupGracefulShutdown();
  }

  /**
   * Starts the server: connects to databases and starts the HTTP app
   */
  async start(): Promise<void> {
    try {
      // Step 1: Connect to database
      this.logger.info("🔗 Connecting to databases...");
      await this.dbManager.connect();

      // Step 2: Initialize Express app
      this.logger.info("⚡ Initializing Express application...");
      this.app = new App();

      // Step 3: Initialize Socket.io BEFORE starting the server
      this.logger.info("🔌 Initializing Socket.io...");

      // Get the HTTP server from app (not started yet)
      const httpServer = this.app.getHttpServer();

      // Initialize Socket.IO with the HTTP server
      initSocket(httpServer);

      // Step 4: Start HTTP server (now with Socket.IO attached)
      this.logger.info(`🚀 Starting HTTP server on port ${ENV.PORT}...`);
      this.serverInstance = this.app.start();

      // Step 5: Run seeders (skipped in production)
      if (ENV.NODE_ENV !== "production") {
        this.logger.info("🌱 Running seeders...");
        const seedRunner = new SeedRunner();
        await seedRunner.runAll();
        this.logger.info("✅ Seeders completed successfully.");
      } else {
        this.logger.info("⏭️  Skipping seeders in production.");
      }

      this.logger.info("🎉 Server started successfully.");

      this.logger.info("🕒 Starting cron jobs...");
      startProbationCron();
      processProbationNotifications(); // Run immediately on startup
      startPoliceClearanceReminderCron();
      startOfferResponseReminderCron();
      startOfferAutoWithdrawCron();
      startInvitationLetterExpiryCron();
      startBillingCron();
      startContractRenewalCron();
      startCandidateArrivalDateReminderCron();
      startDocumentReminderCron();
      startLwdOffboardingCron();
      processLwdOffboarding(); // Run immediately on startup to catch missed jobs
      startInternalTransferActivationCron();
      processScheduledTransferActivations(); // Run immediately on startup to catch missed activations
      startPayrollCycleAutoCreateCron();
      startPayrollConfirmationReminderCron();
      startLogArchivalCron();
      startNotificationCleanupCron();
      startBalancePeriodReminderCron();
      // Disabled until further notice: visa renewal reminder emails paused per client requirement.
      // startVisaRenewalReminderCron();
      startPassportValidityReminderCron();
      startReportScheduleCron();
      startRevenueReportEmailCron();
      startUnauthorizedAbsenceCron();
      startDivisionAgreementExpiryCron();
      startClientServiceAgingAlertCron();
      startEpfTrackingReminderCron();
      startHrbpAgingAlertCron();
      startEmailHealthProbeCron();
      processEmailHealthProbe(); // Run immediately on startup so a broken mail setup alerts at once
      startArrivalLetterCron();
      startArrivalConfirmationReminderCron();
      startInductionReminderCron();

      // Log startup completion
      this.logStartupInfo();
    } catch (error: any) {
      this.logger.error("💥 Failed to start server:", {
        message: error.message,
        stack: error.stack,
      });

      // Attempt graceful shutdown on startup failure
      await this.stop(true);
      process.exit(1);
    }
  }

  /**
   * Log comprehensive startup information
   */
  private logStartupInfo(): void {
    this.logger.info(`Environment: ${ENV.NODE_ENV}`);
    this.logger.info(`Port: ${ENV.PORT}`);
    this.logger.info(
      `Database: ${ENV.DATABASE_URL_POSTGRES ? "Connected" : "Not Configured"}`,
    );
    this.logger.info(`Start Time: ${new Date().toISOString()}`);
    this.logger.info(`Process ID: ${process.pid}`);
    this.logger.info(`Socket.IO: Ready for connections at socket.io`);
  }

  /**
   * Gracefully shuts down the server
   */
  async stop(isError: boolean = false): Promise<void> {
    const exitCode = isError ? 1 : 0;

    if (!isError) {
      this.logger.info("\n" + "=".repeat(50));
      this.logger.info("🛑 Graceful shutdown initiated...");
      this.logger.info("=".repeat(50));
    }

    try {
      // Step 1: Close HTTP server
      if (this.serverInstance) {
        this.logger.info("Closing HTTP server...");
        await new Promise<void>((resolve, reject) => {
          this.serverInstance.close((err: any) => {
            if (err) {
              this.logger.error("Error closing HTTP server:", err);
              reject(err);
            } else {
              this.logger.info("✅ HTTP server closed");
              resolve();
            }
          });
        });
      }

      // Step 3: Disconnect from databases
      this.logger.info("Disconnecting from databases...");
      await this.dbManager.disconnect();
      this.logger.info("✅ Databases disconnected");

      // Step 4: Additional cleanup if needed
      this.logger.info("Performing final cleanup...");
      // Add any other cleanup tasks here
      if (!isError) {
        this.logger.info("👋 Graceful shutdown completed successfully");
        this.logger.info(`Shutdown time: ${new Date().toISOString()}`);
        this.logger.info("=".repeat(50));
      }
    } catch (error: any) {
      this.logger.error("Error during shutdown:", {
        message: error.message,
        stack: error.stack,
      });
      process.exit(1);
    } finally {
      if (!isError) {
        process.exit(exitCode);
      }
    }
  }

  /**
   * Sets up signal handlers for graceful shutdown
   */
  private setupGracefulShutdown(): void {
    // Handle shutdown signals
    const signals = ["SIGINT", "SIGTERM", "SIGHUP", "SIGQUIT"];

    signals.forEach((signal) => {
      process.on(signal, async () => {
        this.logger.warn(
          `\n⚠️  Received ${signal}. Initiating graceful shutdown...`,
        );
        await this.stop();
      });
    });

    // Handle uncaught exceptions
    process.on("uncaughtException", (error: Error) => {
      this.logger.error("🔥 Uncaught Exception:", {
        message: error.message,
        stack: error.stack,
      });
    });

    // Handle unhandled promise rejections
    process.on("unhandledRejection", (reason: any, _promise: Promise<any>) => {
      this.logger.error("💥 Unhandled Promise Rejection:", {
        reason: reason?.message || reason,
        stack: reason?.stack,
      });

      // In production, exit to prevent undefined behavior
      if (!ENV.isDevelopment) {
        this.stop(true);
      }
    });

    // Handle beforeExit (clean shutdown)
    process.on("beforeExit", (code) => {
      this.logger.info(`Process will exit with code: ${code}`);
    });

    // Handle exit (last chance for synchronous cleanup)
    process.on("exit", (code) => {
      this.logger.info(`Process exiting with code: ${code}`);
    });
  }

  /**
   * Bootstrap method – entry point to start the server
   */
  bootstrap(): void {
    // Start the server
    this.start().catch((error) => {
      this.logger.error("Bootstrap failed:", {
        message: error.message,
        stack: error.stack,
      });
      process.exit(1);
    });
  }

  /**
   * Get server instance (for testing)
   */
  public getApp(): App | null {
    return this.app;
  }

  /**
   * Get HTTP server instance
   */
  public getHttpServer(): any {
    return this.serverInstance;
  }
}

// Self-executing entry point
if (require.main === module) {
  const server = new Server();
  server.bootstrap();
}
