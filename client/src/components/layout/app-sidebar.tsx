"use client";

import Link from "next/link";
import { useAuthStore } from "@/store/auth/auth.store";
import { getSidebarItemsForUser } from "@/config/sidebar-config";
import { getMySubordinates } from "@/api/hris";
import { Role } from "@/constants/roles";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { useState, useEffect } from "react";
import { getDivisionSidebarStats } from "@/api/division-er";
import { getHrisSidebarStats } from "@/api/hris";
import { getCeoSidebarStats } from "@/api/ceo";
import { getVisaHeadSidebarStats } from "@/api/visa-head";
import { getSeniorManagerSidebarStats } from "@/api/executives";
import { getFinanceSidebarStats } from "@/api/finance";
import { getEmployeePerformanceSidebarStats } from "@/api/hris";
import { getPayrollSidebarStats } from "@/api/payroll";
import { socketService } from "@/lib/socket";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";


export function AppSidebar() {
  const auth = useAuthStore((s) => s.auth);
  const pathname = usePathname();
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({});
  const [hasSubordinates, setHasSubordinates] = useState<boolean | null>(null);
  const [badges, setBadges] = useState<Record<string, number>>({});

  useEffect(() => {
    if (auth?.user?.role === Role.EMPLOYEE) {
      getMySubordinates()
        .then((res: any) => {
          const data = res?.success ? res?.data : res;
          const list = Array.isArray(data) ? data : [];
          setHasSubordinates(list.length > 0);
        })
        .catch(() => setHasSubordinates(false));
    } else {
      setHasSubordinates(null);
    }
  }, [auth?.user?.role]);

  useEffect(() => {
    // Initialize open menus based on current path
    const initialOpenState: Record<string, boolean> = {};
    if (auth?.user?.role) {
      const sidebarItems = getSidebarItemsForUser(
        auth.user.role,
        auth.permissions || {}
      );

      sidebarItems.forEach((item, index) => {
        if (item.items) {
          // Check if any sub-item matches current path
          const hasActiveChild = item.items.some((subItem: any) =>
            isExactPathActive(pathname, subItem.href)
          );
          initialOpenState[index] = hasActiveChild;
        }
      });
    }
    setOpenMenus(initialOpenState);
  }, [auth, pathname]);

  // Fetch badges from backend
  useEffect(() => {
    if (!auth?.user) return;
    const role = auth.user.role;
    if (role === Role.DIVISION_ER || role === Role.DIVISION_HEAD) {
      getDivisionSidebarStats()
        .then((res: any) => {
          if (res?.success && res.data) {
            setBadges((prev) => ({
              ...prev,
              pendingOffers: res.data.pendingOffers || 0,
              leArrival: res.data.leArrival || 0,
              pendingResignationEr: res.data.pendingResignationEr || 0,
              pendingResignationHead: res.data.pendingResignationHead || 0,
              rvPending: res.data.rvPending || 0,
              pendingDiscontinuations: res.data.pendingDiscontinuations || 0,
              pendingBehavioralIssues: res.data.pendingBehavioralIssues || 0,
              pendingUnauthorizedAbsence: res.data.pendingUnauthorizedAbsence || 0,
            }));
          }
        })
        .catch(() => {
          // ignore
        });
    }

    if (
      role === Role.HR_MANAGER ||
      role === Role.HR_OPS ||
      role === Role.DIVISION_HEAD ||
      role === Role.HRBP ||
      role === Role.HRBP_HEAD ||
      role === Role.ONBOARDING_REVIEWER
    ) {
      getHrisSidebarStats()
        .then((res: any) => {
          if (res?.success && res.data) {
            setBadges((prev) => ({
              ...prev,
              pendingReviews: res.data.pendingReviews ?? 0,
              pendingPips: res.data.pendingPips ?? 0,
              pendingConfirmations: res.data.pendingConfirmations ?? 0,
              pendingOffers: res.data.pendingOffers ?? 0,
              pendingApplyChanges: res.data.pendingApplyChanges ?? 0,
              pendingAllowanceLetters: res.data.pendingAllowanceLetters ?? 0,
              offerAccepted: res.data.offerAccepted ?? 0,
              pendingDiscontinuations: res.data.pendingDiscontinuations ?? 0,
              pendingResignationEr: res.data.pendingResignationEr ?? 0,
              pendingResignationSupervisor: res.data.pendingResignationSupervisor ?? 0,
              pendingResignationHead: res.data.pendingResignationHead ?? 0,
              pendingLocalContractRenewals: res.data.pendingLocalContractRenewals ?? 0,
              pendingAdhocReviews: res.data.pendingAdhocReviews ?? 0,
              pendingBehavioralIssues: res.data.pendingBehavioralIssues ?? 0,
              pendingUnauthorizedAbsence: res.data.pendingUnauthorizedAbsence ?? 0,
            }));
          }
        })
        .catch(() => {
          // ignore
        });
    }

    if (role === Role.CEO) {
      getCeoSidebarStats()
        .then((res: any) => {
          if (res?.success && res.data) {
            setBadges((prev) => ({
              ...prev,
              pcecOpenBatches: res.data.pcecOpenBatches || 0,
            }));
          }
        })
        .catch(() => {
          // ignore
        });
    }

    if (role === Role.VISA_TEAM_HEAD || role === Role.VISA_TEAM) {
      getVisaHeadSidebarStats()
        .then((res: any) => {
          if (res?.success && res.data) {
            setBadges((prev) => ({
              ...prev,
              pcecOpenBatches: res.data.pcecOpenBatches || 0,
              dieOpenBatches: res.data.dieOpenBatches || 0,
              leOpenBatches: res.data.leOpenBatches || 0,
              hcuOpenBatches: res.data.hcuOpenBatches || 0,
              rvOpenBatches: res.data.rvOpenBatches || 0,
              rvRequestPendingHandover: res.data.rvRequestPendingHandover || 0,
              pendingPettyCash: res.data.pendingPettyCash || 0,
              passportPending: res.data.passportPending || 0,
            }));
          }
        })
        .catch(() => {
          // ignore
        });
    }

    if (
      role === Role.SENIOR_MANAGER_HR ||
      role === Role.GM ||
      role === Role.CEO ||
      role === Role.COO ||
      role === Role.GENERAL_HR_MANAGER
    ) {
      getSeniorManagerSidebarStats()
        .then((res: any) => {
          if (res?.success && res.data) {
            setBadges((prev) => ({
              ...prev,
              dieOpenBatches: res.data.dieOpenBatches || 0,
              invitationLetters: res.data.invitationLetters || 0,
              rvPending: res.data.rvPending || 0,
              pendingPettyCash: res.data.pendingPettyCash || 0,
              pendingGeneralContracts: res.data.pendingGeneralContracts || 0,
              pendingGmPerformance: res.data.pendingGmPerformance || 0,
              pendingGmAllowance: res.data.pendingGmAllowance || 0,
              pendingGmContractRenewal: res.data.pendingGmContractRenewal || 0,
              pendingGmServiceLetters: res.data.pendingGmServiceLetters || 0,
              pendingGmVisaCancellations: res.data.pendingGmVisaCancellations || 0,
              pendingOfficialLetters: res.data.pendingOfficialLetters || 0,
              pendingUnauthorizedAbsence: res.data.pendingUnauthorizedAbsence || 0,
            }));
          }
        })
        .catch(() => {
          // ignore
        });
    }

    if (role === Role.FINANCE_HEAD || role === Role.FINANCE_TEAM) {
      getFinanceSidebarStats()
        .then((res: any) => {
          if (res?.success && res.data) {
            setBadges((prev) => ({
              ...prev,
              pendingPettyCash: res.data.pendingPettyCash || 0,
            }));
          }
        })
        .catch(() => {
          // ignore
        });
    }

    if (role === Role.EMPLOYEE) {
      getEmployeePerformanceSidebarStats()
        .then((res: any) => {
          if (res?.success && res.data) {
            setBadges((prev) => ({
              ...prev,
              employeePerformancePending: res.data.totalPending || 0,
              pendingResignations: res.data.pendingResignations || 0,
              pendingUnauthorizedAbsence: res.data.pendingUnauthorizedAbsence || 0,
            }));
          }
        })
        .catch(() => {
          // ignore
        });
    }

    if (
      role === Role.PAYROLL_HEAD ||
      role === Role.PAYROLL_TEAM ||
      role === Role.PAYROLL_ADMINISTRATOR ||
      role === Role.PAYROLL_ANALYST ||
      role === Role.PAYROLL_COMPLIANCE_OFFICER
    ) {
      getPayrollSidebarStats()
        .then((res: any) => {
          if (res?.success && res.data) {
            setBadges((prev) => ({
              ...prev,
              pendingDiscontinuations: res.data.pendingDiscontinuations || 0,
            }));
          }
        })
        .catch(() => {
          // ignore
        });
    }
  }, [auth?.user?.role]);

  // ── Real-time sidebar badge updates via Socket.IO ─────────────────────────
  useEffect(() => {
    if (!auth?.user?.id || !auth?.user?.role) return;

    const userId = auth.user.id;
    const role = auth.user.role;

    // Join the sidebar room for this role so the server can push updates
    socketService.joinSidebar(userId, role);

    // Handler that merges incoming partial badge updates into state
    const handleStatsUpdate = (stats: Record<string, number>) => {
      setBadges((prev) => ({ ...prev, ...stats }));
    };

    socketService.on("sidebar-stats-update", handleStatsUpdate);

    return () => {
      socketService.off("sidebar-stats-update", handleStatsUpdate);
    };
  }, [auth?.user?.id, auth?.user?.role]);

  if (!auth || !auth.user) return null;

  let sidebarItems = getSidebarItemsForUser(
    auth.user.role,
    auth.permissions || {}
  );

  if (auth.user.role === Role.EMPLOYEE && hasSubordinates !== null) {
    sidebarItems = sidebarItems.filter((item) => {
      if ((item as any).showOnlyWhenHasSubordinates && !hasSubordinates) return false;
      if ((item as any).hideWhenHasSubordinates && hasSubordinates) return false;
      return true;
    });
  }

  const toggleMenu = (index: number) => {
    setOpenMenus((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  // Strict path matching for dashboard items
  const isExactPathActive = (
    currentPath: string,
    targetPath?: string
  ): boolean => {
    if (!targetPath) return false;

    // Normalize paths
    const normalizedCurrent = currentPath.endsWith("/")
      ? currentPath.slice(0, -1)
      : currentPath;
    const normalizedTarget = targetPath.endsWith("/")
      ? targetPath.slice(0, -1)
      : targetPath;

    // Exact match only
    return normalizedCurrent === normalizedTarget;
  };

  // For dashboard items - only match exact path
  const isDashboardActive = (itemHref: string): boolean => {
    return isExactPathActive(pathname, itemHref);
  };

  // For sub-items - check exact match
  const isSubItemActive = (subItemHref?: string): boolean => {
    return isExactPathActive(pathname, subItemHref);
  };

  return (
    <Sidebar className="border-r border-gray-200 bg-white">
      {/* Logo Section */}
      <div className="flex items-center justify-center h-20 px-4 border-b border-gray-100 bg-white">
        <Link href="/" className="flex items-center gap-3">
          <div className="relative w-20 h-18">
            <Image
              src="/brand.png"
              alt="Port City BPO Logo"
              fill
              className="object-contain"
              priority
            />
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-lg tracking-tight text-gray-900">
              PortCALM
            </span>
          </div>
        </Link>
      </div>

      <SidebarContent className="flex-1 px-3 py-2 bg-white">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {sidebarItems.map((item, index) => {
                // Filter sub-items by current user role (supports mixed-role groups)
                const visibleSubItems = item.items
                  ? item.items.filter((subItem: any) =>
                    !subItem.roles || subItem.roles.includes(auth.user!.role)
                  )
                  : [];

                // Skip groups that have no visible sub-items for this role
                if (item.items && visibleSubItems.length === 0) return null;

                // Check if this item should be active
                let isActive = false;

                if (item.items) {
                  // Parent with sub-menu: active if any child with href is active
                  isActive = visibleSubItems.some((subItem: any) =>
                    subItem.href && isExactPathActive(pathname, subItem.href)
                  );
                } else {
                  // Regular item: active only if exact match
                  isActive = isDashboardActive(item.href!);
                }

                const isOpen = openMenus[index] || false;

                // Sum badge counts from all visible sub-items
                const groupBadgeTotal = item.items
                  ? visibleSubItems.reduce((sum: number, sub: any) => {
                    return sum + (sub.badgeKey && badges[sub.badgeKey] > 0 ? badges[sub.badgeKey] : 0);
                  }, 0)
                  : 0;

                return (
                  <SidebarMenuItem
                    key={`${item.href ?? ""}-${item.title}-${index}`}
                  >
                    {item.items ? (
                      /* Parent item with sub-menu */
                      <div className="mb-1">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            {item.href ? (
                              <Link
                                href={item.href}
                                onClick={() => toggleMenu(index)}
                                className={`flex items-center justify-between w-full gap-3 px-3 py-1.5 rounded-lg transition-colors group ${isActive
                                  ? "bg-blue-50 text-blue-600"
                                  : "hover:bg-gray-50 text-gray-700 hover:text-gray-900"
                                  }`}
                              >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <div
                                    className={`flex items-center justify-center w-7 h-7 rounded-md transition-colors flex-shrink-0 ${isActive
                                      ? "bg-blue-100 text-blue-600"
                                      : "bg-gray-100 group-hover:bg-blue-50 group-hover:text-blue-600"
                                      }`}
                                  >
                                    <item.icon className="h-4 w-4" />
                                  </div>
                                  <span
                                    className={`font-medium truncate ${isActive ? "text-blue-600" : ""
                                      }`}
                                  >
                                    {item.title}
                                  </span>
                                  {!isOpen && groupBadgeTotal > 0 && (
                                    <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-100 px-1.5 text-[10px] font-medium text-red-600">
                                      {groupBadgeTotal}
                                    </span>
                                  )}
                                </div>
                                <ChevronDown
                                  className={`h-4 w-4 transition-transform flex-shrink-0 ${isOpen ? "rotate-180" : ""
                                    } ${isActive ? "text-blue-500" : "text-gray-400"}`}
                                />
                              </Link>
                            ) : (
                              <button
                                onClick={() => toggleMenu(index)}
                                className={`flex items-center justify-between w-full gap-3 px-3 py-1.5 rounded-lg transition-colors group ${isActive
                                  ? "bg-blue-50 text-blue-600"
                                  : "hover:bg-gray-50 text-gray-700 hover:text-gray-900"
                                  }`}
                              >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <div
                                    className={`flex items-center justify-center w-7 h-7 rounded-md transition-colors flex-shrink-0 ${isActive
                                      ? "bg-blue-100 text-blue-600"
                                      : "bg-gray-100 group-hover:bg-blue-50 group-hover:text-blue-600"
                                      }`}
                                  >
                                    <item.icon className="h-4 w-4" />
                                  </div>
                                  <span
                                    className={`font-medium truncate ${isActive ? "text-blue-600" : ""
                                      }`}
                                  >
                                    {item.title}
                                  </span>
                                  {!isOpen && groupBadgeTotal > 0 && (
                                    <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-100 px-1.5 text-[10px] font-medium text-red-600">
                                      {groupBadgeTotal}
                                    </span>
                                  )}
                                </div>
                                <ChevronDown
                                  className={`h-4 w-4 transition-transform flex-shrink-0 ${isOpen ? "rotate-180" : ""
                                    } ${isActive ? "text-blue-500" : "text-gray-400"}`}
                                />
                              </button>
                            )}
                          </TooltipTrigger>
                          <TooltipContent side="right" sideOffset={8}>
                            {item.title}
                          </TooltipContent>
                        </Tooltip>

                        {/* Sub-menu items */}
                        {isOpen && (
                          <div className="ml-11 mt-1 space-y-1">
                            {visibleSubItems.map(
                              (subItem: any, subIndex: number) => {
                                if (!subItem.href) return null;

                                const isSubActive = isSubItemActive(
                                  subItem.href
                                );

                                if (subItem.disabled) {
                                  return (
                                    <Tooltip key={`${subItem.href}-${subItem.title ?? subIndex}`}>
                                      <TooltipTrigger asChild>
                                        <span
                                          className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm cursor-not-allowed select-none opacity-40"
                                        >
                                          <subItem.icon className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                                          <span className="truncate text-gray-400">{subItem.title}</span>
                                        </span>
                                      </TooltipTrigger>
                                      <TooltipContent side="right" sideOffset={8}>
                                        {subItem.title} — coming soon
                                      </TooltipContent>
                                    </Tooltip>
                                  );
                                }

                                return (
                                  <Tooltip key={`${subItem.href}-${subItem.title ?? subIndex}`}>
                                    <TooltipTrigger asChild>
                                      <Link
                                        href={subItem.href}
                                        className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${isSubActive
                                          ? "bg-blue-50 text-blue-600 font-medium"
                                          : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                                          }`}
                                      >
                                        <subItem.icon className="h-3.5 w-3.5 shrink-0" />
                                        <span className="truncate">{subItem.title}</span>
                                        {subItem.badgeKey && badges[subItem.badgeKey] > 0 && (
                                          <span className="ml-auto inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-100 px-1 text-[9px] font-medium text-red-600">
                                            {badges[subItem.badgeKey]}
                                          </span>
                                        )}
                                      </Link>
                                    </TooltipTrigger>
                                    <TooltipContent side="right" sideOffset={8}>
                                      {subItem.title}
                                    </TooltipContent>
                                  </Tooltip>
                                );
                              }
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      /* Regular menu item without sub-menu */
                      <div className="mb-1">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Link
                              href={item.href!}
                              className={`flex items-center gap-3 px-3 py-1.5 rounded-lg transition-colors group ${isActive
                                ? "bg-blue-50 text-blue-600"
                                : "hover:bg-gray-50 text-gray-700 hover:text-gray-900"
                                }`}
                            >
                              <div
                                className={`flex items-center justify-center w-7 h-7 rounded-md transition-colors shrink-0 ${isActive
                                  ? "bg-blue-100 text-blue-600"
                                  : "bg-gray-100 group-hover:bg-blue-50 group-hover:text-blue-600"
                                  }`}
                              >
                                <item.icon className="h-4 w-4" />
                              </div>
                              <span
                                className={`font-medium truncate ${isActive ? "text-blue-600" : ""
                                  }`}
                              >
                                {item.title}
                              </span>
                              {item.badgeKey && badges[item.badgeKey] > 0 && (
                                <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-100 px-1.5 text-[10px] font-medium text-red-600">
                                  {badges[item.badgeKey]}
                                </span>
                              )}
                            </Link>
                          </TooltipTrigger>
                          <TooltipContent side="right" sideOffset={8}>
                            {item.title}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
