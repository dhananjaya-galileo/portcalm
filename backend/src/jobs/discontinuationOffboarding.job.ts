import cron from "node-cron";
import { prisma } from "../lib/prisma";
import { Logger } from "../utils/logger";
import { DiscontinuationService } from "../modules/hris/services/discontinuation.service";

const logger = Logger.getInstance();
const discontinuationService = new DiscontinuationService();

/**
 * Process pending offboarding actions for discontinuations where the LWD has arrived
 */
export const processLwdOffboarding = async () => {
    logger.info("Running LWD Offboarding cron...");
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    try {
        // Find all discontinuations that are completed but not fully offboarded
        const discontinuations = await prisma.employeeDiscontinuation.findMany({
            where: {
                status: { in: ["READY_FOR_FINALIZE", "COMPLETED"] },
                OR: [
                    { isSystemAccessRevoked: false },
                    { isEmailSent: false }
                ]
            },
        });

        logger.info(`Found ${discontinuations.length} signed discontinuations pending offboarding`);

        let processedCount = 0;

        for (const d of discontinuations) {
            const lwdDate = new Date(d.lastWorkingDay);
            lwdDate.setHours(0, 0, 0, 0);

            // Only execute if LWD is strictly in the past (not today),
            // so employees can still log in on their last working day.
            if (lwdDate.getTime() < today.getTime()) {
                try {
                    logger.info(`Executing offboarding for discontinuation ${d.id} (LWD: ${lwdDate.toISOString()})`);
                    await discontinuationService.executeOffboarding(d.id);
                    processedCount++;
                } catch (error) {
                    logger.error(`Failed to execute offboarding for discontinuation ${d.id}`, error);
                }
            }
        }

        logger.info(`LWD Offboarding cron completed. Processed ${processedCount} employees`);

        // --- Fallback Sweep: Deactivate any employee whose dateOfInactive has passed ---
        // We look for active employees where dateOfInactive is not null and is in the past.
        // We use the current actual time to ensure that if the LWD was yesterday (or earlier), 
        // they are deactivated regardless of the exact hour/timezone shift.
        const now = new Date();
        const inactiveEmployees = await prisma.employee.findMany({
            where: {
                isDeleted: false,
                activeCarder: true,
                dateOfInactive: {
                    not: null,
                    lt: now
                }
            }
        });

        if (inactiveEmployees.length > 0) {
            logger.info(`Found ${inactiveEmployees.length} active employees with dateOfInactive in the past. Pending deactivation`);
            for (const emp of inactiveEmployees) {
                try {
                    logger.info(`Deactivating employee ${emp.id} (dateOfInactive: ${emp.dateOfInactive?.toISOString()})`);
                    await prisma.employee.update({
                        where: { id: emp.id },
                        data: { activeCarder: false }
                    });

                    if (emp.email) {
                        await prisma.user.updateMany({
                            where: { email: emp.email, isActive: true },
                            data: { isActive: false }
                        });
                    }
                } catch (err) {
                    logger.error(`Failed to deactivate employee ${emp.id}`, err);
                }
            }
            logger.info("LWD Deactivation Sweep completed");
        }

    } catch (error) {
        logger.error("LWD Offboarding cron error", error);
    }
};

/**
 * Start cron scheduler
 * Runs every day at 01:00 AM
 */
export const startLwdOffboardingCron = () => {
    cron.schedule("0 1 * * *", async () => {
        await processLwdOffboarding();
    });

    logger.info("LWD Offboarding Cron Scheduled daily at 1:00 AM");
};
