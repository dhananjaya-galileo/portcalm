import { mailerService } from "../../../services/mailer.service";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
// import { visaContractTemplate } from "../../../templates/visaContract";
import { randomUUID } from "crypto";
import fs from "fs/promises";
import path from "path";
import { generateSimpleContractPDF } from "../pdf-templates/pdfGenerator";
import { visaContractTemplate } from "../pdf-templates/visaContract";
// import { generateSimpleContractPDF } from "../../../templates/pdfGenerator";

export interface EmployeeDetails {
  name: string;
  email: string;
  employeeId?: string;
  department?: string;
  position?: string;
  nationality?: string;
  passportNumber?: string;
  phone?: string;
  address?: string;
  city?: string;
  country?: string;
}

export interface ContractData {
  employeeName: string;
  employeeId: string;
  employeeEmail: string;
  department: string;
  position: string;
  nationality: string;
  passportNumber: string;
  phone: string;
  address: string;
  visaType: string;
  country: string;
  contractDate: string;
  contractId: string;
  portCalmLink: string;
  accessCode: string;
  expiryDate: string;
  additionalNotes?: string;
}

export class VisaContractService {
  /**
   * Generate visa contract PDF and send email using employee details from request body
   */
  static async generateContractFromRequest(
    employeeDetails: EmployeeDetails,
    subject?: string,
    additionalNotes?: string,
    visaType?: string,
    country?: string,
  ) {
    try {
      // Validate required fields
      if (!employeeDetails.email || !employeeDetails.name) {
        throw new ErrorHandler("Employee email and name are required", 400);
      }

      // Generate unique IDs
      const accessCode = Math.random()
        .toString(36)
        .substring(2, 10)
        .toUpperCase();
      const contractId = `VISA-CON-${Date.now()}-${randomUUID().substring(0, 8).toUpperCase()}`;

      // Create a mock PortCalm link
      const portCalmLink = `https://portcalm.yourcompany.com/contract/${contractId}`;

      // 1. Prepare contract data
      const contractData: ContractData = {
        employeeName: employeeDetails.name,
        employeeId: employeeDetails.employeeId || `EMP-${Date.now()}`,
        employeeEmail: employeeDetails.email,
        department: employeeDetails.department || "Not Specified",
        position: employeeDetails.position || "Not Specified",
        nationality: employeeDetails.nationality || "Not Provided",
        passportNumber: employeeDetails.passportNumber || "Not Provided",
        phone: employeeDetails.phone || "Not Provided",
        address:
          employeeDetails.address ||
          `${employeeDetails.city || ""}, ${employeeDetails.country || ""}`.trim() ||
          "Address not provided",
        visaType: visaType || "Work Visa",
        country: country || employeeDetails.country || "United States",
        contractDate: new Date().toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
        }),
        contractId: contractId,
        portCalmLink: portCalmLink,
        accessCode: accessCode,
        expiryDate: new Date(
          Date.now() + 7 * 24 * 60 * 60 * 1000,
        ).toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
        }),
        additionalNotes: additionalNotes || "",
      };

      // 2. Generate PDF file
      const timestamp = Date.now();
      const fileName = `Visa_Contract_${employeeDetails.name.replace(/\s+/g, "_")}_${timestamp}.pdf`;
      const pdfDir = path.join(process.cwd(), "temp", "contracts");

      // Create temp directory if it doesn't exist
      await fs.mkdir(pdfDir, { recursive: true });

      const pdfPath = path.join(pdfDir, fileName);

      // Generate PDF
      await generateSimpleContractPDF(contractData, pdfPath);
      console.log(`✅ PDF generated at: ${pdfPath}`);

      // 3. Prepare email content
      const emailContent = visaContractTemplate(
        employeeDetails.name,
        portCalmLink,
        accessCode,
        additionalNotes,
      );

      // 4. Send email with PDF attachment
      const pdfBuffer = await fs.readFile(pdfPath);
      await mailerService.sendMail({
        to: employeeDetails.email,
        subject: subject || "Visa Process Contract - Action Required",
        html: emailContent,
        attachments: [
          {
            filename: fileName,
            content: pdfBuffer,
            contentType: "application/pdf",
          },
        ],
      });

      // 5. Schedule cleanup of temp file after 1 hour
      this.scheduleFileCleanup(pdfPath, 60 * 60 * 1000);

      return {
        success: true,
        message: "Contract generated and email sent successfully",
        data: {
          employeeId: contractData.employeeId,
          employeeName: employeeDetails.name,
          employeeEmail: employeeDetails.email,
          contractId: contractId,
          portCalmLink: portCalmLink,
          accessCode: accessCode,
          pdfGenerated: true,
          emailSent: true,
          sentAt: new Date().toISOString(),
          pdfPath: pdfPath,
        },
      };
    } catch (error) {
      console.error("Error in visa contract service:", error);
      if (error instanceof ErrorHandler) {
        throw error;
      }
      throw new ErrorHandler("Failed to generate contract and send email", 500);
    }
  }

  /**
   * Alternative: Send email using mailerService (without attachment)
   * This method sends the contract details in the email body
   */
  // private static async sendContractNotification(
  //   to: string,
  //   subject: string,
  //   htmlContent: string,
  //   pdfPath: string,
  //   employeeName: string,
  // ): Promise<void> {
  //   try {
  //     // Send email without attachment using mailerService
  //     await mailerService.sendMail(to, subject, htmlContent);

  //     console.log(`✅ Contract notification sent to ${to}`);

  //     // Send follow-up email with download link
  //     const downloadLink = `http://yourdomain.com/download/contract/${path.basename(pdfPath)}`;
  //     const followUpContent = `
  //       <p>Dear ${employeeName},</p>
  //       <p>Your visa contract has been generated successfully.</p>
  //       <p>You can download it from: <a href="${downloadLink}">Download Contract</a></p>
  //       <p>The link will be valid for 24 hours.</p>
  //       <p>Best regards,<br>HR Department</p>
  //     `;

  //     await mailerService.sendMail(
  //       to,
  //       "Your Visa Contract - Download Link",
  //       followUpContent,
  //     );
  //   } catch (error) {
  //     console.error(`❌ Failed to send notification email to ${to}:`, error);
  //     throw error;
  //   }
  // }

  /**
   * Schedule file cleanup
   */
  private static scheduleFileCleanup(filePath: string, delay: number) {
    setTimeout(async () => {
      try {
        await fs.unlink(filePath);
        console.log(`🧹 Cleaned up temp file: ${filePath}`);
      } catch (error) {
        console.error(`❌ Error cleaning up file ${filePath}:`, error);
      }
    }, delay);
  }

  /**
   * Simple method that generates PDF and sends email in one step
   */
  static async createAndSendContract(
    name: string,
    email: string,
    employeeId?: string,
    visaType: string = "Work Visa",
    country: string = "United States",
  ) {
    const employeeDetails: EmployeeDetails = {
      name,
      email,
      employeeId: employeeId || `EMP-${Date.now()}`,
    };

    return await this.generateContractFromRequest(
      employeeDetails,
      "Your Visa Contract - Action Required",
      "Please review and sign the attached contract.",
      visaType,
      country,
    );
  }
}
