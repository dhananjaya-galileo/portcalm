import { prisma } from "../../../lib/prisma";
import { ResignationStatus } from "../../../../prisma/generated/prisma/enums";

export class ResignationRepository {
    private readonly cancelWithdrawInclude = {
        employee: true,
        cancelWithdrawRequestedBy: {
            select: { id: true, name: true, email: true, role: true },
        },
        cancelWithdrawDecisionBy: {
            select: { id: true, name: true, email: true, role: true },
        },
    };

    async findEmployeeById(id: string) {
        return prisma.employee.findUnique({
            where: { id, isDeleted: false },
            include: {
                department: true,
            },
        });
    }

    async findActiveResignation(employeeId: string) {
        return prisma.employeeResignation.findFirst({
            where: {
                employeeId,
                status: {
                    notIn: ["REJECTED", "CANCELLED"],
                },
            },
        });
    }

    async createResignation(data: {
        employeeId: string;
        reason: string;
        proposedLwd: Date;
        status: ResignationStatus;
        resignationFileKey?: string;
        resignationFileName?: string;
    }) {
        return prisma.employeeResignation.create({
            data,
        });
    }

    async findResignationById(id: string) {
        return prisma.employeeResignation.findUnique({
            where: { id },
        });
    }

    async findResignationWithEmployee(id: string) {
        return prisma.employeeResignation.findUnique({
            where: { id, employee: { isDeleted: false } },
            include: this.cancelWithdrawInclude,
        });
    }


    async findSupervisorMapping(subordinateId: string) {
        return prisma.supervisorMapping.findFirst({
            where: { subordinateId }
        });
    }

    async updateResignation(id: string, data: any) {
        return prisma.employeeResignation.update({
            where: { id },
            data,
            include: this.cancelWithdrawInclude,
        });
    }

    /** Division Head / Division ER / HRBP / HRBP Head restricted to their own subdivisions; other roles unrestricted (null). */
    async getAccessibleSubdivisions(userId: string, role: string): Promise<string[] | null> {
        const restrictedRoles = ["DIVISION_HEAD", "DIVISION_ER", "HRBP", "HRBP_HEAD"];
        if (!restrictedRoles.includes(role)) return null;

        const subDivs = await prisma.subDivisions.findMany({
            where: {
                OR: [
                    { divisionHeadId: userId },
                    { divisionErId: userId },
                    { hrbpId: userId },
                    { hrbpHeadId: userId },
                ],
            },
            select: { lobCode: true },
        });
        return subDivs.map((s) => s.lobCode);
    }

    /** Pending + decided cancel/withdraw requests in one paginated list, scoped to the acting user's subdivisions */
    async findCancelWithdrawalsPaginated(params: {
        page?: number;
        limit?: number;
        search?: string;
        lobCodes?: string[] | null;
    }) {
        const page = Math.max(1, params.page ?? 1);
        const limit = Math.min(50, Math.max(1, params.limit ?? 10));
        const skip = (page - 1) * limit;

        const employeeWhere: any = {
            isDeleted: false,
            ...(params.lobCodes ? { subdivisionCode: { in: params.lobCodes } } : {}),
        };
        if (params.search) {
            employeeWhere.OR = [
                { fullName: { contains: params.search, mode: "insensitive" } },
                { employeeNo: { contains: params.search, mode: "insensitive" } },
                { email: { contains: params.search, mode: "insensitive" } },
            ];
        }

        const where = {
            employee: employeeWhere,
            OR: [
                { cancelWithdrawStatus: "PENDING_APPROVAL" as const },
                { status: "CANCELLED" as const },
            ],
        };

        const [data, total, pendingCount] = await Promise.all([
            prisma.employeeResignation.findMany({
                where,
                include: this.cancelWithdrawInclude,
                orderBy: { updatedAt: "desc" },
                skip,
                take: limit,
            }),
            prisma.employeeResignation.count({ where }),
            prisma.employeeResignation.count({ where: { employee: employeeWhere, cancelWithdrawStatus: "PENDING_APPROVAL" } }),
        ]);

        return { data, total, page, limit, totalPages: Math.ceil(total / limit), pendingCount };
    }

    async updateEmployeeInactive(employeeId: string, data: { dateOfInactive: Date, reasonForInactive: string, employmentStatus?: any }) {
        return prisma.employee.update({
            where: { id: employeeId },
            data: {
                ...data,
                employmentStatus: "RESIGNED",
            },
        });
    }

    async upsertDiscontinuation(data: any) {
        return prisma.employeeDiscontinuation.upsert({
            where: { resignationId: data.resignationId },
            update: {
                lastWorkingDay: data.lastWorkingDay,
                reason: data.reason,
                isExpat: data.isExpat,
            },
            create: {
                resignationId: data.resignationId,
                employeeId: data.employeeId,
                lastWorkingDay: data.lastWorkingDay,
                reason: data.reason,
                isExpat: data.isExpat,
                status: "PENDING_CHECKLIST",
            },
        });
    }

    async findEmployeeResignations(employeeId: string) {
        return prisma.employeeResignation.findMany({
            where: { employeeId, employee: { isDeleted: false } },
            include: { employee: true },
            orderBy: { createdAt: 'desc' },
        });
    }

    async getDivisionScopes(userId: string) {
        return prisma.userDivisionScope.findMany({
            where: { userId },
            include: { division: true },
        });
    }

    async getSubDivsByDivisionEr(userId: string) {
        return prisma.subDivisions.findMany({
            where: { divisionErId: userId },
            include: { division: true },
        });
    }

    async getSubDivsByDivisionHead(userId: string) {
        return prisma.subDivisions.findMany({
            where: { divisionHeadId: userId },
            include: { division: true },
        });
    }

    async getUserOwnedDivisions(userId: string) {
        return prisma.user.findUnique({
            where: { id: userId },
            select: { ownedDivisions: { select: { productCode: true } } }
        });
    }

    async countResignations(where: any) {
        return prisma.employeeResignation.count({ where });
    }

    async findResignations(params: {
        where: any;
        include?: any;
        orderBy?: any;
        skip?: number;
        take?: number;
    }) {
        return prisma.employeeResignation.findMany(params);
    }

    async findSupervisorMappings(supervisorId: string) {
        return prisma.supervisorMapping.findMany({
            where: { supervisorId },
            select: { subordinateId: true },
        });
    }

    async findResignationFileKey(id: string) {
        return prisma.employeeResignation.findUnique({
            where: { id },
            select: {
                resignationFileKey: true,
                employee: { select: { id: true, email: true, subdivisionCode: true } },
            },
        });
    }

    async findEmployeeMinimal(id: string) {
        return prisma.employee.findUnique({
            where: { id, isDeleted: false },
        });
    }
}
