import { S3Service } from "../../../services/s3.service";
import { DocumentService } from "../../templateEngine/services/document.service";
import { UserSignService } from "../../user/services/userSign.service";
import path from "path";
import os from "os";
import { writeFileSync, unlinkSync, existsSync } from "fs";
import { randomUUID } from "crypto";
import { VisaCancellationRepository } from "../repository/visa-cancellation.repository";
import { ConfigRepository } from "../../config/repository/config.repository";
import { buildDateParts } from "../../../utils/date";

import ErrorHandler from "../../../middlewares/errorHandler.middleware";

const APPROVER_ROLE_LABELS: Record<string, string> = {
    GM: "General Manager",
    GENERAL_HR_MANAGER: "General HR Manager",
    SENIOR_MANAGER_HR: "Senior Manager Human Resources",
    CEO: "Chief Executive Officer",
    COO: "Chief Operating Officer",
};

export class VisaCancellationService {
    private s3Service = new S3Service();
    private userSignService = new UserSignService();
    private visaCancellationRepository = new VisaCancellationRepository();
    private configRepository = new ConfigRepository();

    async getEligibleExpatEmployees() {
        return this.visaCancellationRepository.findEligibleEmployees();
    }

    async createBatch(discontinuationIds: string[]) {
        const batchNumber = await this.configRepository.getNextVisaCancellationBatchNumber();

        const batch = await this.visaCancellationRepository.createBatch({
            batchNumber,
            status: "PENDING",
            discontinuationIds,
        });

        // Generate the batch document (Letter)
        await this.generateBatchDocument(batch.id);

        return batch;
    }

    async generateBatchDocument(batchId: string) {
        const batch = await this.visaCancellationRepository.findBatchWithEmployees(batchId);

        if (!batch) throw new ErrorHandler("Batch not found", 404);

        const templatePath = path.resolve(
            __dirname,
            "../templates/Visa_Cancellation_Request_Letter.docx",
        );

        // Build fields for docxtemplater
        const tableData: any[] = [];
        let counter = 1;

        batch.employees.forEach((be) => {
            const d = be.discontinuation;
            const emp = d?.employee;
            if (!emp) return;

            // 1. Add the main employee (SELF or no relation specified)
            const mainVisa = emp.visaImmigration?.find(v => !v.relationWithCandidate || v.relationWithCandidate === "SELF");
            const resignedDateParts = d?.lastWorkingDay ? buildDateParts(new Date(d.lastWorkingDay)) : null;
            tableData.push({
                sno: counter++,
                name: emp.fullName || "N/A",
                passport_no: mainVisa?.passportNumber || emp.nicOrPassport || "N/A",
                designation: emp.designation?.title || "N/A",
                resigned_date: resignedDateParts ? resignedDateParts.day : "N/A",
                resigned_date_suffix: resignedDateParts ? resignedDateParts.suffix : "",
                resigned_date_end: resignedDateParts ? resignedDateParts.monthyear : "",
            });

            // 2. Add dependents (SPOUSE, CHILDREN, DEPENDENT)
            const dependents = emp.visaImmigration?.filter(v =>
                v.relationWithCandidate === "SPOUSE" ||
                v.relationWithCandidate === "CHILDREN" ||
                v.relationWithCandidate === "DEPENDENT"
            ) || [];
            dependents.forEach((dep) => {
                tableData.push({
                    sno: counter++,
                    name: dep.passportFullName || "N/A",
                    passport_no: dep.passportNumber || "N/A",
                    designation: emp.designation?.title || "N/A",
                    resigned_date: resignedDateParts ? resignedDateParts.day : "N/A",
                    resigned_date_suffix: resignedDateParts ? resignedDateParts.suffix : "",
                    resigned_date_end: resignedDateParts ? resignedDateParts.monthyear : "",
                });
            });
        });

        const todayParts = buildDateParts(new Date());
        const fields = {
            date: todayParts.day,
            date_suffix: todayParts.suffix,
            date_end: todayParts.monthyear,
            batch_reference: batch.batchNumber,
            tr: tableData,
            // These are deferred until GM signing — preserve as active tags in the DOCX
            general_manager_name: "<%general_manager_name%>",
            approver_role_title: "<%approver_role_title%>",
            signature_role: "<%signature_role%>",
        };

        // Use generateDocxWithSignature + preserveImageTags so the sign image placeholder
        // stays as an active template tag in the stored DOCX for the signing step.
        const docxBuffer = DocumentService.generateDocxWithSignature(
            templatePath,
            fields,
            undefined,
            ["general_manager_sign", "approver_sign"],
        );

        const safeBatchNum = batch.batchNumber.replace(/[\/\\]/g, "_");
        const docxS3Key = `visa-cancellations/${batch.id}/Visa_Cancellation_Request_${safeBatchNum}.docx`;

        await this.s3Service.uploadFile({
            key: docxS3Key,
            body: docxBuffer,
            contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });

        await this.visaCancellationRepository.updateBatch(batchId, {
            documentFileKey: docxS3Key,
            documentPdfFileKey: docxS3Key
        });
    }

