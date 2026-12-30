import { PerformanceRepository } from "../repository/performance.repository";
import { SupervisorRepository } from "../repository/supervisorRepository";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

export class SupervisorService {
  private supervisorRepo: SupervisorRepository;
  private performanceRepo: PerformanceRepository;

  constructor() {
    this.supervisorRepo = new SupervisorRepository();
    this.performanceRepo = new PerformanceRepository();
  }

  /**
   * Get My Subordinate by ID
   */
  async getSubordinateById(supervisorId: string, employeeId: string) {
    return this.supervisorRepo.findSubordinateById(supervisorId, employeeId);
  }

  /**
   * Get My Subordinates (all, no pagination)
   */
  async getMySubordinates(supervisorId: string) {
    const subordinates =
      await this.supervisorRepo.getSubordinatesBySupervisor(supervisorId);

    return subordinates
      .map((item) => item.subordinate)
      .filter((sub) => sub != null);
  }

  /**
   * Get My Subordinates with search and pagination
   */
  async getMySubordinatesPaginated(
    supervisorId: string,
    params: { search?: string; page?: number; limit?: number }
  ) {
    return this.supervisorRepo.getSubordinatesBySupervisorPaginated(
      supervisorId,
      params
    );
  }

  async getMyReviews(user: any) {
    const employee = await this.supervisorRepo.findEmployeeByUser(user);

    if (!employee) {
      throw new ErrorHandler("Employee not found for this user", 404);
    }

    return this.supervisorRepo.findReviewsBySupervisor(employee.id);
  }

  async getMyPIPs(user: any) {
    const employee = await this.supervisorRepo.findEmployeeByUser(user);
    if (!employee) return [];
    return this.supervisorRepo.findPIPsBySupervisor(employee.id);
  }

  async getMyConfirmations(user: any) {
    const employee = await this.supervisorRepo.findEmployeeByUser(user);
    const ids = [user.id];
    if (employee) ids.push(employee.id);
    return this.supervisorRepo.findConfirmationsBySupervisor(ids);
  }

  async getDashboard(user: any) {
    const employee = await this.supervisorRepo.findEmployeeByUser(user);
    const subordinates = await this.getMySubordinates(user.id);

    if (!employee) {
      return {
        reviews: [],
        pips: [],
        confirmations: [],
        subordinates: [],
        counts: {
          subordinateCount: Array.isArray(subordinates)
            ? subordinates.length
            : 0,
          reviewCount: 0,
          pipCount: 0,
          confirmationCount: 0,
        },
      };
    }

    const [reviews, pips, confirmations, recentActivity] = await Promise.all([
      this.getMyReviews(user),
      this.getMyPIPs(user),
      this.getMyConfirmations(user),
      this.supervisorRepo.getRecentActivity([user.id, employee.id], 10),
    ]);
 
    return {
      reviews,
      pips,
      confirmations,
      subordinates,
      recentActivity,
      counts: {
        subordinateCount: Array.isArray(subordinates) ? subordinates.length : 0,
        reviewCount: Array.isArray(reviews) ? reviews.length : 0,
        pipCount: Array.isArray(pips) ? pips.length : 0,
        confirmationCount: Array.isArray(confirmations)
          ? confirmations.length
          : 0,
      },
    };
  }
}