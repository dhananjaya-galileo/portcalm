import { BaseSeeder } from "../../../seeders/BaseSeeders";
import { AdminService } from "../services/admin.service";
import { ROLES } from "../../../constants/roles.data";

export class RoleSeeder implements BaseSeeder {
    name = "RoleSeeder";
    order = 2;

    private adminService: AdminService;

    constructor() {
        this.adminService = new AdminService();
    }

    async run() {
        console.log("Seeding Roles...");

        for (const role of ROLES) {
            try {
                await this.adminService.createRole(
                    role.name,
                    role.modules,
                    role.isSystemRole,
                    role.description,
                    role.displayName,
                );
                console.log(`✅ Created role: ${role.name}`);
            } catch (_err: any) {
                console.warn(`⚠️ Skipped role ${role.name}: already exists`);
            }
        }

        console.log("Role seeding completed");
    }
}
