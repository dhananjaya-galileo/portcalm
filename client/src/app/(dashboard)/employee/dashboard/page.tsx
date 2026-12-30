"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  User,
  FolderOpen,
  CreditCard,
  Calendar,
  Award,
  Bell,
  Download,
  Loader2,
  ChevronRight,
  Briefcase,
  Mail,
  Phone,
  Building2,
  MapPin,
  IdCard,
  FileText,
  ScrollText,
  UserMinus,
  AlertCircle,
} from "lucide-react";
import { formatDepartmentName } from "@/utils/slug-id";
import { useAuthMe } from "@/hooks/useAuthMe";
import { useAuthStore } from "@/store/auth/auth.store";
import { getEmployeeByEmail, getMySelfServiceRequests } from "@/api/employee";
import {
  getEmployeePendingReviews,
  getEmployeePendingPips,
  getEmployeePendingConfirmations
} from "@/api/hris";
import { getBehavioralIssues } from "@/api/hris/behavioral-issue";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import { viewFileByKey } from "@/utils/view-file";
import toast from "react-hot-toast";

type EmployeeData = {
  id: string;
  fullName?: string;
  employeeId?: string;
  employeeNo?: string;
  email?: string;
  contactNumber?: string;
  positionAppliedFor?: string;
  employmentStatus?: string;
  workLocation?: string;
  commencementDate?: string;
  department?: { id?: string; name?: string };
  designation?: { id?: string; title?: string };
  documents?: { id?: string; documentType?: string; fileName?: string }[];
  resignation?: {
    lastWorkingDay: string;
    resignationLetterKey?: string;
    status: string;
  };
  discontinuation?: {
    lastWorkingDay: string;
    status: string;
  };
};

const quickLinks = [
  {
    title: "Supervisor Dashboard",
    description: "Manage your team's reviews, PIPs, and confirmations",
    href: "/employee/supervisor/dashboard",
    icon: LayoutDashboard,
    color: "from-slate-600 to-slate-700",
    bgLight: "bg-slate-100",
    iconColor: "text-slate-700",
  },
  {
    title: "My Profile",
    description: "View and update your personal information",
    href: "/employee/profile",
    icon: User,
    color: "from-emerald-500 to-teal-600",
    bgLight: "bg-emerald-50",
    iconColor: "text-emerald-600",
  },
  {
    title: "My Documents",
    description: "Access and manage your documents",
    href: "/employee/documents",
    icon: FolderOpen,
    color: "from-blue-500 to-indigo-600",
    bgLight: "bg-blue-50",
    iconColor: "text-blue-600",
  },
  {
    title: "Payslips",
    description: "View and download your payslips",
    href: "/employee/payslips",
    icon: CreditCard,
    color: "from-amber-500 to-orange-600",
    bgLight: "bg-amber-50",
    iconColor: "text-amber-600",
  },
  {
    title: "Leave Management",
    description: "Request and track your leave",
    href: "/employee/leave",
    icon: Calendar,
    color: "from-violet-500 to-purple-600",
    bgLight: "bg-violet-50",
    iconColor: "text-violet-600",
  },
  {
    title: "My Performance",
    description: "View your performance reviews",
    href: "/employee/performance",
    icon: Award,
    color: "from-rose-500 to-pink-600",
    bgLight: "bg-rose-50",
    iconColor: "text-rose-600",
  },
  {
    title: "Notifications",
    description: "Stay updated with important alerts",
    href: "/employee/notifications",
    icon: Bell,
    color: "from-cyan-500 to-sky-600",
    bgLight: "bg-cyan-50",
    iconColor: "text-cyan-600",
  },
  {
    title: "Official Letters",
    description: "Request employment, salary, or service letters",
    href: "/employee/official-letters",
    icon: ScrollText,
    color: "from-teal-500 to-emerald-600",
    bgLight: "bg-teal-50",
    iconColor: "text-teal-600",
  },
  {
    title: "Resignations",
    description: "Submit or track your resignation request",
    href: "/employee/resignations",
    icon: UserMinus,
    color: "from-slate-700 to-slate-800",
    bgLight: "bg-slate-50",
    iconColor: "text-slate-800",
  },
];

