import { BaseSeeder } from "../../../seeders/BaseSeeders";
import { prisma } from "../../../lib/prisma";
import { ENV } from "../../../config/env";
import { Logger } from "../../../utils/logger";

const logger = Logger.getInstance();

export class BackfillDivisionErJoiningDateSeeder implements BaseSeeder {
    name = "BackfillDivisionErJoiningDateSeeder";
    order = 11;

    async run() {
        if (!ENV.ENABLE_DIVISION_ER_JOINING_DATE_BACKFILL_SEEDER) {
            logger.info(
                "⏭️  BackfillDivisionErJoiningDateSeeder is disabled (ENABLE_DIVISION_ER_JOINING_DATE_BACKFILL_SEEDER=false)"
            );
            return;
        }

        const candidates = await prisma.candidate.findMany({
            where: {
                isExpat: false,
                divisionErMarkJoined: true,
                joiningDate: null,
                isDeleted: false
            },
            select: { id: true, email: true, joiningDate: true, commencementDate: true },
        });

        if (candidates.length === 0) {
            logger.info("No local, Division ER joined candidates missing a joining date.");
            return;
        }

        for (const candidate of candidates) {
            await prisma.candidate.update({
                where: { id: candidate.id },
                data: { joiningDate: candidate.commencementDate },
            });

            logger.info(
                `BackfillDivisionErJoiningDateSeeder updated candidate ${candidate.email}: joiningDate ${candidate.joiningDate ?? "null"} -> ${candidate.commencementDate ?? "null"}`
            );
        }

        logger.info(`Backfilled joiningDate (from commencementDate) for ${candidates.length} candidate(s).`);
    }
}
