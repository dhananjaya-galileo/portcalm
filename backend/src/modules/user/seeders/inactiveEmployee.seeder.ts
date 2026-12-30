import { BaseSeeder } from "../../../seeders/BaseSeeders";
import { prisma } from "../../../lib/prisma";
import { ENV } from "../../../config/env";

export class InactiveEmployeeSeeder implements BaseSeeder {
    name = "InactiveEmployeeSeeder";
    order = 10;

    async run() {
        if (!ENV.ENABLE_INACTIVE_EMPLOYEE_SEEDER) {
            console.log("⏭️  InactiveEmployeeSeeder is disabled (ENABLE_INACTIVE_EMPLOYEE_SEEDER=false)");
            return;
        }

        const inactiveEmployees = await prisma.employee.findMany({
            where: { activeCarder: false, isDeleted: false },
            select: { email: true },
        });

        if (inactiveEmployees.length === 0) {
            console.log("No inactive (activeCarder=false) employees found.");
            return;
        }

        const emails = inactiveEmployees.map((e) => e.email);

        const result = await prisma.user.updateMany({
            where: { email: { in: emails } },
            data: { isActive: false, isInvited: false },
        });

        console.log(`Deactivated ${result.count} user(s) matching inactive employees.`);
    }
}
