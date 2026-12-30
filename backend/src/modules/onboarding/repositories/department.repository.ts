import {
  Prisma,
  Department,
  Designation,
  Level,
} from "../../../../prisma/generated/prisma/client";
import { prisma } from "../../../lib/prisma";

// Type WITH relations
export type DepartmentWithDesignations = Prisma.DepartmentGetPayload<{
  include: { designations: true };
}>;

const EXCLUDED_DEPARTMENT_NAMES = ["not available", "n/a"];

export class DepartmentRepository {
  // -------------------- Department --------------------

  async createDepartment(data: { name: string }): Promise<Department> {
    return prisma.department.create({ data });
  }

  async getAllDepartments(): Promise<DepartmentWithDesignations[]> {
    const departments = await prisma.department.findMany({
      include: { designations: true },
      orderBy: { createdAt: "desc" },
    });

    return departments.filter(
      (dept) => !EXCLUDED_DEPARTMENT_NAMES.includes(dept.name.trim().toLowerCase())
    );
  }

  async getDepartmentById(id: string): Promise<DepartmentWithDesignations | null> {
    return prisma.department.findUnique({
      where: { id },
      include: { designations: true },
    });
  }

  async updateDepartment(id: string, data: { name: string }): Promise<Department> {
    return prisma.department.update({
      where: { id },
      data,
    });
  }

  async deleteDepartment(id: string): Promise<Department> {
    return prisma.department.delete({ where: { id } });
  }

  // -------------------- Designation --------------------

  async createDesignation(data: {
    title: string;
    level: Level;
    departmentId: string;
  }): Promise<Designation> {
    return prisma.designation.create({ data });
  }

  async getDesignationsByDepartment(departmentId: string): Promise<Designation[]> {
    return prisma.designation.findMany({
      where: { departmentId },
      orderBy: { createdAt: "desc" },
    });
  }

  async getDesignationById(id: string): Promise<Designation | null> {
    return prisma.designation.findUnique({
      where: { id },
      include: { department: true },
    });
  }

  async updateDesignation(
    id: string,
    data: Partial<{ title: string; level: Level; departmentId: string }>
  ): Promise<Designation> {
    return prisma.designation.update({
      where: { id },
      data,
    });
  }

  async getDesignationUsageCounts(id: string) {
    const designation = await prisma.designation.findUnique({
      where: { id },
      select: {
        _count: {
          select: {
            candidates: true,
            employees: true,
            centralEmployee: true,
            performanceReviews: true,
            employeeConfirmations: true,
            adhocReviews: true,
          },
        },
      },
    });

    return designation?._count ?? null;
  }

  async deleteDesignation(id: string): Promise<Designation> {
    return prisma.designation.delete({ where: { id } });
  }

  async getDesignationsByLevel(
    departmentId: string,
    level: Level
  ): Promise<Designation[]> {
    return prisma.designation.findMany({
      where: { departmentId, level },
      orderBy: { title: "asc" },
    });
  }
}
