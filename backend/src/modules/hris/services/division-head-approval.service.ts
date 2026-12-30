import { DivisionHeadApprovalRepository } from "../repository/division-head-approval.repository";

export class DivisionHeadApprovalService {
  private repo = new DivisionHeadApprovalRepository();

  async getPendingReviews(opts?: {
    page?: number;
    limit?: number;
    search?: string;
    rating?: number;
    reviewPeriod?: string;
    userId?: string;
    role?: string;
    /** Only these requests (the records behind a dashboard stat card). */
    ids?: string[];
  }) {
    if (
      opts &&
      (opts.page != null || opts.limit != null || opts.search || opts.rating != null || opts.reviewPeriod || opts.userId || opts.role)
    ) {
      return this.repo.findPendingReviewsPaginated({
        ids: opts.ids,
        page: opts.page ?? 1,
        limit: opts.limit ?? 10,
        search: opts.search,
        rating: opts.rating,
        reviewPeriod: opts.reviewPeriod,
        userId: opts.userId,
        role: opts.role,
      });
    }
    const data = await this.repo.findPendingReviews(opts?.userId, opts?.role);
    return { data, pagination: null };
  }

  async getPendingPIPs(opts?: {
    page?: number;
    limit?: number;
    search?: string;
    userId?: string;
    role?: string;
    /** Only these requests (the records behind a dashboard stat card). */
    ids?: string[];
  }) {
    if (opts && (opts.page != null || opts.limit != null || opts.search || opts.userId || opts.role)) {
      return this.repo.findPendingPIPsPaginated({
        ids: opts.ids,
        page: opts.page ?? 1,
        limit: opts.limit ?? 10,
        search: opts.search,
        userId: opts.userId,
        role: opts.role,
      });
    }
    const data = await this.repo.findPendingPIPs(opts?.userId, opts?.role);
    return { data, pagination: null };
  }

  async getPendingConfirmations(opts?: {
    page?: number;
    limit?: number;
    search?: string;
    userId?: string;
    role?: string;
    /** Only these requests (the records behind a dashboard stat card). */
    ids?: string[];
  }) {
    if (opts && (opts.page != null || opts.limit != null || opts.search || opts.userId || opts.role)) {
      return this.repo.findPendingConfirmationsPaginated({
        ids: opts.ids,
        page: opts.page ?? 1,
        limit: opts.limit ?? 10,
        search: opts.search,
        userId: opts.userId,
        role: opts.role,
      });
    }
    const data = await this.repo.findPendingConfirmations(opts?.userId, opts?.role);
    return { data, pagination: null };
  }

  /** Sidebar stats: lightweight count-only query */
  async getSidebarStats(userId?: string, role?: string) {
    return this.repo.getSidebarStatsCounts(userId, role);
  }

  async getDashboard(userId?: string, role?: string) {
    const [reviewsResult, pipsResult, confirmationsResult] = await Promise.all([
      this.getPendingReviews({ userId, role }),
      this.getPendingPIPs({ userId, role }),
      this.getPendingConfirmations({ userId, role }),
    ]);

    const reviews = (reviewsResult as any)?.data ?? [];
    const pips = (pipsResult as any)?.data ?? [];
    const confirmations = (confirmationsResult as any)?.data ?? [];

    return {
      reviews,
      pips,
      confirmations,
      counts: {
        reviewCount: reviews.length,
        pipCount: pips.length,
        confirmationCount: confirmations.length,
      },
    };
  }
}