    async getBatches(role: string, params?: { page?: number, limit?: number }) {
        const where: any = {};
        if (role === "GM") {
            where.status = { in: ["PENDING", "APPROVED"] };
        }

        const page = params?.page;
        const limit = params?.limit;

        if (page && limit) {
            const skip = (page - 1) * limit;
            const [data, total] = await Promise.all([
                this.visaCancellationRepository.findBatches(where, { skip, take: limit }),
                this.visaCancellationRepository.countBatches(where),
            ]);

            return {
                data,
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages: Math.ceil(total / limit),
                },
            };
        }

        const data = await this.visaCancellationRepository.findBatches(where);

        return { data };
    }

    async gmApproveBatch(
        batchId: string,
        gm: { id: string; name: string },
        signatureFile?: Express.Multer.File,
        approverRole?: string,
    ) {
        const batch = await this.visaCancellationRepository.findBatchWithEmployees(batchId);

        if (!batch || !batch.documentFileKey)
            throw new ErrorHandler("Batch not found or letter not generated", 404);

        // 1. Resolve GM signature buffer
        if (signatureFile) {
            await this.userSignService.uploadSign(gm.id, signatureFile);
        }
        const signBuffer = await this.userSignService.getUserSignBuffer(gm.id);
        if (!signBuffer)
            throw new ErrorHandler("No signature found for GM. Please upload in profile first.", 400);

        const signatureTempPath = path.join(
            os.tmpdir(),
            `visa_sign_${gm.id}_${randomUUID()}.png`,
        );
        writeFileSync(signatureTempPath, signBuffer);

        let tempDocxPath = "";

        try {
            // Fetch the stored DOCX from S3
            const { buffer: docxFileBuffer } = await this.s3Service.getFileByKey(batch.documentFileKey);
            tempDocxPath = path.join(os.tmpdir(), `visa_docx_${randomUUID()}.docx`);
            writeFileSync(tempDocxPath, docxFileBuffer);

            // Re-render the stored DOCX: fill in deferred fields + embed the signature image
            const fields = {
                general_manager_name: gm.name,
                approver_role_title: APPROVER_ROLE_LABELS[approverRole ?? "GM"] ?? "General Manager",
                signature_role: APPROVER_ROLE_LABELS[approverRole ?? "GM"] ?? "General Manager",
            };

            const pdfBuffer = await DocumentService.generatePdfWithSignature(
                tempDocxPath,
                fields,
                {
                    general_manager_sign: signatureTempPath,
                    approver_sign: signatureTempPath,
                },
            );

            // Upload signed PDF — same base key, swap .docx → .pdf
            const s3SignedKey = batch.documentFileKey.replace(/\.docx$/, ".pdf");
            await this.s3Service.uploadFile({
                key: s3SignedKey,
                body: pdfBuffer,
                contentType: "application/pdf",
            });

            const res = await this.visaCancellationRepository.updateBatch(batchId, {
                status: "APPROVED",
                gmApprovedById: gm.id,
                gmApprovedAt: new Date(),
                signedDocumentFileKey: s3SignedKey,
            });

            await this.visaCancellationRepository.updateManyDiscontinuations(batch.employees.map((e) => e.discontinuationId), {
                isVisaCancellationReqGenerated: true,
                isGmApprovedVisaCancellation: true
            });

            return res;
        } finally {
            if (existsSync(signatureTempPath)) unlinkSync(signatureTempPath);
            if (tempDocxPath && existsSync(tempDocxPath)) unlinkSync(tempDocxPath);
        }
    }

    async getBatchRequestPdf(batchId: string) {
        const batch = await this.visaCancellationRepository.findBatchMinimal(batchId);
        if (!batch) throw new ErrorHandler("Batch not found", 404);

        const fileKey = batch.signedDocumentFileKey ?? batch.documentPdfFileKey ?? batch.documentFileKey;
        if (!fileKey) throw new ErrorHandler("Document not generated yet", 400);

        const safeNum = batch.batchNumber.replace(/[\/\\]/g, "_");
        const filename = `Visa_Cancellation_Batch_${safeNum}.pdf`;

        // Proxy the file bits directly from S3 instead of sending signed URL (more secure)
        const result = await this.s3Service.getFileByKey(fileKey);
        return { ...result, filename };
    }
}