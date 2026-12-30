import { BaseSeeder } from "../../../seeders/BaseSeeders";
import { AdminService } from "../services/admin.service";
import { MODULES } from "../../../constants/modules.data";

export class ModuleSeeder implements BaseSeeder {
    name = "ModuleSeeder";
    order = 1;
    private adminService: AdminService;

    constructor() {
        this.adminService = new AdminService();
    }

    async run() {
        console.log("Seeding Modules...");

        try {
            await this.adminService.createModules(MODULES);

            console.log("Modules seeded successfully");
        } catch (_err: any) {
            console.warn("Module seeding skipped:");
        }
    }
}
