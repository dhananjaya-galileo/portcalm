import {
  Prisma,
  Department,
  Designation,
  Level,
} from "../../../../prisma/generated/prisma/client";
import { DepartmentRepository } from "../repositories/department.repository";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

// Department type WITH relations
type DepartmentWithDesignations = Prisma.DepartmentGetPayload<{
  include: { designations: true };
}>;

export class DepartmentService {
  private departmentRepository: DepartmentRepository;

  constructor() {
    this.departmentRepository = new DepartmentRepository();
  }

  // -------------------- Department Services --------------------

  async createDepartment(name: string): Promise<Department> {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new ErrorHandler("Department name cannot be empty", 400);
    }

    const existingDepartments =
      await this.departmentRepository.getAllDepartments();

    const isDuplicate = existingDepartments.some(
      (dept) => dept.name.toLowerCase() === trimmedName.toLowerCase()
    );

    if (isDuplicate) {
      throw new ErrorHandler(`Department "${trimmedName}" already exists`, 409);
    }

    return this.departmentRepository.createDepartment({ name: trimmedName });
  }

  async getAllDepartments(): Promise<DepartmentWithDesignations[]> {
    return this.departmentRepository.getAllDepartments();
  }

  async getDepartmentById(id: string): Promise<DepartmentWithDesignations> {
    const department = await this.departmentRepository.getDepartmentById(id);

    if (!department) {
      throw new ErrorHandler(`Department with ID "${id}" not found`, 404);
    }

    return department;
  }

  async updateDepartment(id: string, name: string): Promise<Department> {
    await this.getDepartmentById(id);

    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new ErrorHandler("Department name cannot be empty", 400);
    }

    const existingDepartments =
      await this.departmentRepository.getAllDepartments();

    const isDuplicate = existingDepartments.some(
      (dept) =>
        dept.id !== id &&
        dept.name.toLowerCase() === trimmedName.toLowerCase()
    );

    if (isDuplicate) {
      throw new ErrorHandler(`Department "${trimmedName}" already exists`, 409);
    }

    return this.departmentRepository.updateDepartment(id, {
      name: trimmedName,
    });
  }

  async deleteDepartment(id: string): Promise<Department> {
    const department = await this.getDepartmentById(id);

    if (department.designations.length > 0) {
      throw new ErrorHandler(
        `Cannot delete department "${department.name}" because it has ${department.designations.length} designation(s)`
      , 400);
    }

    return this.departmentRepository.deleteDepartment(id);
  }

  // -------------------- Designation Services --------------------

  async createDesignation(data: {
    title: string;
    level: Level;
    departmentId: string;
  }): Promise<Designation> {
    const trimmedTitle = data.title.trim();
    if (!trimmedTitle) {
      throw new ErrorHandler("Designation title cannot be empty", 400);
    }

    await this.getDepartmentById(data.departmentId);

    const existingDesignations =
      await this.departmentRepository.getDesignationsByDepartment(
        data.departmentId
      );

    const isDuplicate = existingDesignations.some(
      (designation) =>
        designation.title.toLowerCase() === trimmedTitle.toLowerCase() &&
        designation.level === data.level
    );

    if (isDuplicate) {
      throw new ErrorHandler(
        `Designation "${trimmedTitle}" (${data.level}) already exists in this department`
      , 409);
    }

    return this.departmentRepository.createDesignation({
      ...data,
      title: trimmedTitle,
    });
  }

  async getDesignationsByDepartment(
    departmentId: string
  ): Promise<Designation[]> {
    await this.getDepartmentById(departmentId);

    return this.departmentRepository.getDesignationsByDepartment(departmentId);
  }

  async getDesignationById(id: string): Promise<Designation> {
    const designation = await this.departmentRepository.getDesignationById(id);

    if (!designation) {
      throw new ErrorHandler(`Designation with ID "${id}" not found`, 404);
    }

    return designation;
  }

  async updateDesignation(
    id: string,
    data: Partial<{ title: string; level: Level; departmentId: string }>
  ): Promise<Designation> {
    const existingDesignation = await this.getDesignationById(id);

    if (data.departmentId && data.departmentId !== existingDesignation.departmentId) {
      await this.getDepartmentById(data.departmentId);
    }

    if (data.title !== undefined) {
      const trimmedTitle = data.title.trim();
      if (!trimmedTitle) {
        throw new ErrorHandler("Designation title cannot be empty", 400);
      }
      data.title = trimmedTitle;
    }

    const targetDepartmentId =
      data.departmentId || existingDesignation.departmentId;
    const targetLevel = data.level || existingDesignation.level;
    const targetTitle = data.title || existingDesignation.title;

    const existingDesignations =
      await this.departmentRepository.getDesignationsByDepartment(
        targetDepartmentId
      );

    const isDuplicate = existingDesignations.some(
      (designation) =>
        designation.id !== id &&
        designation.title.toLowerCase() === targetTitle.toLowerCase() &&
        designation.level === targetLevel
    );

    if (isDuplicate) {
      throw new ErrorHandler(
        `Designation "${targetTitle}" (${targetLevel}) already exists in this department`
      , 409);
    }

    return this.departmentRepository.updateDesignation(id, data);
  }

  async deleteDesignation(id: string): Promise<Designation> {
    const designation = await this.getDesignationById(id);

    const usage = await this.departmentRepository.getDesignationUsageCounts(id);
    if (usage) {
      const employeeCount = Math.max(usage.employees, usage.centralEmployee);
      const reviewCount =
        usage.performanceReviews + usage.employeeConfirmations + usage.adhocReviews;

      const linked = [
        usage.candidates > 0 && `${usage.candidates} candidate(s)`,
        employeeCount > 0 && `${employeeCount} employee(s)`,
        reviewCount > 0 && `${reviewCount} review record(s)`,
      ].filter(Boolean);

      if (linked.length > 0) {
        throw new ErrorHandler(
          `Cannot delete designation "${designation.title}" because it is assigned to ${linked.join(", ")}. Reassign them to another designation first.`,
          409
        );
      }
    }

    return this.departmentRepository.deleteDesignation(id);
  }

  // -------------------- Filtered Queries --------------------

  async getDesignationsByLevel(
    departmentId: string,
    level: Level
  ): Promise<Designation[]> {
    await this.getDepartmentById(departmentId);

    return this.departmentRepository.getDesignationsByLevel(departmentId, level);
  }

  // -------------------- Utility --------------------

  async getDepartmentWithDesignationCount(id: string): Promise<{
    department: DepartmentWithDesignations;
    designationCount: number;
  }> {
    const department = await this.getDepartmentById(id);

    return {
      department,
      designationCount: department.designations.length,
    };
  }

  async getAllDepartmentsWithCounts(): Promise<
    Array<{ department: DepartmentWithDesignations; designationCount: number }>
  > {
    const departments = await this.getAllDepartments();

    return departments.map((department) => ({
      department,
      designationCount: department.designations.length,
    }));
  }
}
