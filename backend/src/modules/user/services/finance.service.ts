import { Prisma } from "../../../../prisma/generated/prisma/client";
import { Role } from "../../../config/roles";
import { BaseService } from "../../../core/BaseService";
import { getPrismaClient } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import HashService from "../../../security/encryption/hash";
import {
  CompanyDto,
  FeeItemDto,
  SubDivisionDto,
  UpdateDivisionDto,
} from "../dtos/divisions.dto";
import { DivisionsRepository } from "../repositories/divisions.repository";
import { RolesRepository } from "../repositories/roles.repository";
import { UserRepository } from "../repositories/user.repository";
import { Request } from "express";
import { UserRolesRepository } from "../repositories/userRoles.repository";
import { logAudit } from "../../audit/hooks/manualAuditHook";
import { ClientServiceNotificationService } from "./clientServiceNotification.service";

export class FinanceService extends BaseService {
  private clientServiceNotifier = new ClientServiceNotificationService();

  /**
   * Create a new division
   */
  public async createDivision(
    company: CompanyDto,
    subDivisions: SubDivisionDto[],
    feeConfiguration: FeeItemDto[],
    req: Request
  ) {
    const divisionsRepository = new DivisionsRepository();
    const userRepository = new UserRepository();
    const rolesRepository = new RolesRepository();
    const userRolesRepository = new UserRolesRepository();

    const role = await rolesRepository.findByName(Role.DIVISION_HEAD);
    if (!role) {
      throw new ErrorHandler(`Role ${Role.DIVISION_HEAD} does not exist`, 400);
    }

    // User creation/lookup - reuse emailExists result
    const user = await userRepository.findByEmail(company.email); // We already have this from the validation

    if (user) {
      throw new ErrorHandler("This email id is already registered", 400);
    }

    // Collect all user IDs that need validation
    const userIdsToValidate = new Set<string>();
    const divisionHeadIds: string[] = [];
    const divisionErIds: string[] = [];

    if (subDivisions && subDivisions.length > 0) {
      subDivisions.forEach((sub) => {
        if (sub.divisionHeadId) {
          userIdsToValidate.add(sub.divisionHeadId);
          divisionHeadIds.push(sub.divisionHeadId);
        }
        if (sub.divisionErId) {
          userIdsToValidate.add(sub.divisionErId);
          divisionErIds.push(sub.divisionErId);
        }
        if (sub.hrbpId) userIdsToValidate.add(sub.hrbpId);
        if (sub.hrbpHeadId) userIdsToValidate.add(sub.hrbpHeadId);
      });
    }

    // Parallel validation - batch all checks together
    const [
      emailExists,
      productCodeExists,
      phoneExists,
      registrationNumberExists,
      existingUsers,
      existingLobCodes,
      divisionErAssignments,
    ] = await Promise.all([
      divisionsRepository.ownerEmailExists(company.email),
      divisionsRepository.productCodeExists(company.productCode),
      divisionsRepository.phoneExists(company.phone),
      divisionsRepository.registrationNumberExists(company.registrationNumber),
      // Batch fetch all users in one query
      userIdsToValidate.size > 0
        ? userRepository.findByIds(Array.from(userIdsToValidate))
        : Promise.resolve([]),
      // Batch fetch all LOB codes in one query
      subDivisions && subDivisions.length > 0
        ? divisionsRepository.lobCodesExist(subDivisions.map((s) => s.lobCode))
        : Promise.resolve([]),
      // Check division ER assignments
      divisionHeadIds.length > 0 || divisionErIds.length > 0
        ? divisionsRepository.checkdivisionErAssignments({
          divisionHeadIds,
          divisionErIds,
        })
        : Promise.resolve({
          conflictingdivisionHeads: [],
          conflictingdivisionErs: [],
        }),
    ]);

    // Check division-level validation results
    if (emailExists) {
      throw new ErrorHandler("Email is already registered", 400);
    }
    if (productCodeExists) {
      throw new ErrorHandler("Product code is already registered", 400);
    }
    if (phoneExists) {
      throw new ErrorHandler("Phone number is already registered", 400);
    }
    if (registrationNumberExists) {
      throw new ErrorHandler("Registration number is already registered", 400);
    }

    // Validate users exist (batch validation)
    if (userIdsToValidate.size > 0) {
      const existingUserIds = new Set(existingUsers.map((u: any) => u.id));

      for (const sub of subDivisions!) {
        if (sub.divisionHeadId && !existingUserIds.has(sub.divisionHeadId)) {
          throw new ErrorHandler("Division Head does not exist", 400);
        }
        if (sub.divisionErId && !existingUserIds.has(sub.divisionErId)) {
          throw new ErrorHandler("Division ER does not exist", 400);
        }
        if (sub.hrbpId && !existingUserIds.has(sub.hrbpId)) {
          throw new ErrorHandler("HRBP does not exist", 400);
        }
        if (sub.hrbpHeadId && !existingUserIds.has(sub.hrbpHeadId)) {
          throw new ErrorHandler("HRBP Head does not exist", 400);
        }
      }
    }

    // Validate LOB codes (batch validation)
    if (existingLobCodes.length > 0) {
      throw new ErrorHandler(`LOB code is already registered`, 400);
    }

    // Validate division ER assignments
    if (divisionErAssignments.conflictingdivisionHeads.length > 0) {
      const conflicts = divisionErAssignments.conflictingdivisionHeads
        .map((c) => `${c.lobName} (${c.lobCode})`)
        .join(", ");
      throw new ErrorHandler(
        `Division Head is already assigned to other subdivision(s): ${conflicts}`,
        400
      );
    }

    if (divisionErAssignments.conflictingdivisionErs.length > 0) {
      const conflicts = divisionErAssignments.conflictingdivisionErs
        .map((c) => `${c.lobName} (${c.lobCode})`)
        .join(", ");
      throw new ErrorHandler(
        `Division ER is already assigned to other subdivision(s): ${conflicts}`,
        400
      );
    }

    const createdDivision = await this.executeInTransaction(async (tx) => {
      const newUser = await userRepository.create(
        {
          name: company.ownerName,
          email: company.email,
          phone: company.phone,
          role: Role.DIVISION_HEAD,
          passwordHash: HashService.generateRandomPassword(12),
          createdBy: (req as any).user.id,
        },
        tx
      );
      const division = await divisionsRepository.createDivision(
        {
          companyName: company.companyName,
          productCode: company.productCode,
          registrationNumber: company.registrationNumber,
          address: company.address,
          phone: company.phone,
          ownerName: company.ownerName,
          owner: {
            connect: {
              email: company.email,
            },
          },
          countryName: company.countryName,
          ...(company.signedDate && { signedDate: new Date(company.signedDate) }),
          ...(company.agreementValidityPeriod && { agreementValidityPeriod: company.agreementValidityPeriod }),
        },
        tx
      );

      // Prepare all creation operations
      const creationPromises = [];

      // Create fee structure — group flat items into JSON columns
      if (feeConfiguration && feeConfiguration.length > 0) {
        const { fixedFees, localEmployeeFees, expatEmployeeFees } =
          FeeItemDto.buildFeeJsonStructure(feeConfiguration);
        creationPromises.push(
          getPrismaClient(tx).divisionsFeeStructure.create({
            data: {
              divisionId: division.id,
              fixedFees,
              localEmployeeFees,
              expatEmployeeFees,
            },
          })
        );
      }

      // Create subdivisions
      if (subDivisions && subDivisions.length > 0) {
        subDivisions.forEach((subDivision) => {
          creationPromises.push(
            divisionsRepository.createSubDivision(
              {
                division: { connect: { id: division.id } },
                lobName: subDivision.lobName,
                lobCode: subDivision.lobCode,
                // ...(subDivision.hrbpHeadId && {
                //   hrbpHead: {
                //     connect: { id: subDivision.hrbpHeadId },
                //   },
                // }),
                // ...(subDivision.hrbpId && {
                //   hrbp: {
                //     connect: { id: subDivision.hrbpId },
                //   },
                // }),
                // ...(subDivision.divisionHeadId && {
                //   divisionHead: {
                //     connect: { id: subDivision.divisionHeadId },
                //   },
                // }),
                // ...(subDivision.divisionErId && {
                //   divisionEr: {
                //     connect: { id: subDivision.divisionErId },
                //   },
                // }),
                location: Array.isArray(subDivision.location)
                  ? subDivision.location
                  : [subDivision.location],
                // shiftTime: subDivision.shiftTime,
              },
              tx
            )
          );
        });
      } else {
        // No subdivisions provided — auto-create one using the division's own data
        creationPromises.push(
          divisionsRepository.createSubDivision(
            {
              division: { connect: { id: division.id } },
              lobName: company.companyName,
              lobCode: company.productCode ?? company.registrationNumber,
              location: [
                company.address ?? company.countryName,
              ].filter(Boolean),
              shiftTime: ["09:00 – 18:00"],
              divisionHead: {
                connect: { id: newUser.id },
              }
            },
            tx
          )
        );
      }

      // Execute all creation operations in parallel
      await Promise.all(creationPromises);

      // console.log(user);

      if (role) {
        await userRolesRepository.create(
          {
            userId: newUser.id,
            roleId: role.id,
          },
          tx
        );
      }

      await divisionsRepository.createUserDivisionScope(
        {
          user: {
            connect: { id: newUser.id },
          },
          division: {
            connect: { id: division.id },
          },
          scopeLevel: Role.DIVISION_HEAD,
        },
        tx
      );

      return division;
    });

    // Best-effort: let Client Service Head / Team know a new division exists.
    // The auto-created default sub-division mirrors the division itself.
    await this.clientServiceNotifier.notifyDivisionCreated(
      createdDivision,
      subDivisions?.length
        ? subDivisions.map((s) => ({ lobName: s.lobName, lobCode: s.lobCode }))
        : [
            {
              lobName: company.companyName,
              lobCode: company.productCode ?? company.registrationNumber,
            },
          ],
    );

    return createdDivision;
  }

