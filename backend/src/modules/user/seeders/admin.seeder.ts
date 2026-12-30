import { BaseSeeder } from "../../../seeders/BaseSeeders";
import { AdminService } from "../services/admin.service";
import { SUPER_ADMIN } from "../../../constants/admin.data";
import { SUPER_ADMIN_MODULES } from "../../../constants/admin.data";
import { CreateInitialSuperAdminDto } from "../dtos/user.dto";

export class AdminSeeder implements BaseSeeder {
    name = "AdminSeeder";
    order = 3;

    private adminService: AdminService;

    constructor() {
        this.adminService = new AdminService();
    }

    async run() {
        console.log("Seeding Super Admin...");

        try {
            await this.adminService.createInitialSuperAdmin(new CreateInitialSuperAdminDto(SUPER_ADMIN), SUPER_ADMIN_MODULES);
            console.log("Super Admin seeded successfully");
        } catch (_err: any) {
            console.warn("Super Admin seeding skipped:");
        }
    }
}
