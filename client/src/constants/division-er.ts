import {
  Users,
  UserCheck,
  UserX,
  Clock,
  AlertCircle,
  CheckCircle,
  FileCheck,
} from "lucide-react";

export const stats = [
  {
    title: "Total Candidates",
    value: 128,
    icon: Users,
    color: "bg-gradient-to-br from-blue-500 to-blue-600",
    route: "/division-er/candidates",
  },
  {
    title: "Active Candidates",
    value: 92,
    icon: UserCheck,
    color: "bg-gradient-to-br from-emerald-500 to-emerald-600",
    route: "/division-er/candidates?status=active",
  },
  {
    title: "Awaiting Corrections",
    value: 36,
    icon: UserX,
    color: "bg-gradient-to-br from-rose-500 to-rose-600",
    route: "/division-er/candidates?status=returned",
  },
  {
    title: "Onboarding In Progress",
    value: 41,
    icon: Clock,
    color: "bg-gradient-to-br from-amber-500 to-amber-600",
    route: "/division-er/candidates?status=in-progress",
  },
  // {
  //   title: "Reverted Candidates",
  //   value: 12,
  //   icon: AlertCircle,
  //   color: "bg-gradient-to-br from-amber-500 to-amber-600",
  //   route: "/division-er/candidates?status=reverted",
  // },
];

export const pipeline = [
  {
    stage: "New / Submitted",
    count: 18,
    key: "new",
    color: "bg-blue-500",
    bgColor: "bg-blue-50",
    textColor: "text-blue-700",
  },
  {
    stage: "Document Verification",
    count: 22,
    key: "document-verification",
    color: "bg-purple-500",
    bgColor: "bg-purple-50",
    textColor: "text-purple-700",
  },
  {
    stage: "Medical / Visa",
    count: 14,
    key: "medical-visa",
    color: "bg-amber-500",
    bgColor: "bg-amber-50",
    textColor: "text-amber-700",
  },
  {
    stage: "Approved",
    count: 58,
    key: "approved",
    color: "bg-emerald-500",
    bgColor: "bg-emerald-50",
    textColor: "text-emerald-700",
  },
  {
    stage: "Rejected / On Hold",
    count: 16,
    key: "rejected",
    color: "bg-rose-500",
    bgColor: "bg-rose-50",
    textColor: "text-rose-700",
  },
];

export const recentCandidates = [
  {
    id: "1",
    name: "Ravindu Perera",
    position: "Software Engineer",
    status: "Document Verification",
    statusColor: "bg-purple-100 text-purple-800",
    updatedAt: "2 hours ago",
    avatarColor: "bg-blue-500",
  },
  {
    id: "2",
    name: "Anusha Fernando",
    position: "HR Executive",
    status: "Medical / Visa",
    statusColor: "bg-amber-100 text-amber-800",
    updatedAt: "5 hours ago",
    avatarColor: "bg-emerald-500",
  },
  {
    id: "3",
    name: "Kavindu Silva",
    position: "Finance Officer",
    status: "Approved",
    statusColor: "bg-emerald-100 text-emerald-800",
    updatedAt: "Yesterday",
    avatarColor: "bg-purple-500",
  },
  {
    id: "4",
    name: "Samantha Rathnayake",
    position: "Marketing Manager",
    status: "New / Submitted",
    statusColor: "bg-blue-100 text-blue-800",
    updatedAt: "2 days ago",
    avatarColor: "bg-rose-500",
  },
];

export const statusIcons = {
  "New / Submitted": AlertCircle,
  "Document Verification": FileCheck,
  "Medical / Visa": Clock,
  Approved: CheckCircle,
  "Rejected / On Hold": AlertCircle,
};
