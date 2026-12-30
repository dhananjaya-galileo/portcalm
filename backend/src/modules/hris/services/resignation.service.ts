import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { Role } from "../../../config/roles";
import { emitSidebarStatsUpdate } from "../../../socket/socket";
import { DivisionHeadApprovalService } from "./division-head-approval.service";
import { S3Service } from "../../../services/s3.service";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import path from "path";
import { ResignationRepository } from "../repository/resignation.repository";
import { CancelWithdrawType, CancelWithdrawStatus } from "../../../../prisma/generated/prisma/enums";

import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { HrisAccessService, HrisActor, HR_UNRESTRICTED_ROLES, SUBDIVISION_SCOPED_ROLES } from "./hris-access.service";

export class ResignationService {
    private appNotificationService = new AppNotificationService();
    private divisionHeadApprovalService = new DivisionHeadApprovalService();
    private s3Service = new S3Service();
    private resignationRepository = new ResignationRepository();
    private access = new HrisAccessService();

    /** Blocks every normal workflow action while a cancel/withdraw request is awaiting Division Head approval. */
    private assertNotPendingCancelWithdraw(resignation: { cancelWithdrawStatus: CancelWithdrawStatus }) {
        if (resignation.cancelWithdrawStatus === CancelWithdrawStatus.PENDING_APPROVAL) {
            throw new ErrorHandler("A cancel/withdraw request is pending approval for this resignation", 400);
        }
    }

