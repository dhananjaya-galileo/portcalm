import { BaseSeeder } from "../../../seeders/BaseSeeders";
import { prisma } from "../../../lib/prisma";
import { ENV } from "../../../config/env";
import { Logger } from "../../../utils/logger";

const logger = Logger.getInstance();

export class BackfillExpatHealthCheckDatesSeeder implements BaseSeeder {
    name = "BackfillExpatHealthCheckDatesSeeder";
    order = 13;

    async run() {
        if (!ENV.ENABLE_EXPAT_HEALTH_CHECK_DATE_BACKFILL_SEEDER) {
            logger.info(
                "⏭️  BackfillExpatHealthCheckDatesSeeder is disabled (ENABLE_EXPAT_HEALTH_CHECK_DATE_BACKFILL_SEEDER=false)"
            );
            return;
        }

        const visaImmigrations = await prisma.employeeVisaImmigration.findMany({
            where: {
                healthCheckAppointment: { not: null },
                employee: {
                    isExpat: true,
                    isDeleted: false,
                },
                OR: [
                    { healthCheckPassedDate: null },
                    { employee: { joiningDate: null } },
                ],
            },
            select: {
                id: true,
                healthCheckAppointment: true,
                healthCheckPassedDate: true,
                employee: {
                    select: { id: true, email: true, joiningDate: true },
                },
            },
        });

        if (visaImmigrations.length === 0) {
            logger.info("No expat employees missing joiningDate/healthCheckPassedDate with a health check booking date.");
            return;
        }

        const updatedEmployeeIds = new Set<string>();
        let visaImmigrationUpdatedCount = 0;

        for (const visaImmigration of visaImmigrations) {
            const bookingDate = visaImmigration.healthCheckAppointment as Date;
            const employee = visaImmigration.employee;

            if (visaImmigration.healthCheckPassedDate === null) {
                await prisma.employeeVisaImmigration.update({
                    where: { id: visaImmigration.id },
                    data: { healthCheckPassedDate: bookingDate },
                });
                visaImmigrationUpdatedCount++;
                logger.info(
                    `BackfillExpatHealthCheckDatesSeeder updated visa immigration ${visaImmigration.id} (${employee.email}): healthCheckPassedDate null -> ${bookingDate}`
                );
            }

            if (employee.joiningDate === null && !updatedEmployeeIds.has(employee.id)) {
                await prisma.employee.update({
                    where: { id: employee.id },
                    data: { joiningDate: bookingDate },
                });
                updatedEmployeeIds.add(employee.id);
                logger.info(
                    `BackfillExpatHealthCheckDatesSeeder updated employee ${employee.email}: joiningDate null -> ${bookingDate}`
                );
            }
        }

        logger.info(
            `Backfilled joiningDate for ${updatedEmployeeIds.size} expat employee(s) and healthCheckPassedDate for ${visaImmigrationUpdatedCount} visa immigration record(s) using healthCheckAppointment.`
        );
    }
}
