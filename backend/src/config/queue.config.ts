// config/queue.config.ts
import { ConnectionOptions } from 'bullmq';
import { ENV } from './env';

export const queueConnection: ConnectionOptions = {
  host: ENV.REDIS_HOST || 'localhost',
  port: parseInt(ENV.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD,
  // Optional: for production
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
};

export const queueDefaultJobOptions = {
  attempts: 3, // Retry failed jobs 3 times
  backoff: {
    type: 'exponential',
    delay: 2000, // Start with 2 seconds, then 4s, 8s, etc.
  },
  removeOnComplete: {
    age: 24 * 3600, // Keep completed jobs for 24 hours
    count: 1000, // Keep last 1000 completed jobs
  },
  removeOnFail: {
    age: 7 * 24 * 3600, // Keep failed jobs for 7 days
  },
};