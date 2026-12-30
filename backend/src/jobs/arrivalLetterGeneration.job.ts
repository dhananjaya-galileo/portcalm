import cron from "node-cron";
import { Logger } from "../utils/logger";
import { arrivalLetterService } from "../modules/arrivalLetter/services/arrivalLetter.service";

const logger = Logger.getInstance();

/**
 * 1. Generates arrival letters for every arrival date from today to today + leadDays
 *    (configurable via settings) that does not have an active letter yet.
 */
export const processDailyArrivalLetterGeneration = async () => {
  logger.info("Running Daily Arrival Letter Generation Cron...");
  try {
    const generated = await arrivalLetterService.generateMissingLettersInLeadWindow({
      id: "system",
      name: "Scheduled Cron",
      role: "SYSTEM",
    });
    logger.info(`Daily arrival letter generation finished (${generated.length} letter(s) generated)`);
  } catch (error) {
    logger.error("Daily Arrival Letter Generation Cron Error:", error);
  }
};

/**
 * 2. Every 15 minutes: sends APPROVED letters for today or later to DIE.
 *    Urgent letters go out as soon as they are approved; the others once the configured
 *    daily cut-off time (Sri Lanka time) has passed.
 */
export const processDailyArrivalLetterDispatch = async () => {
  try {
    const settings = await arrivalLetterService.getSettings();
    const cutoffTime = settings.dailyCutoffTime || "17:00"; // HH:mm, Sri Lanka time

    // Sri Lanka local time (UTC+5:30), read through the UTC getters
    const slDate = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const [cutH, cutM] = cutoffTime.split(":").map(Number);
    const slMinutesOfDay = slDate.getUTCHours() * 60 + slDate.getUTCMinutes();
    const isPastCutoff = slMinutesOfDay >= cutH * 60 + (cutM || 0);

    const dispatched = await arrivalLetterService.dispatchApprovedLetters(isPastCutoff, slDate);
    if (dispatched.length > 0) {
      logger.info(`Dispatched ${dispatched.length} approved arrival letter(s) to DIE`);
    }
  } catch (error) {
    logger.error("Daily Arrival Letter Dispatch Error:", error);
  }
};

export const startArrivalLetterCron = () => {
  // Run generation daily at 06:00 UTC (11:30 AM Sri Lanka)
  cron.schedule("0 6 * * *", async () => {
    await processDailyArrivalLetterGeneration();
  });

  // Check for approved letters to dispatch every 15 minutes
  cron.schedule("*/15 * * * *", async () => {
    await processDailyArrivalLetterDispatch();
  });

  logger.info("Daily Arrival Letter Cron scheduled (Generation & Dispatch)");
};

