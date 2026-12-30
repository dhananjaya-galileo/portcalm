import { BaseSeeder } from "../../../seeders/BaseSeeders";
import { DepartmentService } from "../services/department.service";
import { DEPARTMENTS } from "../../../constants/department.data";
import { DESIGNATIONS } from "../../../constants/designation.data";

export class DepartmentSeeder implements BaseSeeder {
    name = "DepartmentSeeder";
    order = 6;

    private departmentService: DepartmentService;

    constructor() {
        this.departmentService = new DepartmentService();
    }

    async run() {
        console.log("Seeding Departments and Designations...");

        try {
            for (const deptName of DEPARTMENTS) {
                try {
                    await this.departmentService.createDepartment(deptName);
                    console.log(`Created department: ${deptName}`);
                } catch (err: any) {
                    console.warn(`Skipped department ${deptName}: ${err.message}`);
                }
            }

            // Now seed designations
            for (const item of DESIGNATIONS) {
                try {
                    const departments =
                        await this.departmentService.getAllDepartments();

                    const dept = departments.find(
                        (d) => d.name.toLowerCase() === item.department.toLowerCase()
                    );

                    if (!dept) {
                        console.warn(
                            `Department not found for designations: ${item.department}`
                        );
                        continue;
                    }

                    for (const designation of item.titles) {
                        try {
                            await this.departmentService.createDesignation({
                                title: designation.title,
                                level: designation.level,
                                departmentId: dept.id,
                            });

                            console.log(
                                `Created designation: ${designation.title} (${designation.level}) in ${item.department}`
                            );
                        } catch (err: any) {
                            console.warn(
                                `Skipped designation ${designation.title}: ${err.message}`
                            );
                        }
                    }
                } catch (err: any) {
                    console.error(
                        `Error seeding designations for ${item.department}:`,
                        err.message
                    );
                }
            }

            console.log("Department & Designation seeding completed");
        } catch (err: any) {
            console.error("Department seeding failed:", err.message);
        }
    }
}
