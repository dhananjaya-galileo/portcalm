import ErrorHandler from "../../../middlewares/errorHandler.middleware";
// // services/pdf-generator.service.ts
// import { S3Service } from "./s3.service";
// import { CandidateRepository } from "../repositories/candidate.repository";

// export interface PDFData {
//   candidateId: string;
//   candidateName: string;
//   candidateEmail: string;
//   position: string;
//   approvedBy: {
//     name: string;
//     role: string;
//     email: string;
//   };
//   approvalDate: Date;
//   visaDetails?: {
//     type: string;
//     startDate?: Date;
//     endDate?: Date;
//     sponsorship: boolean;
//   };
// }

// export class PdfGeneratorService {
//   private s3Service: S3Service;
//   private candidateRepository: CandidateRepository;

//   constructor(s3Service: S3Service, candidateRepository: CandidateRepository) {
//     this.s3Service = s3Service;
//     this.candidateRepository = candidateRepository;
//   }

//   async generateVisaPDF(
//     candidateId: string,
//     approvedBy: { id: string; role: string; email: string; name?: string },
//   ): Promise<{ pdfUrl: string; s3Key: string }> {
//     try {
//       // Fetch candidate details
//       const candidate = await this.candidateRepository.findById(candidateId);

//       if (!candidate) {
//         throw new ErrorHandler(`Candidate with ID ${candidateId} not found`, 404);
//       }

//       // Prepare PDF data
//       const pdfData: PDFData = {
//         candidateId: candidate.id,
//         candidateName: `${candidate.firstName} ${candidate.lastName}`,
//         candidateEmail: candidate.email,
//         position: candidate.position || "Not specified",
//         approvedBy: {
//           name: approvedBy.name || this.extractNameFromEmail(approvedBy.email),
//           role: approvedBy.role,
//           email: approvedBy.email,
//         },
//         approvalDate: new Date(),
//         visaDetails: candidate.visaDetails || {
//           type: "Work Visa",
//           sponsorship: true,
//         },
//       };

//       // Generate PDF
//       const pdfBuffer = await this.createPDFBuffer(pdfData);

//       // Generate S3 key
//       const s3Key = `visa-approvals/${candidateId}/${Date.now()}-visa-approval.pdf`;

//       // Upload to S3
//       const s3Url = await this.s3Service.uploadFile(
//         pdfBuffer,
//         s3Key,
//         "application/pdf",
//       );

//       // Update candidate record with PDF URL
//       await this.candidateRepository.update(candidateId, {
//         visaApprovalPdfUrl: s3Url,
//         visaApprovedAt: new Date(),
//         visaApprovedBy: approvedBy.id,
//       });

//       return {
//         pdfUrl: s3Url,
//         s3Key: s3Key,
//       };
//     } catch (error) {
//       console.error("Error generating visa PDF:", error);
//     //   throw new Error(`Failed to generate visa PDF: ${error.message}`);
//     }
//   }

//   private extractNameFromEmail(email: string): string {
//     return email.split("@")[0].replace(".", " ").replace(/_/g, " ");
//   }

//   private async createPDFBuffer(data: PDFData): Promise<Buffer> {
//     // Using PDFKit for PDF generation
//     const PDFDocument = require("pdfkit");
//     const fs = require("fs");

//     return new Promise((resolve, reject) => {
//       try {
//         const chunks: Buffer[] = [];
//         const doc = new PDFDocument({ margin: 50 });

//         doc.on("data", (chunk: Buffer) => chunks.push(chunk));
//         doc.on("end", () => resolve(Buffer.concat(chunks)));
//         doc.on("error", reject);

//         // Add content to PDF
//         this.addPDFContent(doc, data);

//         doc.end();
//       } catch (error) {
//         reject(error);
//       }
//     });
//   }

//   private addPDFContent(doc: any, data: PDFData): void {
//     // Header
//     doc.fontSize(20).text("VISA APPROVAL DOCUMENT", { align: "center" });
//     doc.moveDown(2);

//     // Candidate Information
//     doc.fontSize(16).text("Candidate Information:");
//     doc
//       .fontSize(12)
//       .text(`Name: ${data.candidateName}`)
//       .text(`Email: ${data.candidateEmail}`)
//       .text(`Position: ${data.position}`)
//       .text(`Candidate ID: ${data.candidateId}`);
//     doc.moveDown();

//     // Approval Information
//     doc.fontSize(16).text("Approval Information:");
//     doc
//       .fontSize(12)
//       .text(`Approved By: ${data.approvedBy.name}`)
//       .text(`Role: ${data.approvedBy.role}`)
//       .text(`Approver Email: ${data.approvedBy.email}`)
//       .text(`Approval Date: ${data.approvalDate.toLocaleDateString()}`);
//     doc.moveDown();

//     // Visa Details
//     if (data.visaDetails) {
//       doc.fontSize(16).text("Visa Details:");
//       doc
//         .fontSize(12)
//         .text(`Visa Type: ${data.visaDetails.type}`)
//         .text(`Sponsorship: ${data.visaDetails.sponsorship ? "Yes" : "No"}`);

//       if (data.visaDetails.startDate) {
//         doc.text(
//           `Start Date: ${data.visaDetails.startDate.toLocaleDateString()}`,
//         );
//       }
//       if (data.visaDetails.endDate) {
//         doc.text(`End Date: ${data.visaDetails.endDate.toLocaleDateString()}`);
//       }
//     }

//     // Footer
//     doc.moveDown(3);
//     doc
//       .fontSize(10)
//       .text("This is an auto-generated visa approval document.", {
//         align: "center",
//       })
//       .text(`Document generated on: ${new Date().toLocaleString()}`, {
//         align: "center",
//       });
//   }
// }
