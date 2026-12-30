import { BaseSeeder } from "./BaseSeeders";

import { ModuleSeeder } from "../modules/user/seeders/module.seeder";
import { RoleSeeder } from "../modules/user/seeders/role.seeder";
import { AdminSeeder } from "../modules/user/seeders/admin.seeder";
import { WorkflowSeeder } from "../modules/user/seeders/workflow.seeder";
import { UserSeeder } from "../modules/user/seeders/createUser.seeder";
import { DepartmentSeeder } from "../modules/onboarding/seeders/department.seeder";
import { AssetsSeeder } from "./assets.seeder";
import { InactiveEmployeeSeeder } from "../modules/user/seeders/inactiveEmployee.seeder";
import { BackfillDivisionErJoiningDateSeeder } from "../modules/onboarding/seeders/backfillDivisionErJoiningDate.seeder";
import { BackfillEmployeeJoiningDateSeeder } from "../modules/employeeMasterData/seeders/backfillEmployeeJoiningDate.seeder";
import { BackfillExpatHealthCheckDatesSeeder } from "../modules/employeeMasterData/seeders/backfillExpatHealthCheckDates.seeder";
import { ENV } from "../config/env";
export class SeedRunner {
    private seeders: BaseSeeder[] = [
        new AssetsSeeder(),
        new ModuleSeeder(),
        new RoleSeeder(),
        new AdminSeeder(),
        new WorkflowSeeder(),
        ...(ENV.NODE_ENV !== "production" ? [new UserSeeder()] : []),
        new DepartmentSeeder(),
        new InactiveEmployeeSeeder(),
        new BackfillDivisionErJoiningDateSeeder(),
        new BackfillEmployeeJoiningDateSeeder(),
        new BackfillExpatHealthCheckDatesSeeder(),
    ];

    async runAll() {
        console.log("🌱 Running all seeders...");

        const ordered = this.seeders.sort((a, b) => a.order - b.order);

        for (const seeder of ordered) {
            try {
                console.log(`🚀 Running: ${seeder.name}`);
                await seeder.run();
                console.log(`✅ Completed: ${seeder.name}`);
            } catch (err) {
                console.error(`❌ Seeder failed: ${seeder.name}`, err);
                throw err;
            }
        }

        console.log("🎉 All seeders completed");
    }
}
