import { BaseSeeder } from "../../../seeders/BaseSeeders";
import { prisma } from "../../../lib/prisma";
import { ENV } from "../../../config/env";
import { Logger } from "../../../utils/logger";

const logger = Logger.getInstance();

export class BackfillEmployeeJoiningDateSeeder implements BaseSeeder {
    name = "BackfillEmployeeJoiningDateSeeder";
    order = 12;

    async run() {
        if (!ENV.ENABLE_EMPLOYEE_JOINING_DATE_BACKFILL_SEEDER) {
            logger.info(
                "⏭️  BackfillEmployeeJoiningDateSeeder is disabled (ENABLE_EMPLOYEE_JOINING_DATE_BACKFILL_SEEDER=false)"
            );
            return;
        }

        const employees = await prisma.employee.findMany({
            where: {
                isExpat: false,
                joiningDate: null,
                isDeleted: false
            },
            select: { id: true, email: true, joiningDate: true, commencementDate: true },
        });

        if (employees.length === 0) {
            logger.info("No local employees missing a joining date.");
            return;
        }

        for (const employee of employees) {
            await prisma.employee.update({
                where: { id: employee.id },
                data: { joiningDate: employee.commencementDate },
            });

            logger.info(
                `BackfillEmployeeJoiningDateSeeder updated employee ${employee.email}: joiningDate ${employee.joiningDate ?? "null"} -> ${employee.commencementDate ?? "null"}`
            );
        }

        logger.info(`Backfilled joiningDate (from commencementDate) for ${employees.length} employee(s).`);
    }
}
