import { BaseSeeder } from "../../../seeders/BaseSeeders";
import { AdminService } from "../services/admin.service";
import { WORKFLOWS } from "../../../constants/workflow.data";


export class WorkflowSeeder implements BaseSeeder {
    name = "WorkflowSeeder";
    order = 4;

    private adminService: AdminService;

    constructor() {
        this.adminService = new AdminService();
    }

    async run() {
        console.log("Seeding Super Admin...");

            for (const workflowData of WORKFLOWS) {
            try {
                await this.adminService.upsertWorkflow(workflowData.workflow, workflowData.workflowSteps);
                console.log(workflowData.workflow.name, "Workflow upserted successfully");
            } catch (err: any) {
                console.warn(`Workflow seeding failed for ${workflowData.workflow.code}:`, err?.message);
            }
        }
    }
}
