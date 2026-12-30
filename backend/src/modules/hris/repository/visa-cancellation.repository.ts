import { prisma } from "../../../lib/prisma";

export class VisaCancellationRepository {
    async findEligibleEmployees() {
        return prisma.employeeDiscontinuation.findMany({
            where: {
                isExpat: true,
                isGmSignedServiceLetter: true,
                visaCancellationBatchEmployee: null, // Not yet batched
                employee: {
                    isDeleted: false,
                },
            },
            include: {
                employee: {
                    select: {
                        id: true,
                        fullName: true,
                        employeeId: true,
                        nationality: true,
                        visaImmigration: {
                            select: {
                                passportNumber: true,
                            },
                            take: 1,
                            orderBy: { createdAt: "desc" as any },
                        },
                    },
                },
            },
        });
    }

    async findLastBatch() {
        return prisma.visaCancellationBatch.findFirst({
            orderBy: { createdAt: "desc" },
        });
    }

    async createBatch(data: { batchNumber: string, status: string, discontinuationIds: string[] }) {
        return prisma.visaCancellationBatch.create({
            data: {
                batchNumber: data.batchNumber,
                status: data.status as any,
                employees: {
                    create: data.discontinuationIds.map((id) => ({
                        discontinuationId: id,
                    })),
                },
            },
            include: {
                employees: {
                    include: {
                        discontinuation: {
                            include: {
                                employee: {
                                    include: {
                                        visaImmigration: true,
                                        designation: true,
                                        department: true,
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });
    }

    async findBatchById(batchId: string) {
        return prisma.visaCancellationBatch.findUnique({
            where: { id: batchId },
        });
    }

    async findBatchWithEmployees(batchId: string) {
        return prisma.visaCancellationBatch.findUnique({
            where: { id: batchId },
            include: {
                employees: {
                    include: {
                        discontinuation: {
                            include: {
                                employee: {
                                    include: {
                                        visaImmigration: {
                                            orderBy: { createdAt: "asc" as any }
                                        },
                                        designation: true,
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });
    }


    async updateBatch(batchId: string, data: any) {
        return prisma.visaCancellationBatch.update({
            where: { id: batchId },
            data,
        });
    }

    async findBatches(where: any, params?: { skip?: number, take?: number }) {
        return prisma.visaCancellationBatch.findMany({
            where,
            include: {
                employees: {
                    include: {
                        discontinuation: {
                            include: { employee: true },
                        },
                    },
                },
            },
            orderBy: { createdAt: "desc" },
            skip: params?.skip,
            take: params?.take,
        });
    }

    async countBatches(where: any) {
        return prisma.visaCancellationBatch.count({ where });
    }

    async updateManyDiscontinuations(ids: string[], data: any) {
        return prisma.employeeDiscontinuation.updateMany({
            where: { id: { in: ids } },
            data,
        });
    }

    async findBatchMinimal(batchId: string) {
        return prisma.visaCancellationBatch.findUnique({
            where: { id: batchId },
            select: {
                batchNumber: true,
                documentFileKey: true,
                documentPdfFileKey: true,
                signedDocumentFileKey: true
            },
        });
    }
}
