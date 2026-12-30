import { BaseSeeder } from "../../../seeders/BaseSeeders";
import { CreateUserDto } from "../dtos/user.dto";
import { AdminService } from "../services/admin.service";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

export class UserSeeder implements BaseSeeder {
  name = "UserSeeder";
  order = 5;

  private adminService: AdminService;

  constructor() {
    this.adminService = new AdminService();
  }

  async run() {
    console.log("Seeding Users for All Roles...");

    const roles = [
      { role: "FINANCE_HEAD", name: "Tharaka Perera (Finance Head)" },
      { role: "FINANCE_TEAM", name: "Dilani Fernando (Finance Team)" },
      { role: "FINANCE_CONTROLLER", name: "Dilani Fernando (Finance controller)" },
      { role: "HRBP", name: "Chamari Jayawardena (HRBP)" },
      { role: "HRBP_HEAD", name: "Nuwan Dissanayake (HRBP Head)" },
      { role: "DIVISION_ER", name: "Sachini Wickramasinghe (Division ER)" },
      { role: "DIVISION_HEAD", name: "Kasun Rathnayake (Division Head)" },
      {
        role: "ONBOARDING_REVIEWER",
        name: "Ishara de Silva (Onboarding Reviewer)",
      },
      {
        role: "ONBOARDING_APPROVER",
        name: "Mahela Bandara (Onboarding Approver)",
      },
      {
        role: "ONBOARDING_HEAD",
        name: "Sahan Perera (Onboarding Head)",
      },
      { role: "VISA_REVIEWER", name: "Nethmi Gunasekara (Visa Reviewer)" },
      { role: "VISA_APPROVER", name: "Ravindra Samaraweera (Visa Approver)" },
      { role: "VISA_TEAM_HEAD", name: "Anjali Kumarasinghe (Visa Team Head)" },
      { role: "VISA_TEAM", name: "Dinesh Herath (Visa Team)" },
      {
        role: "POEA_VISA_PROCESSOR",
        name: "Sanduni Rajapaksa (POEA Visa Processor)",
      },
      {
        role: "SENIOR_MANAGER_HR",
        name: "Lakmal Senaratne (Senior Manager HR)",
      },
      { role: "GM", name: "Ruwan Karunaratne (GM)" },
      {
        role: "GENERAL_HR_MANAGER",
        name: "Pradeep Wickremasinghe (General HR Manager)",
      },
      { role: "CEO", name: "Ashan Wijesinghe (CEO)" },
      { role: "COO", name: "Hiruni Amarasuriya (COO)" },
      { role: "HR_OPS", name: "Hiruni pratap (Hr Ops)" },
      { role: "HR_MANAGER", name: "Sachintha Dilshan (HR Manager)" },
      { role: "PAYROLL_HEAD", name: "Kavindra Ranasinghe (Payroll Head)" },
      {
        role: "PAYROLL_ADMINISTRATOR",
        name: "Thilini Mendis (Payroll Administrator)",
      },
      {
        role: "PAYROLL_COMPLIANCE_OFFICER",
        name: "Roshan Pathirana (Payroll Compliance Officer)",
      },
      {
        role: "DIVISION_PAYROLL_APPROVER",
        name: "Nadeesha Jayasuriya (Division Payroll Approver)",
      },
      { role: "PAYROLL_TEAM", name: "Chaminda Senanayake (Payroll Team)" },
      {
        role: "ANALYST",
        name: "Hasitha Liyanage (Analyst)",
      },
      {
        role: "CLIENT_SERVICE_HEAD",
        name: "Malsha Abeywickrama (Client Service Head)",
      },
      {
        role: "CLIENT_SERVICE_TEAM",
        name: "Thilina Bandara (Client Service Team)",
      },
      {
        role: "HR_DATA_ANALYST",
        name: "Ishara Gunasekara (HR Data Analyst)",
      },
    ];

    try {
      // STEP 1 – Get super admin user
      const superAdmin = await this.adminService.getSuperAdmin();

      if (!superAdmin) {
        throw new ErrorHandler("Super Admin does not exist. Run AdminSeeder first.", 404);
      }

      const creatorContext = {
        creatorId: superAdmin.id,
        creatorRole: superAdmin.role,
      };

      for (const { role, name } of roles) {
        const email = `${role.toLowerCase().replace(/_/g, ".")}@gmail.com`;
        const prefixedName = `${role.replace(/_/g, " ")} - ${name}`;

        try {
          await this.adminService.createUser(
            new CreateUserDto({
              name: prefixedName,
              email,
              role,
              phone: "+91840000000",
              password: email,
              sendWelcomeEmail: false,
              isAccepted: true,
            }),
            creatorContext,
          );

          console.log(`👤 Created user for role: ${role} (${prefixedName})`);
        } catch (_err: any) {
          console.warn(`⚠️ Skipped ${role}:`);
        }
      }

      console.log("User seeding completed");
    } catch (err: any) {
      console.error("User seeding failed:", err.message);
    }
  }
}
