// src/modules/visa/services/generalContract.service.ts
import { GeneralContractPdfGenerator } from "../pdf-templates/generalContractPdfGenerator";
import {
  GenerateGeneralContractDto,
  GeneralContractPDFData,
  EmployeeDetailsDto,
  JobDescriptionDto,
} from "../dtos/general-contract.dto";
// import { GeneralContractPdfGenerator } from "../../../templates/generalContractPdfGenerator";
import path from "path";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

export class GeneralContractService {
  constructor(private pdfGenerator = new GeneralContractPdfGenerator()) {}

  /**
   * Validate general contract data
   */
  validateGeneralContractData(dto: GenerateGeneralContractDto): string[] {
    const errors: string[] = [];
    const employee = dto.employee;

    // Validate employee details
    if (!employee?.name?.trim()) errors.push("employee.name is required");
    if (!employee?.residentialAddressLine1?.trim())
      errors.push("employee.residentialAddressLine1 is required");
    if (!employee?.position?.trim())
      errors.push("employee.position is required");
    if (!employee?.department?.trim())
      errors.push("employee.department is required");
    if (!employee?.designation?.trim())
      errors.push("employee.designation is required");
    if (!employee?.dateOfCommencement?.trim())
      errors.push("employee.dateOfCommencement is required");
    if (!employee?.dateOfExpiry?.trim())
      errors.push("employee.dateOfExpiry is required");
    if (!employee?.salary) errors.push("employee.salary is required");
    if (!employee?.salaryInWords?.trim())
      errors.push("employee.salaryInWords is required");

    // Validate contract terms
    if (!dto.terms?.mainDivision?.trim())
      errors.push("terms.mainDivision is required");

    // Validate dates
    if (
      employee.dateOfCommencement &&
      isNaN(Date.parse(employee.dateOfCommencement))
    ) {
      errors.push("employee.dateOfCommencement must be a valid date");
    }
    if (employee.dateOfExpiry && isNaN(Date.parse(employee.dateOfExpiry))) {
      errors.push("employee.dateOfExpiry must be a valid date");
    }

    return errors;
  }

  /**
   * Convert number to words for salary
   */
  private convertNumberToWords(num: number): string {
    // This is a simplified version - you might want to use a proper library
    const ones = [
      "",
      "One",
      "Two",
      "Three",
      "Four",
      "Five",
      "Six",
      "Seven",
      "Eight",
      "Nine",
    ];
    const teens = [
      "Ten",
      "Eleven",
      "Twelve",
      "Thirteen",
      "Fourteen",
      "Fifteen",
      "Sixteen",
      "Seventeen",
      "Eighteen",
      "Nineteen",
    ];
    const tens = [
      "",
      "",
      "Twenty",
      "Thirty",
      "Forty",
      "Fifty",
      "Sixty",
      "Seventy",
      "Eighty",
      "Ninety",
    ];

    if (num === 0) return "Zero";

    const convert = (n: number): string => {
      if (n < 10) return ones[n];
      if (n < 20) return teens[n - 10];
      if (n < 100)
        return (
          tens[Math.floor(n / 10)] + (n % 10 !== 0 ? " " + ones[n % 10] : "")
        );
      if (n < 1000)
        return (
          ones[Math.floor(n / 100)] +
          " Hundred" +
          (n % 100 !== 0 ? " and " + convert(n % 100) : "")
        );
      if (n < 1000000)
        return (
          convert(Math.floor(n / 1000)) +
          " Thousand" +
          (n % 1000 !== 0 ? " " + convert(n % 1000) : "")
        );
      return "Number too large";
    };

    return (
      convert(Math.floor(num)) +
      (num % 1 !== 0 ? " and " + Math.round((num % 1) * 100) + "/100" : "")
    );
  }