  public async getDivisions(req: Request) {
    const divisionsRepository = new DivisionsRepository();

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize as string) || 10));
    const skip = (page - 1) * pageSize;

    const search = (req.query.search as string)?.trim() || undefined;
    const status = req.query.status as string;
    const subDivisionsFilter = req.query.subDivisions as string;

    const isActive =
      status === "active" ? true : status === "inactive" ? false : undefined;
    const hasSubDivisions =
      subDivisionsFilter === "with" ? true : subDivisionsFilter === "none" ? false : undefined;

    return divisionsRepository.listDivisions({ skip, take: pageSize, search, isActive, hasSubDivisions });
  }

  public async getDivisionById(id: string) {
    const divisionsRepository = new DivisionsRepository();
    const division = await divisionsRepository.getDivisionById(id);

    if (!division) return null;

    const divisionAny = division as any;
    const feeConfiguration =
      divisionAny.feeStructure?.length > 0
        ? FeeItemDto.fromStoredFormat(divisionAny.feeStructure[0])
        : [];

    // feeStructure (raw nested JSON) is kept for the edit form
    // feeConfiguration (flat array) is added for the view/read
    return { ...division, feeConfiguration };
  }

  public async getAllDivisionOnlyNameAndId() {
    const divisionsRepository = new DivisionsRepository();
    const divisions = await divisionsRepository.getAllDivisionOnlyNameAndId();

    return divisions;
  }

  public async getUsersByRole(role: string) {
    const divisionsRepository = new DivisionsRepository();
    const users = await divisionsRepository.getUsersByRole(role);

    return users;
  }

  public async updateSubDivisionEmployeeIdRange(
    id: string,
    employeeNoStart: number,
    employeeNoEnd: number
  ) {
    const divisionsRepository = new DivisionsRepository();

    const subDivision = await divisionsRepository.getSubDivisionById(id);
    if (!subDivision) {
      throw new ErrorHandler(`Subdivision with id ${id} not found`, 404);
    }

    // Check for range overlap across ALL subdivisions globally (not just same division)
    const allSubDivisionsWithRange = await divisionsRepository.listAllSubDivisionsWithRange(id);

    allSubDivisionsWithRange.find((s) => {
      // Two ranges overlap if: newStart <= otherEnd AND otherStart <= newEnd
      return employeeNoStart <= s.employeeNoEnd! && s.employeeNoStart! <= employeeNoEnd;
    });

    // if (overlapping) {
    //   throw new ErrorHandler(
    //     `Range ${employeeNoStart}–${employeeNoEnd} overlaps with subdivision "${overlapping.lobName}" (${overlapping.employeeNoStart}–${overlapping.employeeNoEnd})`,
    //     409
    //   );
    // }

    try {
      return await divisionsRepository.updateSubDivision(id, {
        employeeNoStart,
        employeeNoEnd,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const field = (error.meta?.target as string[])?.[0];
        const label = field === "employeeNoStart" ? "start" : field === "employeeNoEnd" ? "end" : "range";
        throw new ErrorHandler(
          `Employee number ${label} value already assigned to another subdivision`,
          409
        );
      }
      throw error;
    }
  }

  public async updateSubDivisionShiftTime(id: string, shiftTime: string[]) {
    const divisionsRepository = new DivisionsRepository();

    const subDivision = await divisionsRepository.getSubDivisionById(id);
    if (!subDivision) {
      throw new ErrorHandler(`Subdivision with id ${id} not found`, 404);
    }

    const beforeShiftTime = subDivision.shiftTime ?? [];
    const updated = await divisionsRepository.updateSubDivision(id, { shiftTime });

    await logAudit({
      action: "UPDATE_SHIFT_TIME",
      entity: "SubDivision",
      entityId: id,
      before: {
        lobName: subDivision.lobName,
        lobCode: subDivision.lobCode,
        shiftTime: beforeShiftTime,
      },
      after: {
        lobName: subDivision.lobName,
        lobCode: subDivision.lobCode,
        shiftTime,
      },
    });

    return updated;
  }

  public async updateDivision(id: string, data: UpdateDivisionDto) {
    const divisionsRepository = new DivisionsRepository();
    const userRepository = new UserRepository();

    let oldDivisionEmail: string | null = null;

    // OPTIMIZATION 1: Lightweight existence check - only fetch ID and feeStructure IDs
    const existingDivision = await divisionsRepository.getDivisionByIdMinimal(
      id
    );
    if (!existingDivision) {
      throw new ErrorHandler(`Division with id ${id} not found`, 404);
    }

    // NEW: Validate unique fields if they're being updated
    if (data.company) {
      const uniqueChecks: {
        email?: string;
        phone?: string;
        productCode?: string;
        registrationNumber?: string;
      } = {};

      if (data.company.email) uniqueChecks.email = data.company.email;
      if (data.company.phone) uniqueChecks.phone = data.company.phone;
      if (data.company.productCode)
        uniqueChecks.productCode = data.company.productCode;
      if (data.company.registrationNumber) {
        uniqueChecks.registrationNumber = data.company.registrationNumber;
      }

      // Batch check all unique fields at once
      if (Object.keys(uniqueChecks).length > 0) {
        const conflicts =
          await divisionsRepository.checkUniqueFieldsForOtherDivisions(
            uniqueChecks,
            id
          );

        if (conflicts.emailExists) {
          throw new ErrorHandler(
            "Email already exists in another division",
            400
          );
        }
        if (conflicts.phoneExists) {
          throw new ErrorHandler(
            "Phone number already exists in another division",
            400
          );
        }
        if (conflicts.productCodeExists) {
          throw new ErrorHandler(
            "Product code already exists in another division",
            400
          );
        }
        if (conflicts.registrationNumberExists) {
          throw new ErrorHandler(
            "Registration number already exists in another division",
            400
          );
        }

        // Get the current division email (to find the corresponding user)
      }

      oldDivisionEmail = await divisionsRepository.getDivisionEmailById(id);

      if (data.company?.email && data.company?.email !== oldDivisionEmail) {
        // Check if the new email already exists in User table
        const existingUser = await userRepository.findUserByEmail(
          data.company.email
        );
        if (existingUser) {
          throw new ErrorHandler("Email already exists in the User table", 400);
        }

        // Get the current division email (to find the corresponding user)
      }
    }

    // NEW: Validate subdivision lobCodes for duplicates
    if (data.subDivisions?.length) {
      // Collect all lobCodes being created/updated
      const lobCodesToCheck: string[] = [];
      const existingSubDivisionIds: string[] = [];

      for (const sub of data.subDivisions) {
        if (sub.lobCode) {
          lobCodesToCheck.push(sub.lobCode);
        }
        if (sub.id) {
          existingSubDivisionIds.push(sub.id);
        }
      }

      // Check for duplicate lobCodes within the input data itself
      const lobCodeSet = new Set<string>();
      const duplicatesInInput: string[] = [];

      for (const code of lobCodesToCheck) {
        if (lobCodeSet.has(code)) {
          duplicatesInInput.push(code);
        }
        lobCodeSet.add(code);
      }

      if (duplicatesInInput.length > 0) {
        throw new ErrorHandler(
          `Duplicate LOB codes found in request: ${duplicatesInInput.join(
            ", "
          )}`,
          400
        );
      }

      // Check against existing lobCodes in other subdivisions
      if (lobCodesToCheck.length > 0) {
        const existingLobCodes =
          await divisionsRepository.checkMultipleLobCodes(
            lobCodesToCheck,
            existingSubDivisionIds // Exclude current subdivisions being updated
          );

        if (existingLobCodes.length > 0) {
          throw new ErrorHandler(
            `LOB code(s) already exist: ${existingLobCodes.join(", ")}`,
            400
          );
        }
      }
    }

    // OPTIMIZATION 2: Batch collect all user IDs upfront
    const userIdsToValidate = new Set<string>();
    if (data.subDivisions?.length) {
      data.subDivisions.forEach((sub) => {
        if (sub.divisionHeadId) userIdsToValidate.add(sub.divisionHeadId);
        if (sub.divisionErId) userIdsToValidate.add(sub.divisionErId);
        if (sub.hrbpId) userIdsToValidate.add(sub.hrbpId);
        if (sub.hrbpHeadId) userIdsToValidate.add(sub.hrbpHeadId);
      });
    }

    // OPTIMIZATION 3: Single batch validation query
    if (userIdsToValidate.size > 0) {
      const existingUsers = await userRepository.findByIds(
        Array.from(userIdsToValidate)
      );
      const existingUserIds = new Set(existingUsers.map((u) => u.id));

      // Validate all at once
      for (const sub of data.subDivisions ?? []) {
        if (sub.divisionHeadId && !existingUserIds.has(sub.divisionHeadId)) {
          throw new ErrorHandler(
            `Division Head with ID ${sub.divisionHeadId} does not exist`,
            400
          );
        }
        if (sub.divisionErId && !existingUserIds.has(sub.divisionErId)) {
          throw new ErrorHandler(
            `Division ER with ID ${sub.divisionErId} does not exist`,
            400
          );
        }
        if (sub.hrbpId && !existingUserIds.has(sub.hrbpId)) {
          throw new ErrorHandler(
            `HRBP with ID ${sub.hrbpId} does not exist`,
            400
          );
        }
        if (sub.hrbpHeadId && !existingUserIds.has(sub.hrbpHeadId)) {
          throw new ErrorHandler(
            `HRBP Head with ID ${sub.hrbpHeadId} does not exist`,
            400
          );
        }
      }
    }

    // Prepare division update data
    const divisionUpdateData: any = {};
    if (data.company) {
      if (data.company.companyName) {
        divisionUpdateData.companyName = data.company.companyName;
      }
      if (data.company.productCode) {
        divisionUpdateData.productCode = data.company.productCode;
      }
      if (data.company.registrationNumber) {
        divisionUpdateData.registrationNumber = data.company.registrationNumber;
      }
      if (data.company.address) {
        divisionUpdateData.address = data.company.address;
      }
      if (data.company.phone) {
        divisionUpdateData.phone = data.company.phone;
      }
      if (data.company.ownerName) {
        divisionUpdateData.ownerName = data.company.ownerName;
      }
      // NOTE: email is intentionally excluded here — it must be applied after
      // User.email is updated inside the transaction (FK ordering requirement).
      if (data.company.countryName) {
        divisionUpdateData.countryName = data.company.countryName;
      }
      if (data.company.isActive !== undefined) {
        divisionUpdateData.isActive = data.company.isActive;
      }
      if (data.company.signedDate) {
        divisionUpdateData.signedDate = new Date(data.company.signedDate);
      }
      if (data.company.agreementValidityPeriod) {
        divisionUpdateData.agreementValidityPeriod = data.company.agreementValidityPeriod;
      }
    }

    const newSubDivisions: { lobName: string; lobCode: string }[] = [];

    const updatedDivisionResult = await this.executeInTransaction(async (tx) => {
      // OPTIMIZATION 4: Batch all updates into fewer queries
      const updates: Promise<any>[] = [];

      // Update division if needed
      if (Object.keys(divisionUpdateData).length > 0) {
        updates.push(
          divisionsRepository.updateDivision(id, divisionUpdateData, tx)
        );
      }

      // OPTIMIZATION 5: Batch subdivision operations
      if (data.subDivisions?.length) {
        const subDivisionUpdates: Promise<any>[] = [];
        const subDivisionCreates: Prisma.SubDivisionsCreateInput[] = [];

        for (const subDivision of data.subDivisions) {
          if (subDivision.id) {
            // Batch update operations
            const updateData: any = {};
            if (subDivision.lobName) updateData.lobName = subDivision.lobName;
            if (subDivision.lobCode) updateData.lobCode = subDivision.lobCode;
            if (subDivision.location?.length)
              updateData.location = subDivision.location;
            if (subDivision.shiftTime !== undefined) {
              updateData.shiftTime = Array.isArray(subDivision.shiftTime)
                ? subDivision.shiftTime
                : subDivision.shiftTime
                  ? [subDivision.shiftTime]
                  : [];
            }
            if (subDivision.hrbpHeadId)
              updateData.hrbpHeadId = subDivision.hrbpHeadId;
            if (subDivision.hrbpId) updateData.hrbpId = subDivision.hrbpId;
            if (subDivision.divisionHeadId) {
              updateData.divisionHeadId = subDivision.divisionHeadId;
            }
            if (subDivision.divisionErId) {
              updateData.divisionErId = subDivision.divisionErId;
            }
            if (subDivision.isActive !== undefined) {
              updateData.isActive = subDivision.isActive;
            }

            if (Object.keys(updateData).length > 0) {
              subDivisionUpdates.push(
                divisionsRepository.updateSubDivision(
                  subDivision.id,
                  updateData,
                  tx
                )
              );
            }
          } else {
            // NEW: Validate required fields for creation (shiftTime removed from form)
            if (
              !subDivision.lobName ||
              !subDivision.lobCode ||
              !subDivision.location?.length
            ) {
              throw new ErrorHandler(
                "lobName, lobCode, and at least one location are required for new subdivisions",
                400
              );
            }

            const shiftTimeArr =
              subDivision.shiftTime !== undefined
                ? Array.isArray(subDivision.shiftTime)
                  ? subDivision.shiftTime
                  : subDivision.shiftTime
                    ? [subDivision.shiftTime]
                    : []
                : [];

            newSubDivisions.push({
              lobName: subDivision.lobName,
              lobCode: subDivision.lobCode,
            });

            // Collect creates for batch operation
            subDivisionCreates.push({
              lobName: subDivision.lobName,
              lobCode: subDivision.lobCode,
              location: subDivision.location,
              shiftTime: shiftTimeArr,
              // ...(subDivision.hrbpHeadId && {
              //   hrbpHead: { connect: { id: subDivision.hrbpHeadId } },
              // }),
              // ...(subDivision.hrbpId && {
              //   hrbp: { connect: { id: subDivision.hrbpId } },
              // }),
              // ...(subDivision.divisionHeadId && {
              //   divisionHead: {
              //     connect: { id: subDivision.divisionHeadId },
              //   },
              // }),
              // ...(subDivision.divisionErId && {
              //   divisionEr: { connect: { id: subDivision.divisionErId } },
              // }),
              division: { connect: { id } },
            });
          }
        }

        // Execute all updates in parallel
        if (subDivisionUpdates.length > 0) {
          updates.push(Promise.all(subDivisionUpdates));
        }

        // Batch create subdivisions if possible (or execute in parallel)
        if (subDivisionCreates.length > 0) {
          updates.push(
            Promise.all(
              subDivisionCreates.map((createData) =>
                divisionsRepository.createSubDivision(createData, tx)
              )
            )
          );
        }
      }

      // Handle fee configuration update — replace JSON columns with rebuilt structure
      if (data.feeConfiguration && data.feeConfiguration.length > 0) {
        const { fixedFees, localEmployeeFees, expatEmployeeFees } =
          FeeItemDto.buildFeeJsonStructure(data.feeConfiguration as FeeItemDto[]);
        updates.push(
          getPrismaClient(tx).divisionsFeeStructure
            .deleteMany({ where: { divisionId: id } })
            .then(() =>
              getPrismaClient(tx).divisionsFeeStructure.create({
                data: {
                  divisionId: id,
                  fixedFees,
                  localEmployeeFees,
                  expatEmployeeFees,
                },
              })
            )
        );
      }

      // Execute all non-email updates in parallel first
      await Promise.all(updates);

      // Email update: must be sequential — User.email first, then Divisions.email.
      // Divisions.email is a FK referencing User.email, so updating Divisions first
      // would throw a FK constraint violation (P2003).
      if (data.company?.email && oldDivisionEmail && data.company.email !== oldDivisionEmail) {
        const userWithOldEmail = await userRepository.findByEmail(
          oldDivisionEmail,
          tx
        );
        if (userWithOldEmail) {
          await userRepository.updateUserEmail(
            userWithOldEmail.id,
            data.company.email,
            tx
          );
        }
        await divisionsRepository.updateDivision(id, { owner: { connect: { email: data.company.email } } }, tx);
      }

      // OPTIMIZATION 8: Single final fetch with all needed relations
      const updatedDivision = await divisionsRepository.getDivisionById(id, tx);
      return updatedDivision;
    });

    if (newSubDivisions.length > 0 && updatedDivisionResult) {
      await this.clientServiceNotifier.notifySubDivisionsCreated(
        updatedDivisionResult,
        newSubDivisions,
      );
    }

    return updatedDivisionResult;
  }

  /**
   * Adds one sub-division to an existing division. Deliberately narrower than
   * updateDivision: it touches nothing but the new sub-division.
   */
  public async addSubDivision(
    divisionId: string,
    data: { lobName: string; lobCode: string; location: string[] },
  ) {
    const divisionsRepository = new DivisionsRepository();

    const division = await divisionsRepository.getDivisionById(divisionId);
    if (!division) {
      throw new ErrorHandler("Division not found", 404);
    }
    if (!division.isActive) {
      throw new ErrorHandler(
        "Cannot add a sub-division to an inactive division",
        400,
      );
    }

    const existing = await divisionsRepository.lobCodesExist([data.lobCode]);
    if (existing.length > 0) {
      throw new ErrorHandler("LOB code is already registered", 400);
    }

    const subDivision = await divisionsRepository.createSubDivision({
      division: { connect: { id: divisionId } },
      lobName: data.lobName,
      lobCode: data.lobCode,
      location: data.location,
      shiftTime: [],
    });

    await logAudit({
      action: "CREATE_SUB_DIVISION",
      entity: "SubDivision",
      entityId: subDivision.id,
      before: null,
      after: {
        divisionCode: division.productCode,
        lobName: subDivision.lobName,
        lobCode: subDivision.lobCode,
        location: subDivision.location,
      },
    });

    await this.clientServiceNotifier.notifySubDivisionsCreated(division, [
      { lobName: subDivision.lobName, lobCode: subDivision.lobCode },
    ]);

    return subDivision;
  }
}