export default function EmployeeDashboardPage() {
  const { data, loading, error } = useAuthMe(true);
  const auth = useAuthStore((s) => s.auth);
  const setAuthFromMe = useAuthStore((s) => s.setAuthFromMe);
  const [employee, setEmployee] = useState<EmployeeData | null>(null);
  const [employeeLoading, setEmployeeLoading] = useState(false);
  const [employeeError, setEmployeeError] = useState<string | null>(null);

  const [selfServiceRequests, setSelfServiceRequests] = useState<any[]>([]);
  const [selfServiceRequestsLoading, setSelfServiceRequestsLoading] =
    useState(false);
  const [selfServiceRequestsError, setSelfServiceRequestsError] = useState<
    string | null
  >(null);

  const [pendingActions, setPendingActions] = useState<any[]>([]);
  const [pendingActionsLoading, setPendingActionsLoading] = useState(false);

  const handleViewResignationLetter = async (key: string) => {
    try {
      await viewFileByKey(key);
    } catch {
      toast.error("Failed to view document");
    }
  };

  useEffect(() => {
    if (data?.success && data?.data) setAuthFromMe(data.data);
  }, [data, setAuthFromMe]);

  useEffect(() => {
    if (!data?.success || !data?.data) return;
    setEmployeeLoading(true);
    setEmployeeError(null);
    getEmployeeByEmail()
      .then((res: { success?: boolean; data?: EmployeeData }) => {
        if (res?.success && res?.data) {
          setEmployee(res.data);
        } else {
          setEmployee(null);
        }
      })
      .catch((err: { status?: number }) => {
        // 404 = no employee record for this email (e.g. user exists but not in Employee table)
        if (err?.status === 404) {
          setEmployee(null);
          setEmployeeError(null);
        } else {
          setEmployeeError("Failed to load employee data");
        }
      })
      .finally(() => setEmployeeLoading(false));
  }, [data?.success, data?.data]);

  useEffect(() => {
    setPendingActionsLoading(true);
    setSelfServiceRequestsLoading(true);

    Promise.allSettled([
      getBehavioralIssues({ status: "PENDING_EMPLOYEE_ACK" }),
      getEmployeePendingReviews(),
      getEmployeePendingPips(),
      getEmployeePendingConfirmations(),
      getMySelfServiceRequests(),
    ]).then((results) => {
      const actions: any[] = [];
      const [behRes, revRes, pipRes, confRes, selfRes] = results;

      if (behRes.status === "fulfilled" && behRes.value.success) {
        behRes.value.data.forEach((item: any) =>
          actions.push({ ...item, type: "BEHAVIORAL" }),
        );
      }
      if (revRes.status === "fulfilled" && (revRes.value as any).success) {
        (revRes.value as any).data.forEach((item: any) =>
          actions.push({ ...item, type: "REVIEW" }),
        );
      }
      if (pipRes.status === "fulfilled" && (pipRes.value as any).success) {
        (pipRes.value as any).data.forEach((item: any) =>
          actions.push({ ...item, type: "PIP" }),
        );
      }
      if (confRes.status === "fulfilled" && (confRes.value as any).success) {
        (confRes.value as any).data.forEach((item: any) =>
          actions.push({ ...item, type: "CONFIRMATION" }),
        );
      }

      if (selfRes.status === "fulfilled") {
        const items = Array.isArray((selfRes.value as any)?.data)
          ? (selfRes.value as any).data
          : [];
        setSelfServiceRequests(items);
      }

      setPendingActions(actions);
    })
      .finally(() => {
        setPendingActionsLoading(false);
        setSelfServiceRequestsLoading(false);
      });
  }, []);

  const user = data?.success ? data.data : auth?.user;
  const displayName =
    employee?.fullName ||
    user?.name ||
    user?.email?.split("@")[0] ||
    "Employee";
  const displayEmail = employee?.email || user?.email || "—";
  const displayPhone = employee?.contactNumber || user?.phone || "—";
  const isLoading = loading || employeeLoading;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-50">
      <div className="max-w-6xl mx-auto space-y-8 p-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Welcome back, {displayName}
          </h1>
          <p className="text-slate-600 mt-1">
            Manage your profile, documents, leave, and more from your dashboard
          </p>
        </div>

        {isLoading && (
          <Card>
            <CardContent className="py-12 flex items-center justify-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
              <span className="text-sm text-slate-600">
                Loading your dashboard…
              </span>
            </CardContent>
          </Card>
        )}

        {(error || employeeError) && (
          <Card className="border-red-200 bg-red-50">
            <CardContent className="py-6">
              <p className="text-sm text-red-700">
                {employeeError ||
                  "Failed to load your profile. Please refresh the page."}
              </p>
            </CardContent>
          </Card>
        )}

        {!isLoading && (
          <>

            {/* Profile Summary Card */}
            <Card className="overflow-hidden border-slate-200 shadow-sm">
              <div className="bg-gradient-to-r from-slate-800 to-slate-700 px-6 py-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-white/10 text-white">
                    <Briefcase className="h-7 w-7" />
                  </div>
                  <div>
                    <CardTitle className="text-white text-xl">
                      {displayName}
                    </CardTitle>
                    <CardDescription className="text-slate-300 mt-0.5">
                      {employee?.employeeNo && (
                        <span className="mr-3">{employee.employeeNo}</span>
                      )}
                      {displayEmail}
                    </CardDescription>
                  </div>
                </div>
              </div>
              <CardContent className="pt-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-100">
                    <Mail className="h-5 w-5 text-slate-500 shrink-0" />
                    <div>
                      <p className="text-xs text-slate-500">Email</p>
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {displayEmail}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-100">
                    <Phone className="h-5 w-5 text-slate-500 shrink-0" />
                    <div>
                      <p className="text-xs text-slate-500">Phone</p>
                      <p className="text-sm font-medium text-slate-900">
                        {displayPhone}
                      </p>
                    </div>
                  </div>
                  {(employee?.employeeNo) && (
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-100">
                      <IdCard className="h-5 w-5 text-slate-500 shrink-0" />
                      <div>
                        <p className="text-xs text-slate-500">Employee No</p>
                        <p className="text-sm font-medium text-slate-900">
                          {employee.employeeNo || "—"}
                        </p>
                      </div>
                    </div>
                  )}
                  {employee?.designation?.title && (
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-100">
                      <Briefcase className="h-5 w-5 text-slate-500 shrink-0" />
                      <div>
                        <p className="text-xs text-slate-500">Designation</p>
                        <p className="text-sm font-medium text-slate-900">
                          {employee.designation.title}
                        </p>
                      </div>
                    </div>
                  )}
                  {employee?.department?.name && (
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-100">
                      <Building2 className="h-5 w-5 text-slate-500 shrink-0" />
                      <div>
                        <p className="text-xs text-slate-500">Department</p>
                        <p className="text-sm font-medium text-slate-900">
                          {formatDepartmentName(employee.department.name)}
                        </p>
                      </div>
                    </div>
                  )}
                  {employee?.workLocation && (
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-100">
                      <MapPin className="h-5 w-5 text-slate-500 shrink-0" />
                      <div>
                        <p className="text-xs text-slate-500">Work Location</p>
                        <p className="text-sm font-medium text-slate-900">
                          {employee.workLocation}
                        </p>
                      </div>
                    </div>
                  )}
                  {(employee?.resignation || employee?.discontinuation) && (
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-red-50 border border-red-100 shadow-sm animate-pulse">
                      <UserMinus className="h-5 w-5 text-red-600 shrink-0" />
                      <div>
                        <p className="text-xs text-red-600 font-bold uppercase tracking-tight">Last Working Day</p>
                        <p className="text-sm font-bold text-red-900">
                          {new Date(employee.resignation?.lastWorkingDay || employee.discontinuation?.lastWorkingDay || "").toLocaleDateString(undefined, { dateStyle: 'medium' })}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
                <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-500 items-center">
                  {employee?.commencementDate && (
                    <span>
                      Joined{" "}
                      {new Date(employee.commencementDate).toLocaleDateString(
                        undefined,
                        { dateStyle: "medium" },
                      )}
                    </span>
                  )}
                  {employee?.documents && employee.documents.length > 0 && (
                    <span>{employee.documents.length} document(s) on file</span>
                  )}
                  {employee?.resignation?.resignationLetterKey && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleViewResignationLetter(employee.resignation?.resignationLetterKey as string)}
                      className="h-7 text-[10px] uppercase font-bold tracking-widest text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 border border-indigo-100 rounded-full px-4 ml-auto"
                    >
                      <FileText className="h-3 w-3 mr-1.5" />
                      View Resignation Letter
                    </Button>
                  )}
                </div>
                {!employee?.resignation && (
                  <Button asChild variant="outline" className="mt-4" size="sm">
                    <Link href="/employee/profile" className="gap-2">
                      <User className="h-4 w-4" />
                      View full profile
                    </Link>
                  </Button>
                )}
              </CardContent>
            </Card>

            {/* Self-service approval status */}
            <Card className="border-slate-200 shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span className="text-slate-700">Approval Status</span>
                </CardTitle>
                <CardDescription>
                  Pending profile/document submissions and rejection comments.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-0">
                {selfServiceRequestsLoading ? (
                  <div className="flex items-center gap-3 py-6">
                    <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
                    <span className="text-sm text-slate-600">
                      Loading requests…
                    </span>
                  </div>
                ) : selfServiceRequestsError ? (
                  <p className="text-sm text-red-600">{selfServiceRequestsError}</p>
                ) : (
                  (() => {
                    const relevant = (selfServiceRequests ?? [])
                      .filter((r) => {
                        const st = r?.approval?.status;
                        return st === "PENDING" || st === "REJECTED";
                      })
                      .sort(
                        (a, b) =>
                          new Date(b?.createdAt ?? 0).getTime() -
                          new Date(a?.createdAt ?? 0).getTime(),
                      )
                      .slice(0, 6);

                    if (relevant.length === 0) {
                      return (
                        <div className="py-6 text-center">
                          <p className="text-sm font-medium text-slate-700">
                            No pending or rejected requests
                          </p>
                          <p className="text-xs text-slate-500 mt-1">
                            Your profile and documents will appear here when
                            submitted for approval.
                          </p>
                        </div>
                      );
                    }

                    const renderRequestType = (eventType: string) => {
                      if (eventType === "CONTRACT_UPDATE") return "Update Profile";
                      if (eventType === "VISA_TRANSFER") return "Upload Documents";
                      return eventType ?? "Self-service request";
                    };

                    const toTitleCaseWords = (s: string) =>
                      s
                        .toLowerCase()
                        .split("_")
                        .filter(Boolean)
                        .map((w) => w[0]?.toUpperCase() + w.slice(1))
                        .join(" ");

                    return (
                      <div className="space-y-3">
                        {relevant.map((r) => {
                          const status = r?.approval?.status as
                            | "PENDING"
                            | "REJECTED"
                            | undefined;
                          const pendingRole =
                            r?.approval?.pendingAt?.role?.displayName ??
                            r?.approval?.pendingAt?.role?.name;
                          const lastTx = (r?.approval?.transactions ?? [])
                            .slice()
                            .reverse()
                            .find(
                              (t: any) =>
                                t?.action === "REJECTED" || t?.comment,
                            );

                          const badge =
                            status === "REJECTED" ? (
                              <Badge className="bg-red-50 text-red-700 border-red-200">
                                Rejected
                              </Badge>
                            ) : (
                              <Badge className="bg-blue-50 text-blue-700 border-blue-200">
                                Pending
                              </Badge>
                            );

                          return (
                            <div
                              key={r?.id}
                              className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-slate-900 truncate">
                                    {renderRequestType(r?.eventType)}
                                  </p>
                                  <p className="text-xs text-slate-500 mt-0.5">
                                    Submitted{" "}
                                    {r?.createdAt
                                      ? new Date(r.createdAt).toLocaleDateString(
                                        undefined,
                                        { dateStyle: "medium" },
                                      )
                                      : "—"}
                                  </p>
                                </div>
                                {badge}
                              </div>

                              {status === "PENDING" && pendingRole && (
                                <p className="text-sm text-slate-700">
                                  Waiting for {pendingRole}
                                </p>
                              )}

                              {/* Show what exactly was submitted */}
                              {Array.isArray(r?.staged?.documents) &&
                                r?.eventType === "VISA_TRANSFER" && (
                                  <div className="space-y-1">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                                      Submitted documents
                                    </p>
                                    <p className="text-sm text-slate-700">
                                      {r.staged.documents.length > 0
                                        ? r.staged.documents
                                          .map((d: any) =>
                                            d?.documentType
                                              ? toTitleCaseWords(String(d.documentType))
                                              : null,
                                          )
                                          .filter(Boolean)
                                          .slice(0, 6)
                                          .join(", ") +
                                        (r.staged.documents.length > 6
                                          ? "…"
                                          : "")
                                        : "—"}
                                    </p>
                                  </div>
                                )}

                              {r?.eventType === "CONTRACT_UPDATE" && (
                                <div className="space-y-1">
                                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                                    Submitted fields
                                  </p>
                                  <p className="text-sm text-slate-700">
                                    {r?.staged?.payload &&
                                      typeof r.staged.payload === "object"
                                      ? `${Object.keys(r.staged.payload).slice(0, 6).join(", ")}${Object.keys(r.staged.payload).length > 6
                                        ? "…"
                                        : ""
                                      }`
                                      : "—"}
                                  </p>
                                </div>
                              )}

                              {status === "REJECTED" && (
                                <div className="space-y-1">
                                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                                    Rejection comment
                                  </p>
                                  <p className="text-sm text-red-700">
                                    {lastTx?.comment
                                      ? lastTx.comment
                                      : "No comment provided."}
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()
                )}
              </CardContent>
            </Card>



            {/* Quick Links Grid */}
            <div>
              <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                <LayoutDashboard className="h-5 w-5 text-slate-600" />
                Quick access
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {quickLinks.map((link) => (
                  <Link key={link.href} href={link.href}>
                    <Card
                      className={cn(
                        "group transition-all hover:shadow-md hover:border-slate-300 h-full overflow-hidden",
                        "border-slate-200 cursor-pointer",
                      )}
                    >
                      <CardHeader className="pb-2">
                        <div
                          className={cn(
                            "inline-flex h-12 w-12 items-center justify-center rounded-xl mb-2",
                            link.bgLight,
                            link.iconColor,
                          )}
                        >
                          <link.icon className="h-6 w-6" />
                        </div>
                        <CardTitle className="text-base group-hover:text-slate-900">
                          {link.title}
                        </CardTitle>
                        <CardDescription className="text-sm">
                          {link.description}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="pt-0">
                        <span className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 group-hover:text-slate-900">
                          Open
                          <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            </div>

            {/* PFCA Account Note */}
            <Card className="border-blue-200 bg-blue-50/50">
              <CardContent className="p-5 flex gap-4">
                <div className="h-10 w-10 shrink-0 flex items-center justify-center rounded-xl bg-blue-100 text-blue-600">
                  <ScrollText className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-semibold text-blue-900 leading-none">PFCA Account Requirement</h3>
                  <p className="text-sm text-blue-800 leading-relaxed mt-1">
                    You are required to open a Personal Foreign Currency Account (PFCA) within three (3) days of joining,
                    using the Offer Letter as the supporting document. While Sampath Bank is preferred,
                    any recognized bank is acceptable.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* AH Form Download */}
            <div>
              <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                <Download className="h-5 w-5 text-slate-600" />
                Forms &amp; Templates
              </h2>
              <Card className="border-slate-200 shadow-sm">
                <CardContent className="pt-6">
                  <div className="flex items-center gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50/50">
                    <FileText className="h-10 w-10 shrink-0 text-slate-500" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-900">
                        EPF Form A &amp; H
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Employees&apos; Provident Fund – Employees&apos; Record
                        Card (Form A &amp; H)
                      </p>
                    </div>
                    <a href="/ah-form.pdf" download="AH-Form.pdf">
                      <Button size="sm" variant="outline" className="gap-2">
                        <Download className="h-4 w-4" />
                        Download
                      </Button>
                    </a>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Help Section */}
            <Card className="bg-slate-50/50 border-slate-200">
              <CardContent className="py-6">
                <p className="text-sm text-slate-600">
                  Need help? Use the sidebar to navigate between sections. You
                  can view your profile, upload documents, check payslips,
                  request leave, and more.
                </p>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