    /**
     * 1. Employee initiates a resignation request.
     */
    async submitResignation(
        employeeId: string,
        reason: string,
        proposedLwd: Date,
        resignationFile: Express.Multer.File | undefined,
        actor: HrisActor,
    ) {
        const employee = await this.resignationRepository.findEmployeeById(employeeId);

        if (!employee) throw new ErrorHandler("Employee not found", 404);
        // A resignation can only be filed by the employee themself.
        await this.access.assertCanAccessEmployee(actor, employee, { self: true }, "You can only submit a resignation for yourself");
        if (!employee.activeCarder) throw new ErrorHandler("Only active employees can resign", 400);

        // Check if an active resignation already exists
        const existingResignation = await this.resignationRepository.findActiveResignation(employeeId);

        if (existingResignation) {
            throw new ErrorHandler("You already have an active resignation request.", 409);
        }

        let resignationFileKey: string | undefined;
        let resignationFileName: string | undefined;

        if (resignationFile) {
            resignationFileName = resignationFile.originalname;
            const extension = path.extname(resignationFile.originalname).replace(".", "") || "pdf";

            const key = this.s3Service.generateEntityKey(
                "employees",
                employeeId,
                DOCUMENT_TYPES.RESIGNATION_LETTER,
                undefined,
                extension
            );

            await this.s3Service.uploadFile({
                key,
                body: resignationFile.buffer,
                contentType: resignationFile.mimetype,
            });

            resignationFileKey = key;
        }

        const resignation = await this.resignationRepository.createResignation({
            employeeId,
            reason,
            proposedLwd,
            status: "PENDING_DIVISION_ER",
            resignationFileKey,
            resignationFileName,
        });

        // Notify Division ERs of the employee's division
        await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
            title: "New Resignation Request",
            message: `Employee ${employee.fullName} has submitted a resignation request.`,
            candidateId: employee.id,
            event: "RESIGNATION_SUBMITTED",
            redirectUrl: `/division-er/resignations`,
            divisionCode: employee.divisionCode,
        });



        // Notify HRBP / HRBP Head
        const hrbpRoles = [Role.HRBP, Role.HRBP_HEAD];
        for (const role of hrbpRoles) {
            await this.appNotificationService.notifyRole(role, {
                title: "Resignation Notification",
                message: `Employee ${employee.fullName} has submitted a resignation request.`,
                candidateId: employee.id,
                event: "RESIGNATION_SUBMITTED_HRBP",
                redirectUrl: `/hrbp/dashboard`,
                divisionCode: employee.divisionCode,
            });
        }

        return resignation;
    }

    /**
     * 2. Division ER Reviews the resignation
     */
    async divisionErReview(resignationId: string, reviewerId: string, actor: HrisActor) {
        const resignation = await this.resignationRepository.findResignationWithEmployee(resignationId);

        if (!resignation) throw new ErrorHandler("Resignation not found", 404);
        await this.access.assertCanAccessEmployee(actor, resignation.employee, { scopedRoles: [Role.DIVISION_ER] }, "You are not authorized to review this resignation");
        if (resignation.status !== "PENDING_DIVISION_ER") {
            throw new ErrorHandler("Resignation is not in PENDING_DIVISION_ER status.", 400);
        }
        this.assertNotPendingCancelWithdraw(resignation);

        const mapping = await this.resignationRepository.findSupervisorMapping(resignation.employeeId);

        const updated = await this.resignationRepository.updateResignation(resignationId, {
            status: "PENDING_SUPERVISOR_APPROVAL",
            divisionErReviewerId: reviewerId,
            divisionErReviewedAt: new Date(),
            supervisorId: mapping?.supervisorId ? String(mapping.supervisorId) : undefined,
        });

        // Notify Supervisor for approval
        if (mapping?.supervisorId) {
            await this.appNotificationService.notifyUserById(mapping.supervisorId, {
                title: "Resignation Approval Required",
                message: `Employee ${resignation.employee.fullName} resignation request is pending your review.`,
                candidateId: resignation.employee.id,
                event: "RESIGNATION_SUPERVISOR_REVIEW",
                redirectUrl: `/employee/supervisor/resignations`,
            });
        }

        return updated;
    }

    /**
     * 3. Supervisor Approves / Rejects Resignation and confirms LWD
     */
    async supervisorReview(
        resignationId: string,
        supervisorId: string,
        action: "APPROVE" | "REJECT",
        confirmedLwd: Date,
        effectiveDate: Date,
        comment: string | undefined,
        actor: HrisActor,
    ) {
        const resignation = await this.resignationRepository.findResignationWithEmployee(resignationId);

        if (!resignation) throw new ErrorHandler("Resignation not found", 404);
        if (resignation.supervisorId !== supervisorId) {
            await this.access.assertCanAccessEmployee(actor, resignation.employee, { supervisor: true }, "You are not the supervisor for this resignation");
        }
        if (resignation.status !== "PENDING_SUPERVISOR_APPROVAL") {
            throw new ErrorHandler("Resignation is not pending supervisor approval.", 409);
        }
        this.assertNotPendingCancelWithdraw(resignation);

        if (action === "REJECT") {
            const updated = await this.resignationRepository.updateResignation(resignationId, {
                status: "REJECTED",
                supervisorId,
                supervisorApprovedAt: new Date(),
                supervisorComment: comment,
            });
            // Notify Employee
            return updated;
        }

        const updated = await this.resignationRepository.updateResignation(resignationId, {
            status: "PENDING_DIVISION_HEAD_APPROVAL",
            supervisorId,
            supervisorApprovedAt: new Date(),
            supervisorComment: comment,
            confirmedLwd,
            effectiveDate,
        });

        // Notify Division Head of the employee's division
        const employee = await this.resignationRepository.findEmployeeMinimal(resignation.employeeId);

        await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
            title: "Resignation Pending Approval",
            message: `Supervisor has approved resignation for ${resignation.employee.fullName}. Your approval is required.`,
            candidateId: resignation.employee.id,
            event: "RESIGNATION_DIVISION_HEAD_REVIEW",
            redirectUrl: `/division-head/resignations`,
            divisionCode: employee?.divisionCode || resignation.employee.divisionCode,
        });

        return updated;
    }

    /**
     * 4. Division Head Final Approval & Triggering Discontinuation
     */
    async divisionHeadApproval(
        resignationId: string,
        divisionHeadId: string,
        action: "APPROVE" | "REJECT",
        comment: string | undefined,
        actor: HrisActor
    ) {
        const resignation = await this.resignationRepository.findResignationWithEmployee(resignationId);

        if (!resignation) throw new ErrorHandler("Resignation not found", 404);
        await this.access.assertCanAccessEmployee(actor, resignation.employee, { scopedRoles: [Role.DIVISION_HEAD] }, "You are not authorized to approve this resignation");
        if (resignation.status !== "PENDING_DIVISION_HEAD_APPROVAL") {
            throw new ErrorHandler("Resignation is not pending Division Head approval.", 409);
        }
        this.assertNotPendingCancelWithdraw(resignation);

        if (action === "REJECT") {
            return this.resignationRepository.updateResignation(resignationId, {
                status: "REJECTED",
                divisionHeadId,
                divisionHeadApprovedAt: new Date(),
                divisionHeadComment: comment,
            });
        }

        const updated = await this.resignationRepository.updateResignation(resignationId, {
            status: "APPROVED",
            divisionHeadId,
            divisionHeadApprovedAt: new Date(),
            divisionHeadComment: comment,
        });

        // Update Employee record with inactive details (but keep active for now)
        await this.resignationRepository.updateEmployeeInactive(resignation.employeeId, {
            dateOfInactive: resignation.confirmedLwd || resignation.proposedLwd,
            reasonForInactive: resignation.reason || "Resignation",
        });

        // Create Employee Discontinuation record
        await this.resignationRepository.upsertDiscontinuation({
            resignationId,
            employeeId: resignation.employeeId,
            lastWorkingDay: resignation.confirmedLwd || resignation.proposedLwd,
            reason: resignation.reason,
            isExpat: resignation.employee.isExpat,
        });

        // Notify Payroll, HRBP, HRBP Head, and HR Operations
        const notifyRoles = [
            Role.PAYROLL_TEAM,
            Role.PAYROLL_HEAD,
            Role.PAYROLL_ANALYST,
            Role.DIVISION_ER,
            Role.HRBP,
            Role.HRBP_HEAD,
            Role.HR_OPS,
            Role.HR_MANAGER
        ];

        // If expat, also notify Visa Team for housing, vehicle, and visa cancellation
        if (resignation.employee.isExpat) {
            notifyRoles.push(Role.VISA_TEAM, Role.VISA_TEAM_HEAD);
        }

        for (const role of notifyRoles) {
             let redirectUrl = `/hr-ops/discontinuations`;
             if (role === Role.VISA_TEAM || role === Role.VISA_TEAM_HEAD) {
                 redirectUrl = "/visa/team-head/visa-cancellations";
             } else if (role === Role.DIVISION_ER) {
                 redirectUrl = "/division-er/offboarding";
             } else if (role === Role.PAYROLL_HEAD || role === Role.PAYROLL_ANALYST || role === Role.PAYROLL_TEAM) {
                 redirectUrl = "/payroll/offboarding";
             } else if (role === Role.HRBP || role === Role.HRBP_HEAD) {
                 redirectUrl = "/hrbp/offboarding";
             }

            await this.appNotificationService.notifyRole(role as Role, {
                title: "Resignation Approved - Initiate Exit Formalities",
                message: `Division Head has approved resignation for ${resignation.employee.fullName}. Please initiate exit formalities${resignation.employee.isExpat ? " and visa cancellation" : ""}.`,
                candidateId: resignation.employee.id,
                event: "RESIGNATION_APPROVED_EXIT_INITIATED",
                redirectUrl,
                divisionCode: resignation.employee.divisionCode,
            });
        }

        this.broadcastStats();

        return updated;
    }

    async getEmployeeResignations(employeeId: string, actor: HrisActor) {
        await this.access.assertCanAccessEmployeeId(actor, employeeId, {
            self: true,
            supervisor: true,
            scopedRoles: SUBDIVISION_SCOPED_ROLES,
            unrestrictedRoles: HR_UNRESTRICTED_ROLES,
        }, "You are not authorized to view these resignations");
        return this.resignationRepository.findEmployeeResignations(employeeId);
    }

    async getPendingDivisionErRequests(userId: string, params?: { page?: number; limit?: number; search?: string }) {
        const page = params?.page ? parseInt(params.page as any) : undefined;
        const limit = params?.limit ? parseInt(params.limit as any) : undefined;
        const search = params?.search;

        // Find subdivisions this ER has scope for
        const subDivs = await this.resignationRepository.getSubDivsByDivisionEr(userId);
        const uniqueLobCodes = [...new Set(subDivs.map(s => s.lobCode))];

        const where: any = {
            status: "PENDING_DIVISION_ER",
            employee: { subdivisionCode: { in: uniqueLobCodes }, isDeleted: false }
        };

        if (search) {
            where.employee = {
                ...where.employee,
                OR: [
                    { fullName: { contains: search, mode: "insensitive" } },
                    { employeeNo: { contains: search, mode: "insensitive" } },
                    { employeeId: { contains: search, mode: "insensitive" } },
                    { email: { contains: search, mode: "insensitive" } },
                    { nicOrPassport: { contains: search, mode: "insensitive" } },
                ],
            };
        }

        if (page && limit) {
            const skip = (page - 1) * limit;
            const [data, total] = await Promise.all([
                this.resignationRepository.findResignations({
                    where,
                    include: { employee: true },
                    orderBy: { createdAt: 'desc' },
                    skip,
                    take: limit,
                }),
                this.resignationRepository.countResignations(where),
            ]);
            return {
                data,
                pagination: { total, page, limit, totalPages: Math.ceil(total / limit) }
            };
        }

        return this.resignationRepository.findResignations({
            where,
            include: { employee: true },
            orderBy: { createdAt: 'desc' },
        });
    }

    async getDivisionErRequests(userId: string, params?: { page?: number; limit?: number; search?: string }) {
        const page = params?.page ? parseInt(params.page as any) : undefined;
        const limit = params?.limit ? parseInt(params.limit as any) : undefined;
        const search = params?.search;

        // Find subdivisions this ER has scope for
        const subDivs = await this.resignationRepository.getSubDivsByDivisionEr(userId);
        const uniqueLobCodes = [...new Set(subDivs.map(s => s.lobCode))];

        const where: any = {
            employee: { subdivisionCode: { in: uniqueLobCodes }, isDeleted: false },
            status: { not: "PENDING_DIVISION_ER" }
        };

        if (search) {
            where.employee = {
                ...where.employee,
                OR: [
                    { fullName: { contains: search, mode: "insensitive" } },
                    { employeeNo: { contains: search, mode: "insensitive" } },
                    { employeeId: { contains: search, mode: "insensitive" } },
                    { email: { contains: search, mode: "insensitive" } },
                    { nicOrPassport: { contains: search, mode: "insensitive" } },
                ],
            };
        }

        if (page && limit) {
            const skip = (page - 1) * limit;
            const [data, total] = await Promise.all([
                this.resignationRepository.findResignations({
                    where,
                    include: { employee: true },
                    orderBy: { createdAt: 'desc' },
                    skip,
                    take: limit,
                }),
                this.resignationRepository.countResignations(where),
            ]);
            return {
                data,
                pagination: { total, page, limit, totalPages: Math.ceil(total / limit) }
            };
        }

        return this.resignationRepository.findResignations({
            where,
            include: { employee: true },
            orderBy: { createdAt: 'desc' },
        });
    }

    async getPendingSupervisorRequests(supervisorId: string, params?: { page?: number; limit?: number; search?: string }) {
        const page = params?.page ? parseInt(params.page as any) : undefined;
        const limit = params?.limit ? parseInt(params.limit as any) : undefined;
        const search = params?.search;

        // Find employees where this user is the supervisor
        const mappings = await this.resignationRepository.findSupervisorMappings(supervisorId);
        const subordinateIds = mappings.map(m => m.subordinateId);

        const where: any = {
            status: "PENDING_SUPERVISOR_APPROVAL",
            OR: [
                { employeeId: { in: subordinateIds } },
                { supervisorId: supervisorId }
            ],
            employee: { isDeleted: false }
        };

        if (search) {
            where.employee = {
                OR: [
                    { fullName: { contains: search, mode: "insensitive" } },
                    { employeeNo: { contains: search, mode: "insensitive" } },
                    { employeeId: { contains: search, mode: "insensitive" } },
                    { email: { contains: search, mode: "insensitive" } },
                    { nicOrPassport: { contains: search, mode: "insensitive" } },
                ],
            };
        }

        if (page && limit) {
            const skip = (page - 1) * limit;
            const [data, total] = await Promise.all([
                this.resignationRepository.findResignations({
                    where,
                    include: { employee: true },
                    orderBy: { createdAt: 'desc' },
                    skip,
                    take: limit,
                }),
                this.resignationRepository.countResignations(where),
            ]);
            return {
                data,
                pagination: { total, page, limit, totalPages: Math.ceil(total / limit) }
            };
        }

        return this.resignationRepository.findResignations({
            where,
            include: { employee: true },
            orderBy: { createdAt: 'desc' },
        });
    }

    async getSupervisorRequests(supervisorId: string, params?: { page?: number; limit?: number; search?: string }) {
        const page = params?.page ? parseInt(params.page as any) : undefined;
        const limit = params?.limit ? parseInt(params.limit as any) : undefined;
        const search = params?.search;

        const mappings = await this.resignationRepository.findSupervisorMappings(supervisorId);
        const subordinateIds = mappings.map(m => m.subordinateId);

        const where: any = {
            employeeId: { in: subordinateIds },
            status: { not: "PENDING_SUPERVISOR_APPROVAL" },
            employee: { isDeleted: false }
        };

        if (search) {
            where.employee = {
                OR: [
                    { fullName: { contains: search, mode: "insensitive" } },
                    { employeeNo: { contains: search, mode: "insensitive" } },
                    { employeeId: { contains: search, mode: "insensitive" } },
                    { email: { contains: search, mode: "insensitive" } },
                    { nicOrPassport: { contains: search, mode: "insensitive" } },
                ],
            };
        }

        if (page && limit) {
            const skip = (page - 1) * limit;
            const [data, total] = await Promise.all([
                this.resignationRepository.findResignations({
                    where,
                    include: { employee: true },
                    orderBy: { createdAt: 'desc' },
                    skip,
                    take: limit,
                }),
                this.resignationRepository.countResignations(where),
            ]);
            return {
                data,
                pagination: { total, page, limit, totalPages: Math.ceil(total / limit) }
            };
        }

        return this.resignationRepository.findResignations({
            where,
            include: { employee: true },
            orderBy: { createdAt: 'desc' },
        });
    }

    async getPendingDivisionHeadRequests(divisionHeadId: string, params?: { page?: number; limit?: number; search?: string }) {
        const page = params?.page ? parseInt(params.page as any) : undefined;
        const limit = params?.limit ? parseInt(params.limit as any) : undefined;
        const search = params?.search;

        // Find subdivisions this Head has scope for
        const subDivs = await this.resignationRepository.getSubDivsByDivisionHead(divisionHeadId);
        const uniqueLobCodes = [...new Set(subDivs.map(s => s.lobCode))];

        const where: any = {
            status: "PENDING_DIVISION_HEAD_APPROVAL",
            employee: { subdivisionCode: { in: uniqueLobCodes }, isDeleted: false },
        };

        if (search) {
            where.employee = {
                ...where.employee,
                OR: [
                    { fullName: { contains: search, mode: "insensitive" } },
                    { employeeNo: { contains: search, mode: "insensitive" } },
                    { employeeId: { contains: search, mode: "insensitive" } },
                    { email: { contains: search, mode: "insensitive" } },
                    { nicOrPassport: { contains: search, mode: "insensitive" } },
                ],
            };
        }

        if (page && limit) {
            const skip = (page - 1) * limit;
            const [data, total] = await Promise.all([
                this.resignationRepository.findResignations({
                    where,
                    include: { employee: true },
                    orderBy: { createdAt: 'desc' },
                    skip,
                    take: limit,
                }),
                this.resignationRepository.countResignations(where),
            ]);
            return {
                data,
                pagination: { total, page, limit, totalPages: Math.ceil(total / limit) }
            };
        }

        return this.resignationRepository.findResignations({
            where,
            include: { employee: true },
            orderBy: { createdAt: 'desc' },
        });
    }

    async getDivisionHeadRequests(divisionHeadId: string, params?: { page?: number; limit?: number; search?: string }) {
        const page = params?.page ? parseInt(params.page as any) : undefined;
        const limit = params?.limit ? parseInt(params.limit as any) : undefined;
        const search = params?.search;

        // Find subdivisions this Head has scope for
        const subDivs = await this.resignationRepository.getSubDivsByDivisionHead(divisionHeadId);
        const uniqueLobCodes = [...new Set(subDivs.map(s => s.lobCode))];

        const where: any = {
            employee: { subdivisionCode: { in: uniqueLobCodes }, isDeleted: false },
            status: {
                in: [
                    "APPROVED",
                    "REJECTED"
                ],
            },
        };

        if (search) {
            where.employee = {
                ...where.employee,
                OR: [
                    { fullName: { contains: search, mode: "insensitive" } },
                    { employeeNo: { contains: search, mode: "insensitive" } },
                    { employeeId: { contains: search, mode: "insensitive" } },
                    { email: { contains: search, mode: "insensitive" } },
                    { nicOrPassport: { contains: search, mode: "insensitive" } },
                ],
            };
        }

        if (page && limit) {
            const skip = (page - 1) * limit;
            const [data, total] = await Promise.all([
                this.resignationRepository.findResignations({
                    where,
                    include: { employee: true },
                    orderBy: { createdAt: 'desc' },
                    skip,
                    take: limit,
                }),
                this.resignationRepository.countResignations(where),
            ]);
            return {
                data,
                pagination: { total, page, limit, totalPages: Math.ceil(total / limit) }
            };
        }

        return this.resignationRepository.findResignations({
            where,
            include: { employee: true },
            orderBy: { createdAt: 'desc' },
        });
    }

    private async broadcastStats() {
        try {
            const stats = await this.divisionHeadApprovalService.getSidebarStats();
            emitSidebarStatsUpdate(
                [Role.HR_MANAGER, Role.HR_OPS, Role.DIVISION_HEAD, Role.ONBOARDING_REVIEWER, Role.GM, Role.CEO],
                stats
            );
        } catch (err) {
            console.error("Failed to broadcast sidebar stats update:", err);
        }
    }

    async getResignationFile(resignationId: string, actor: HrisActor) {
        const resignation = await this.resignationRepository.findResignationFileKey(resignationId);

        if (!resignation || !resignation.resignationFileKey) {
            throw new ErrorHandler("Resignation file not found", 404);
        }
        await this.access.assertCanAccessEmployee(actor, resignation.employee, {
            self: true,
            supervisor: true,
            scopedRoles: SUBDIVISION_SCOPED_ROLES,
            unrestrictedRoles: HR_UNRESTRICTED_ROLES,
        }, "You are not authorized to view this resignation file");

        // Proxy the file bits directly from S3 instead of sending signed URL (more secure)
        return this.s3Service.getFileByKey(resignation.resignationFileKey);
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // CANCEL / WITHDRAW: Employee (or their supervisor) requests it (needs Division
    // Head approval); Division Head, Division ER, HR Ops, HR Manager, or HRBP raising
    // it on behalf applies immediately only when raised by Division Head, who is also
    // the approver.
    // ─────────────────────────────────────────────────────────────────────────────
    async requestCancelOrWithdraw(
        id: string,
        actedBy: { userId: string; employeeId?: string; role: Role },
        reason: string,
        type: "CANCEL" | "WITHDRAW" = "CANCEL",
    ) {
        if (!reason?.trim()) throw new ErrorHandler("Reason is required", 400);

        const resignation = await this.resignationRepository.findResignationWithEmployee(id);
        if (!resignation) throw new ErrorHandler("Resignation not found", 404);

        const terminalStatuses = ["APPROVED", "REJECTED", "CANCELLED"];
        if (terminalStatuses.includes(resignation.status)) {
            throw new ErrorHandler("This resignation has already been finalized and cannot be cancelled or withdrawn", 409);
        }
        this.assertNotPendingCancelWithdraw(resignation);

        if (
            actedBy.role === Role.EMPLOYEE &&
            actedBy.employeeId !== resignation.employeeId &&
            actedBy.userId !== resignation.supervisorId
        ) {
            throw new ErrorHandler("You are not authorized to cancel or withdraw this resignation", 403);
        }

        if (
            actedBy.role === Role.DIVISION_HEAD ||
            actedBy.role === Role.DIVISION_ER ||
            actedBy.role === Role.HRBP ||
            actedBy.role === Role.HRBP_HEAD
        ) {
            const lobCodes = await this.resignationRepository.getAccessibleSubdivisions(actedBy.userId, actedBy.role);
            if (!lobCodes || !lobCodes.includes(resignation.employee.subdivisionCode ?? "")) {
                throw new ErrorHandler("You are not authorized to act on this resignation", 403);
            }
        }

        const cancelType = type === "WITHDRAW" ? CancelWithdrawType.WITHDRAW : CancelWithdrawType.CANCEL;
        const actionLabel = cancelType === CancelWithdrawType.WITHDRAW ? "withdraw" : "cancel";

        // Division Head is also the approver for this workflow — nothing to route to.
        if (actedBy.role === Role.DIVISION_HEAD) {
            const updated = await this.resignationRepository.updateResignation(id, {
                status: "CANCELLED",
                cancelWithdrawType: cancelType,
                cancelWithdrawReason: reason.trim(),
                cancelWithdrawRequestedById: actedBy.userId,
                cancelWithdrawRequestedAt: new Date(),
                cancelWithdrawDecisionById: actedBy.userId,
                cancelWithdrawDecisionAt: new Date(),
                cancelWithdrawDecisionComment: "Auto-approved (raised by Division Head)",
            });

            await this.appNotificationService.notifyEmployee(resignation.employeeId, {
                title: `Resignation ${actionLabel}led`,
                message: `Your resignation request has been ${actionLabel}led by the Division Head.`,
                event: "RESIGNATION_CANCELLED",
                redirectUrl: `/employee/resignations`,
            }).catch(() => {});

            return updated;
        }

        const updated = await this.resignationRepository.updateResignation(id, {
            cancelWithdrawType: cancelType,
            cancelWithdrawStatus: CancelWithdrawStatus.PENDING_APPROVAL,
            cancelWithdrawReason: reason.trim(),
            cancelWithdrawRequestedById: actedBy.userId,
            cancelWithdrawRequestedAt: new Date(),
        });

        await this.appNotificationService.notifyRole(Role.DIVISION_HEAD, {
            title: `Resignation — ${actionLabel === "withdraw" ? "Withdrawal" : "Cancellation"} Approval Required`,
            message: `A request to ${actionLabel} ${resignation.employee.fullName}'s resignation needs your approval.`,
            candidateId: resignation.id,
            candidateName: resignation.employee.fullName,
            event: "RESIGNATION_CANCEL_WITHDRAW_REQUESTED",
            redirectUrl: `/division-head/resignations`,
            divisionCode: resignation.employee.divisionCode,
        }).catch(() => {});

        return updated;
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // DIVISION HEAD: Get pending + decided cancel/withdraw requests in one paginated list
    // ─────────────────────────────────────────────────────────────────────────────
    async getCancelWithdrawals(
        actedBy: { userId: string; role: Role },
        params: { page?: number; limit?: number; search?: string },
    ) {
        const lobCodes = await this.resignationRepository.getAccessibleSubdivisions(actedBy.userId, actedBy.role);
        return this.resignationRepository.findCancelWithdrawalsPaginated({ ...params, lobCodes });
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // DIVISION HEAD: Approve or reject a pending cancel/withdraw request
    // ─────────────────────────────────────────────────────────────────────────────
    async decideCancelWithdraw(
        id: string,
        actedBy: { userId: string; role: Role },
        decision: "APPROVE" | "REJECT",
        comment?: string,
    ) {
        const resignation = await this.resignationRepository.findResignationWithEmployee(id);
        if (!resignation) throw new ErrorHandler("Resignation not found", 404);

        if (actedBy.role === Role.DIVISION_HEAD) {
            const lobCodes = await this.resignationRepository.getAccessibleSubdivisions(actedBy.userId, actedBy.role);
            if (!lobCodes || !lobCodes.includes(resignation.employee.subdivisionCode ?? "")) {
                throw new ErrorHandler("You are not authorized to act on this resignation", 403);
            }
        }

        if (resignation.cancelWithdrawStatus !== CancelWithdrawStatus.PENDING_APPROVAL) {
            throw new ErrorHandler("There is no pending cancel/withdraw request for this resignation", 400);
        }

        const isWithdraw = resignation.cancelWithdrawType === CancelWithdrawType.WITHDRAW;
        const actionLabel = isWithdraw ? "withdrawal" : "cancellation";

        const updated = await this.resignationRepository.updateResignation(id, {
            status: decision === "APPROVE" ? "CANCELLED" : resignation.status,
            cancelWithdrawStatus: CancelWithdrawStatus.NONE,
            cancelWithdrawDecisionById: actedBy.userId,
            cancelWithdrawDecisionAt: new Date(),
            cancelWithdrawDecisionComment: comment ?? "",
        });

        // Notify whoever actually raised the request.
        const requester = resignation.cancelWithdrawRequestedBy;
        if (requester) {
            await this.appNotificationService.notifyUserById(requester.id, {
                title: decision === "APPROVE" ? `Resignation ${actionLabel} approved` : `Resignation ${actionLabel} request rejected`,
                message:
                    decision === "APPROVE"
                        ? `Your request to ${isWithdraw ? "withdraw" : "cancel"} ${resignation.employee.fullName}'s resignation has been approved.`
                        : `Your request to ${isWithdraw ? "withdraw" : "cancel"} ${resignation.employee.fullName}'s resignation has been rejected.`,
                event: decision === "APPROVE" ? "RESIGNATION_CANCEL_WITHDRAW_APPROVED" : "RESIGNATION_CANCEL_WITHDRAW_REJECTED",
                redirectUrl: `/employee/resignations`,
            }).catch(() => {});
        }

        if (decision === "APPROVE") {
            await this.appNotificationService.notifyEmployee(resignation.employeeId, {
                title: `Resignation ${actionLabel}`,
                message: `Your resignation has been ${isWithdraw ? "withdrawn" : "cancelled"}.`,
                event: "RESIGNATION_CANCELLED",
                redirectUrl: `/employee/resignations`,
            }).catch(() => {});
        }

        return updated;
    }
}
