// // src/modules/visa/repositories/offerLetter.repository.ts
// import { prisma } from "../../../lib/prisma";
// import { GenerateOfferLetterDto } from "../../templateEngine/dtos/offerLetter.dto";

// export class OfferLetterRepository {
//   /**
//    * Get visa application by ID
//    */
//   async getVisaApplicationById(id: string) {
//     return prisma.visaApplication.findUnique({
//       where: { id },
//       include: {
//         employee: {
//           select: {
//             name: true,
//             email: true,
//             phone: true,
//             nationality: true,
//             passportNumber: true,
//             position: true,
//           },
//         },
//       },
//     });
//   }

//   /**
//    * Check if application is approved for offer letter
//    */
//   async isApplicationApproved(applicationId: string): Promise<boolean> {
//     const application = await prisma.visaApplication.findUnique({
//       where: { id: applicationId },
//       select: { status: true },
//     });

//     if (!application) return false;

//     // Define which statuses allow offer letter generation
//     const approvedStatuses = [
//       "FINAL_APPROVED",
//       "APPROVED_BY_MANAGER_HR",
//       "APPROVED_BY_VISA_HEAD",
//       "APPROVED",
//     ];

//     return approvedStatuses.includes(application.status);
//   }

//   /**
//    * Create offer letter record in database (optional tracking)
//    */
//   async createOfferLetterRecord(data: {
//     visaApplicationId: string;
//     employeeName: string;
//     position: string;
//     salary: number;
//     currency: string;
//     generatedBy: string;
//     generatedByName: string;
//     fileName: string;
//     hasSignature?: boolean;
//   }) {
//     return prisma.offerLetter.create({
//       data: {
//         ...data,
//         generatedAt: new Date(),
//         status: "GENERATED",
//         hasSignature: data.hasSignature || false,
//       },
//     });
//   }

//   /**
//    * Get offer letter history for application
//    */
//   async getOfferLetterHistory(applicationId: string) {
//     return prisma.offerLetter.findMany({
//       where: { visaApplicationId: applicationId },
//       orderBy: { generatedAt: "desc" },
//       include: {
//         visaApplication: {
//           select: {
//             visaType: true,
//             status: true,
//           },
//         },
//       },
//     });
//   }

//   /**
//    * Get recent offer letters
//    */
//   async getRecentOfferLetters(limit: number = 10) {
//     return prisma.offerLetter.findMany({
//       take: limit,
//       orderBy: { generatedAt: "desc" },
//       include: {
//         visaApplication: {
//           select: {
//             visaType: true,
//             status: true,
//           },
//         },
//       },
//     });
//   }

//   /**
//    * Delete offer letter record
//    */
//   async deleteOfferLetterRecord(id: string) {
//     return prisma.offerLetter.delete({
//       where: { id },
//     });
//   }
// }

// export const offerLetterRepository = new OfferLetterRepository();