  /**
   * Get job description based on department and level
   */
  private getJobDescription(employee: EmployeeDetailsDto): JobDescriptionDto {
    const department = employee.department;
    const level = employee.level;
    const designation = employee.designation;

    // Default job description template
    const defaultJD: JobDescriptionDto = {
      department: department,
      level: level,
      designation: designation,
      jobSummary: `The Role will support business operations and initiatives to drive organizational objectives. Responsibilities include executing assigned tasks, maintaining records, and assisting in departmental activities. Senior-level roles involve strategy development, team leadership, and performance optimization.`,
      keyResponsibilities: [
        "Assist in executing departmental initiatives and projects.",
        "Support day-to-day operations and maintain accurate records.",
        "Collaborate with team members to achieve departmental goals.",
        "Participate in training and development programs.",
        "Follow company policies and procedures.",
        "Report to supervisor/manager on progress and challenges.",
      ],
      skillsAndCompetencies: [
        "Strong communication and interpersonal skills.",
        "Ability to work in a team environment.",
        "Basic computer literacy and proficiency in office software.",
        "Time management and organizational skills.",
        "Attention to detail and accuracy.",
      ],
      qualifications: [
        "Bachelor's degree in relevant field or equivalent experience.",
        "Relevant certifications (if applicable).",
      ],
      experience: `${level} Level: ${level === "Junior" ? "0–2 years" : level === "Mid" ? "2–5 years" : "5+ years with leadership experience"}`,
      otherRequirements: [
        "Ability to work in a fast-paced, dynamic environment.",
        "Strong sense of initiative, accountability, and professionalism.",
        "Willingness to learn and adapt to changing requirements.",
        "Flexibility to work different shifts if required.",
      ],
    };

    // Customize based on department
    if (department.includes("Sales") || department.includes("Marketing")) {
      defaultJD.jobSummary = `The Role will support marketing, sales, business development, and creative initiatives to drive brand awareness, customer acquisition, and revenue growth. Responsibilities include executing campaigns, creating content, managing social media, supporting affiliate operations, and assisting in business development activities. ${level === "Senior" ? "Senior-level roles involve strategy development, team leadership, campaign oversight, and performance optimization." : ""}`;

      defaultJD.keyResponsibilities =
        level === "Junior"
          ? [
              "Assist in executing marketing campaigns and sales initiatives.",
              "Support social media management, content creation, and video editing.",
              "Help with telemarketing, lead generation, and customer outreach.",
              "Maintain records of campaigns, sales activity, and affiliate performance.",
              "Assist senior team members in creative or marketing-related projects.",
            ]
          : [
              "Plan and execute marketing campaigns, sales strategies, and business development initiatives.",
              "Lead social media management, content creation, graphic design, and video production.",
              "Supervise and mentor junior marketing or sales staff.",
              "Monitor campaign performance, generate reports, and provide actionable insights.",
              "Manage affiliate acquisition and support processes.",
              "Develop strategies for customer engagement, lead conversion, and brand growth.",
              "Coordinate with cross-functional teams to align marketing and sales objectives.",
            ];

      defaultJD.skillsAndCompetencies = [
        "Strong communication, creativity, and analytical skills.",
        "Knowledge of digital marketing, social media, SEO, and sales strategies.",
        "Proficiency in content creation tools, video editing software, and marketing platforms.",
        ...(level === "Senior"
          ? ["Leadership and team management skills."]
          : []),
        "Ability to handle multiple tasks, meet deadlines, and adapt to changing priorities.",
        "Attention to detail and ability to track campaign metrics.",
      ];
    }

    return defaultJD;
  }

  /**
   * Prepare PDF data from DTO
   */
  preparePDFData(
    visaApplicationId: string,
    dto: GenerateGeneralContractDto,
  ): GeneralContractPDFData {
    const employee = dto.employee;

    // Format dates
    const formatDate = (dateString: string): string => {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return dateString;

      const day = date.getDate();
      const month = date.toLocaleDateString("en-GB", { month: "long" });
      const year = date.getFullYear();
      return `${day} ${month} ${year}`;
    };

    // Get or generate job description
    let jobDescription: JobDescriptionDto | undefined;
    if (dto.includeJobDescription !== false) {
      jobDescription = dto.jobDescription || this.getJobDescription(employee);
    }

    // Ensure salary in words
    let salaryInWords = employee.salaryInWords;
    if (!salaryInWords) {
      salaryInWords = this.convertNumberToWords(employee.salary);
    }

    return {
      visaApplicationId,
      dateOfIssue: formatDate(new Date().toISOString().split("T")[0]),
      employee: {
        ...employee,
        salaryInWords,
        probationPeriod: employee.probationPeriod || 6,
      },
      terms: {
        mainDivision: dto.terms.mainDivision,
        workStation:
          dto.terms.workStation ||
          "Aitken Spence Tower 02, 02nd Floor, No. 315, Vauxhall Street, Colombo 02.",
        workingHours: dto.terms.workingHours || {
          shift1: "07.00am – 03.00pm (As per roster)",
          shift2: "03.00pm – 11.00pm (As per roster)",
          shift3: "11.00pm – 07.00am (As per roster)",
        },
        annualLeave: dto.terms.annualLeave || "As per Company Policy",
        casualLeave: dto.terms.casualLeave || "As per Company Policy",
        noticePeriod: dto.terms.noticePeriod || "one month",
        supervisorName:
          dto.terms.supervisorName || "[Supervisor/Manager/HR Department]",
        supervisorDesignation: dto.terms.supervisorDesignation,
        hrContactName: dto.terms.hrContactName || "HR Department",
        hrContactDesignation: dto.terms.hrContactDesignation,
        authorizedPersonName:
          dto.terms.authorizedPersonName || "Yudesh Gunaratne",
        authorizedPersonDesignation:
          dto.terms.authorizedPersonDesignation ||
          "Senior Manager - Human Resources",
      },
      jobDescription,
      companyName: dto.companyName || "Port City BPO (Private) Limited",
      companyAddress: dto.companyAddress || "315, Vauxhall Street, Colombo 2",
      includeJobDescription: dto.includeJobDescription !== false,
      confidential: dto.confidential !== false,
      contractVersion: dto.contractVersion || "1.0",
      generatedBy: dto.generatedBy,
      generatedByName: dto.generatedByName,
      fileName: `general-contract-${visaApplicationId}-${Date.now()}.pdf`,
    };
  }

