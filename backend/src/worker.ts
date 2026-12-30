// worker.ts - Run this as a separate process
import { Logger } from './utils/logger';
import './workers/email.worker';
import './workers/pcecApproval.worker';
import './workers/auditLog.worker';
import './workers/billingAuditLog.worker';
const logger = Logger.getInstance();

logger.info('🚀 Workers started and listening for jobs...');

// Keep the process running
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});