  /**
   * Main method to generate general contract PDF
   */
  async generateGeneralContract(
    applicationId: string,
    dto: GenerateGeneralContractDto,
    userId?: string,
    userName?: string,
  ) {
    try {
      // 1. Validate input data
      const validationErrors = this.validateGeneralContractData(dto);
      if (validationErrors.length > 0) {
        throw new ErrorHandler(`Validation failed: ${validationErrors.join(", ")}`, 400);
      }

      // 2. Add generated by info if not provided
      if (!dto.generatedBy && userId) dto.generatedBy = userId;
      if (!dto.generatedByName && userName) dto.generatedByName = userName;

      // 3. Prepare PDF data
      const pdfData = this.preparePDFData(applicationId, dto);

      // 4. Generate PDF buffer using PDF generator
      const logoPath = path.join(process.cwd(), "public", "PortCityBpo.png");
      const pdfBuffer = await this.pdfGenerator.generatePDFBuffer(
        pdfData,
        logoPath,
      );

      return {
        buffer: pdfBuffer,
        fileName: pdfData.fileName,
        mimeType: "application/pdf",
        data: pdfData,
      };
    } catch (error) {
      console.error("Error in general contract service:", error);
      throw error;
    }
  }

  /**
   * Generate sample general contract for testing
   */
  async generateSampleGeneralContract() {
    const sampleData: GenerateGeneralContractDto = {
      employee: {
        name: "John Michael Smith",
        prefix: "Mr.",
        residentialAddressLine1: "No. 123, Main Street",
        residentialAddressLine2: "Colombo 03",
        position: "Associate - Outbound Marketing Sales",
        department: "Sales & Marketing",
        level: "Junior",
        designation: "Associate - Outbound Marketing Sales",
        employeeId: "EMP-2024-001",
        dateOfCommencement: "2024-01-15",
        dateOfExpiry: "2025-01-14",
        probationPeriod: 6,
        salary: 500,
        salaryInWords: "Five Hundred",
        nicNumber: "123456789V",
      },
      terms: {
        mainDivision: "Digital Marketing Division",
        workStation:
          "Aitken Spence Tower 02, 02nd Floor, No. 315, Vauxhall Street, Colombo 02.",
        annualLeave: "14 days per year",
        casualLeave: "7 days per year",
        noticePeriod: "one month",
        supervisorName: "Department Manager",
        supervisorDesignation: "Marketing Manager",
        hrContactName: "HR Department",
        authorizedPersonName: "Yudesh Gunaratne",
        authorizedPersonDesignation: "Senior Manager - Human Resources",
      },
      companyName: "Port City BPO (Private) Limited",
      companyAddress: "315, Vauxhall Street, Colombo 2",
      includeJobDescription: true,
      confidential: true,
      contractVersion: "2.0",
      generatedByName: "HR Administrator",
    };

    return this.generateGeneralContract(
      "SAMPLE-CONTRACT-001",
      sampleData,
      "hr-user",
      "HR Administrator",
    );
  }
}

export const generalContractService = new GeneralContractService();
