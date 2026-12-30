"use client";

import { useState, useEffect } from "react";
import { formatDepartmentName } from "@/utils/slug-id";
import {
  Users,
  Building2,
  FileText,
  Calendar,
  Bell,
  Search,
  Filter,
  Download,
  ChevronRight,
  Eye,
  CheckCircle,
  Clock,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  BarChart3,
  PieChart,
  Globe,
  Mail,
  Phone,
  MapPin,
  UserPlus,
  UserMinus,
  Award,
  Briefcase,
  Shield,
  FileCheck,
  MessageSquare,
  RefreshCw,
  MoreVertical,
  Plus,
  X,
  ExternalLink,
  DollarSign,
} from "lucide-react";



export default function LeadershipDashboard() {
  const [activeTab, setActiveTab] = useState("overview");
  const [timeRange, setTimeRange] = useState("monthly");
  const [searchTerm, setSearchTerm] = useState("");
  const [filterDepartment, setFilterDepartment] = useState("all");
  const [loading, setLoading] = useState(false);

  // Mock data - in a real app, this would come from an API
  const organizationData = {
    totalEmployees: 1560,
    activeDivisions: 24,
    openPositions: 45,
    pendingApprovals: 28,
    pendingVisaRenewals: 12,
    totalDepartments: 18,
    thisMonthHires: 32,
    thisMonthExits: 15,
    attendanceRate: 94.2,
    leaveRequests: 42,
  };

  const notifications = [
    {
      id: 1,
      type: "visa",
      title: "Visa Renewal Required",
      description: "5 employee visas expiring in 30 days",
      priority: "high",
      time: "2 hours ago",
    },
    {
      id: 2,
      type: "approval",
      title: "Division Creation Request",
      description: "New division request pending approval",
      priority: "high",
      time: "5 hours ago",
    },
    {
      id: 3,
      type: "leave",
      title: "Leave Approval Required",
      description: "3 senior management leave requests pending",
      priority: "medium",
      time: "1 day ago",
    },
    {
      id: 4,
      type: "hr",
      title: "Contract Renewal Alert",
      description: "12 employee contracts expiring next month",
      priority: "high",
      time: "2 days ago",
    },
    {
      id: 5,
      type: "transfer",
      title: "Inter-Division Transfer",
      description: "Department transfer request requires approval",
      priority: "medium",
      time: "3 days ago",
    },
  ];

  const employeeMovements = [
    {
      id: 1,
      type: "joining",
      name: "John Smith",
      division: "Tech Division",
      position: "Senior Developer",
      date: "Today",
      status: "completed",
    },
    {
      id: 2,
      type: "transfer",
      name: "Sarah Johnson",
      division: "Finance → Marketing",
      position: "Marketing Manager",
      date: "Yesterday",
      status: "pending",
    },
    {
      id: 3,
      type: "promotion",
      name: "Michael Chen",
      division: "Operations",
      position: "Senior Manager → Director",
      date: "2 days ago",
      status: "approved",
    },
    {
      id: 4,
      type: "resignation",
      name: "Emma Wilson",
      division: "HR Department",
      position: "HR Specialist",
      date: "3 days ago",
      status: "processing",
    },
    {
      id: 5,
      type: "joining",
      name: "Robert Kim",
      division: "Healthcare Division",
      position: "Medical Director",
      date: "4 days ago",
      status: "completed",
    },
  ];

  const departments = [
    "All",
    "Technology",
    "Finance",
    "Marketing",
    "Operations",
    "HR",
    "Healthcare",
    "Manufacturing",
    "Retail",
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 p-4 md:p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
                Leadership Dashboard
              </h1>
              <p className="text-gray-600 mt-2">
                Full organizational access & management control
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search employees, divisions..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 pr-4 py-2 w-64 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition">
                <RefreshCw className="h-4 w-4" />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-gray-200">
            {[
              { id: "overview", label: "Dashboard Overview", icon: BarChart3 },
              { id: "directory", label: "Employee Directory", icon: Users },
              { id: "requests", label: "Request Management", icon: FileCheck },
              { id: "attendance", label: "Attendance & Leave", icon: Calendar },
              { id: "reports", label: "Reports & Analytics", icon: PieChart },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-3 rounded-t-lg border-b-2 transition-all ${
                    activeTab === tab.id
                      ? "border-blue-600 text-blue-700 bg-white"
                      : "border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-50"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="font-medium">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Content */}
        {activeTab === "overview" && (
          <DashboardOverview
            data={organizationData}
            notifications={notifications}
            movements={employeeMovements}
          />
        )}
        {activeTab === "directory" && (
          <EmployeeDirectory
            searchTerm={searchTerm}
            departments={departments}
          />
        )}
        {activeTab === "requests" && <RequestManagement />}
        {activeTab === "attendance" && <AttendanceLeave />}
        {activeTab === "reports" && <ReportsAnalytics />}
      </div>
    </div>
  );
}

// 1. Dashboard Overview Component
function DashboardOverview({ data, notifications, movements }: any) {
  return (
    <div className="space-y-6">
      {/* Organization Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          title="Total Employees"
          value={data.totalEmployees.toLocaleString()}
          change={+5.2}
          icon={Users}
          color="blue"
          trend="up"
        />
        <SummaryCard
          title="Active Divisions"
          value={data.activeDivisions.toString()}
          change={+2}
          icon={Building2}
          color="emerald"
          trend="up"
        />
        <SummaryCard
          title="Open Positions"
          value={data.openPositions.toString()}
          change={-3}
          icon={Briefcase}
          color="amber"
          trend="down"
        />
        <SummaryCard
          title="Pending Approvals"
          value={data.pendingApprovals.toString()}
          change={+4}
          icon={AlertCircle}
          color="red"
          trend="up"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Notifications & Alerts */}
        <div className="lg:col-span-2 space-y-6">
          {/* HR Alerts */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-red-100 rounded-lg">
                  <AlertCircle className="h-5 w-5 text-red-600" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    HR Alerts Requiring Attention
                  </h3>
                  <p className="text-gray-500 text-sm">
                    Urgent matters requiring leadership action
                  </p>
                </div>
              </div>
              <button className="text-blue-600 hover:text-blue-700 text-sm font-medium">
                View All
              </button>
            </div>

            <div className="space-y-4">
              {notifications.map((alert: any) => (
                <div
                  key={alert.id}
                  className={`p-4 rounded-lg border ${
                    alert.priority === "high"
                      ? "border-red-200 bg-red-50"
                      : "border-amber-200 bg-amber-50"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3">
                      <div
                        className={`p-2 rounded-lg ${
                          alert.type === "visa"
                            ? "bg-purple-100 text-purple-600"
                            : alert.type === "approval"
                            ? "bg-blue-100 text-blue-600"
                            : alert.type === "leave"
                            ? "bg-emerald-100 text-emerald-600"
                            : "bg-amber-100 text-amber-600"
                        }`}
                      >
                        {alert.type === "visa" && <Globe className="h-4 w-4" />}
                        {alert.type === "approval" && (
                          <FileCheck className="h-4 w-4" />
                        )}
                        {alert.type === "leave" && (
                          <Calendar className="h-4 w-4" />
                        )}
                        {alert.type === "hr" && <Shield className="h-4 w-4" />}
                      </div>
                      <div>
                        <h4 className="font-medium text-gray-900">
                          {alert.title}
                        </h4>
                        <p className="text-sm text-gray-600 mt-1">
                          {alert.description}
                        </p>
                        <div className="flex items-center gap-2 mt-2">
                          <span
                            className={`text-xs font-medium px-2 py-1 rounded-full ${
                              alert.priority === "high"
                                ? "bg-red-100 text-red-700"
                                : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {alert.priority === "high"
                              ? "High Priority"
                              : "Medium Priority"}
                          </span>
                          <span className="text-xs text-gray-500">
                            {alert.time}
                          </span>
                        </div>
                      </div>
                    </div>
                    <button className="p-2 hover:bg-white rounded-lg transition">
                      <MoreVertical className="h-4 w-4 text-gray-400" />
                    </button>
                  </div>
                  <div className="flex gap-2 mt-4">
                    <button className="px-3 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700">
                      Take Action
                    </button>
                    <button className="px-3 py-1.5 border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50">
                      Delegate
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Employee Movement Tracker */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-100 rounded-lg">
                  <TrendingUp className="h-5 w-5 text-indigo-600" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    Employee Movement Tracker
                  </h3>
                  <p className="text-gray-500 text-sm">
                    Real-time tracking of employee movements
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-600">This Month:</span>
                <span className="text-emerald-600 font-semibold">
                  +{32 - 15} net growth
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                      Employee
                    </th>
                    <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                      Movement Type
                    </th>
                    <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                      Division/Department
                    </th>
                    <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                      Date
                    </th>
                    <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                      Status
                    </th>
                    <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {movements.map((movement: any) => (
                    <tr key={movement.id} className="hover:bg-gray-50">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="h-8 w-8 flex items-center justify-center bg-gray-100 text-gray-600 rounded-full">
                            {movement.name
                              .split(" ")
                              .map((n: string) => n[0])
                              .join("")}
                          </div>
                          <span className="font-medium text-gray-900">
                            {movement.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div
                            className={`p-1 rounded ${
                              movement.type === "joining"
                                ? "bg-emerald-100 text-emerald-600"
                                : movement.type === "transfer"
                                ? "bg-blue-100 text-blue-600"
                                : movement.type === "promotion"
                                ? "bg-purple-100 text-purple-600"
                                : "bg-red-100 text-red-600"
                            }`}
                          >
                            {movement.type === "joining" && (
                              <UserPlus className="h-3 w-3" />
                            )}
                            {movement.type === "transfer" && (
                              <RefreshCw className="h-3 w-3" />
                            )}
                            {movement.type === "promotion" && (
                              <Award className="h-3 w-3" />
                            )}
                            {movement.type === "resignation" && (
                              <UserMinus className="h-3 w-3" />
                            )}
                          </div>
                          <span className="capitalize">{movement.type}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-sm">
                          <div className="font-medium text-gray-900">
                            {movement.division}
                          </div>
                          <div className="text-gray-600">
                            {movement.position}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-sm text-gray-600">
                          {movement.date}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-1 rounded-full text-xs font-medium ${
                            movement.status === "completed"
                              ? "bg-emerald-100 text-emerald-700"
                              : movement.status === "approved"
                              ? "bg-blue-100 text-blue-700"
                              : movement.status === "pending"
                              ? "bg-amber-100 text-amber-700"
                              : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {movement.status.charAt(0).toUpperCase() +
                            movement.status.slice(1)}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <button className="p-2 hover:bg-gray-100 rounded-lg">
                          <Eye className="h-4 w-4 text-gray-600" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between mt-6 pt-6 border-t border-gray-200">
              <div className="text-sm text-gray-600">
                Showing {movements.length} recent movements
              </div>
              <button className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center gap-1">
                View All Movements <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Column - Quick Stats */}
        <div className="space-y-6">
          {/* Quick Stats */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg">
                <BarChart3 className="h-5 w-5 text-white" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Quick Stats
                </h3>
                <p className="text-gray-500 text-sm">Organization overview</p>
              </div>
            </div>

            <div className="space-y-4">
              <StatItem
                label="This Month Hires"
                value="32"
                icon={UserPlus}
                color="emerald"
              />
              <StatItem
                label="This Month Exits"
                value="15"
                icon={UserMinus}
                color="red"
              />
              <StatItem
                label="Visa Renewals Due"
                value="12"
                icon={Globe}
                color="purple"
              />
              <StatItem
                label="Leave Requests"
                value="42"
                icon={Calendar}
                color="amber"
              />
              <StatItem
                label="Attendance Rate"
                value="94.2%"
                icon={CheckCircle}
                color="blue"
              />
              <StatItem
                label="Total Departments"
                value="18"
                icon={Building2}
                color="indigo"
              />
            </div>
          </div>

          {/* Pending Actions */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-gradient-to-br from-amber-500 to-orange-600 rounded-lg">
                <Clock className="h-5 w-5 text-white" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Pending Actions
                </h3>
                <p className="text-gray-500 text-sm">
                  Requiring your attention
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {[
                { label: "Leave Approvals", count: 8, color: "blue" },
                { label: "Transfer Requests", count: 5, color: "purple" },
                { label: "Division Approvals", count: 3, color: "emerald" },
                { label: "Visa Approvals", count: 7, color: "amber" },
                { label: "Promotion Reviews", count: 4, color: "indigo" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`h-2 w-2 rounded-full ${
                        item.color === "blue"
                          ? "bg-blue-500"
                          : item.color === "purple"
                          ? "bg-purple-500"
                          : item.color === "emerald"
                          ? "bg-emerald-500"
                          : item.color === "amber"
                          ? "bg-amber-500"
                          : "bg-indigo-500"
                      }`}
                    />
                    <span className="text-sm text-gray-700">{item.label}</span>
                  </div>
                  <span className="px-2 py-1 bg-red-100 text-red-700 text-xs font-medium rounded-full">
                    {item.count} pending
                  </span>
                </div>
              ))}
            </div>

            <button className="w-full mt-4 py-2.5 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition">
              Review All Actions
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 2. Employee Directory Component
function EmployeeDirectory({ searchTerm, departments }: any) {
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [filterStatus, setFilterStatus] = useState("all");

  const employees = [
    {
      id: 1,
      name: "John Smith",
      email: "john@company.com",
      phone: "+94 77 123 4567",
      department: "Technology",
      position: "Senior Developer",
      location: "Colombo",
      status: "active",
      visa: "Valid",
      joinDate: "2022-01-15",
    },
    {
      id: 2,
      name: "Sarah Johnson",
      email: "sarah@company.com",
      phone: "+94 77 234 5678",
      department: "Finance",
      position: "Finance Manager",
      location: "Kandy",
      status: "active",
      visa: "Expiring",
      joinDate: "2021-03-22",
    },
    {
      id: 3,
      name: "Michael Chen",
      email: "michael@company.com",
      phone: "+94 77 345 6789",
      department: "Operations",
      position: "Operations Director",
      location: "Colombo",
      status: "active",
      visa: "Valid",
      joinDate: "2020-08-10",
    },
    {
      id: 4,
      name: "Emma Wilson",
      email: "emma@company.com",
      phone: "+94 77 456 7890",
      department: "HR",
      position: "HR Specialist",
      location: "Galle",
      status: "on-leave",
      visa: "Valid",
      joinDate: "2023-02-28",
    },
    {
      id: 5,
      name: "Robert Kim",
      email: "robert@company.com",
      phone: "+94 77 567 8901",
      department: "Healthcare",
      position: "Medical Director",
      location: "Colombo",
      status: "active",
      visa: "Processing",
      joinDate: "2023-11-05",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-3">
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="on-leave">On Leave</option>
              <option value="probation">Probation</option>
            </select>

            <select className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500">
              <option value="all">All Departments</option>
              {departments.map((dept: string) => (
                <option key={dept} value={dept.toLowerCase()}>
                  {formatDepartmentName(dept)}
                </option>
              ))}
            </select>

            <select className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500">
              <option value="all">All Locations</option>
              <option value="colombo">Colombo</option>
              <option value="kandy">Kandy</option>
              <option value="galle">Galle</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            <button className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">
              <Filter className="h-4 w-4" />
              <span>More Filters</span>
            </button>
            <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
              <Download className="h-4 w-4" />
              <span>Export Directory</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Employee List */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-xl shadow-lg overflow-hidden">
            <div className="p-6 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                Employee Directory
              </h3>
              <p className="text-gray-500 text-sm">
                Showing {employees.length} employees
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                      Employee
                    </th>
                    <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                      Department
                    </th>
                    <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                      Location
                    </th>
                    <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                      Status
                    </th>
                    <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                      Visa Status
                    </th>
                    <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {employees.map((employee) => (
                    <tr key={employee.id} className="hover:bg-gray-50">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 flex items-center justify-center bg-blue-100 text-blue-600 rounded-full">
                            {employee.name
                              .split(" ")
                              .map((n) => n[0])
                              .join("")}
                          </div>
                          <div>
                            <div className="font-medium text-gray-900">
                              {employee.name}
                            </div>
                            <div className="text-sm text-gray-500">
                              {employee.position}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-gray-400" />
                          <span className="text-sm text-gray-700">
                            {formatDepartmentName(employee.department)}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-gray-400" />
                          <span className="text-sm text-gray-700">
                            {employee.location}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-1 rounded-full text-xs font-medium ${
                            employee.status === "active"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {employee.status === "active" ? "Active" : "On Leave"}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-1 rounded-full text-xs font-medium ${
                            employee.visa === "Valid"
                              ? "bg-emerald-100 text-emerald-700"
                              : employee.visa === "Expiring"
                              ? "bg-amber-100 text-amber-700"
                              : "bg-blue-100 text-blue-700"
                          }`}
                        >
                          {employee.visa}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setSelectedEmployee(employee)}
                            className="p-2 hover:bg-blue-50 text-blue-600 rounded-lg"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button className="p-2 hover:bg-gray-100 text-gray-600 rounded-lg">
                            <Mail className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Employee Profile Preview */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-xl shadow-lg p-6 sticky top-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-6">
              Employee Profile
            </h3>

            {selectedEmployee ? (
              <div className="space-y-6">
                <div className="text-center">
                  <div className="h-20 w-20 mx-auto flex items-center justify-center bg-blue-100 text-blue-600 rounded-full text-2xl font-bold">
                    {selectedEmployee.name
                      .split(" ")
                      .map((n: string) => n[0])
                      .join("")}
                  </div>
                  <h4 className="text-xl font-semibold text-gray-900 mt-4">
                    {selectedEmployee.name}
                  </h4>
                  <p className="text-gray-600">{selectedEmployee.position}</p>
                </div>

                <div className="space-y-4">
                  <DetailItem
                    icon={Mail}
                    label="Email"
                    value={selectedEmployee.email}
                  />
                  <DetailItem
                    icon={Phone}
                    label="Phone"
                    value={selectedEmployee.phone}
                  />
                  <DetailItem
                    icon={Building2}
                    label="Department"
                    value={formatDepartmentName(selectedEmployee.department)}
                  />
                  <DetailItem
                    icon={MapPin}
                    label="Location"
                    value={selectedEmployee.location}
                  />
                  <DetailItem
                    icon={Calendar}
                    label="Join Date"
                    value={selectedEmployee.joinDate}
                  />
                  <DetailItem
                    icon={Globe}
                    label="Visa Status"
                    value={selectedEmployee.visa}
                  />
                </div>

                <div className="pt-6 border-t border-gray-200">
                  <h5 className="font-medium text-gray-900 mb-3">
                    Quick Actions
                  </h5>
                  <div className="flex flex-wrap gap-2">
                    <button className="px-3 py-1.5 bg-blue-100 text-blue-700 text-sm rounded-lg hover:bg-blue-200">
                      View Performance
                    </button>
                    <button className="px-3 py-1.5 bg-emerald-100 text-emerald-700 text-sm rounded-lg hover:bg-emerald-200">
                      View Documents
                    </button>
                    <button className="px-3 py-1.5 bg-purple-100 text-purple-700 text-sm rounded-lg hover:bg-purple-200">
                      Employment History
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-12">
                <Users className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">
                  Select an employee to view profile details
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// 3. Request Management Component
function RequestManagement() {
  const [activeFilter, setActiveFilter] = useState("all");

  const requests = [
    {
      id: 1,
      type: "division",
      title: "New Division Creation",
      department: "Technology",
      submittedBy: "John Smith",
      date: "2024-01-15",
      status: "pending",
      priority: "high",
    },
    {
      id: 2,
      type: "system",
      title: "System Access Request",
      department: "Finance",
      submittedBy: "Sarah Johnson",
      date: "2024-01-14",
      status: "approved",
      priority: "medium",
    },
    {
      id: 3,
      type: "resource",
      title: "Resource Allocation",
      department: "Operations",
      submittedBy: "Michael Chen",
      date: "2024-01-13",
      status: "in-review",
      priority: "high",
    },
    {
      id: 4,
      type: "letter",
      title: "Employment Letter",
      department: "HR",
      submittedBy: "Emma Wilson",
      date: "2024-01-12",
      status: "pending",
      priority: "low",
    },
    {
      id: 5,
      type: "approval",
      title: "Budget Approval",
      department: "Finance",
      submittedBy: "Robert Kim",
      date: "2024-01-11",
      status: "rejected",
      priority: "high",
    },
  ];

  const filterOptions = ["all", "pending", "approved", "rejected", "in-review"];

  return (
    <div className="space-y-6">
      {/* Request Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl shadow-lg p-5">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Clock className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900">12</div>
              <div className="text-sm text-gray-600">Pending Requests</div>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-lg p-5">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-100 rounded-lg">
              <CheckCircle className="h-5 w-5 text-emerald-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900">28</div>
              <div className="text-sm text-gray-600">Approved This Month</div>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-lg p-5">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 rounded-lg">
              <FileText className="h-5 w-5 text-amber-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900">8</div>
              <div className="text-sm text-gray-600">In Review</div>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-lg p-5">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-100 rounded-lg">
              <MessageSquare className="h-5 w-5 text-purple-600" />
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900">45</div>
              <div className="text-sm text-gray-600">Total This Month</div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              Request & Service Management
            </h3>
            <p className="text-gray-500 text-sm">
              Submit, track, and approve requests across organization
            </p>
          </div>
          <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
            <Plus className="h-4 w-4" />
            <span>Submit New Request</span>
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2 mb-6">
          {filterOptions.map((filter) => (
            <button
              key={filter}
              onClick={() => setActiveFilter(filter)}
              className={`px-4 py-2 rounded-lg capitalize ${
                activeFilter === filter
                  ? "bg-blue-600 text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              {filter.replace("-", " ")}
            </button>
          ))}
        </div>

        {/* Requests Table */}
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                  Request Type
                </th>
                <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                  Title
                </th>
                <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                  Department
                </th>
                <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                  Submitted By
                </th>
                <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                  Date
                </th>
                <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                  Priority
                </th>
                <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                  Status
                </th>
                <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {requests.map((request) => (
                <tr key={request.id} className="hover:bg-gray-50">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <div
                        className={`p-2 rounded-lg ${
                          request.type === "division"
                            ? "bg-blue-100 text-blue-600"
                            : request.type === "system"
                            ? "bg-purple-100 text-purple-600"
                            : request.type === "resource"
                            ? "bg-emerald-100 text-emerald-600"
                            : "bg-amber-100 text-amber-600"
                        }`}
                      >
                        {request.type === "division" && (
                          <Building2 className="h-4 w-4" />
                        )}
                        {request.type === "system" && (
                          <Shield className="h-4 w-4" />
                        )}
                        {request.type === "resource" && (
                          <Briefcase className="h-4 w-4" />
                        )}
                        {request.type === "letter" && (
                          <FileText className="h-4 w-4" />
                        )}
                        {request.type === "approval" && (
                          <CheckCircle className="h-4 w-4" />
                        )}
                      </div>
                      <span className="capitalize">{request.type}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-gray-900">
                      {request.title}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-sm text-gray-700">
                      {formatDepartmentName(request.department)}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <div className="h-6 w-6 flex items-center justify-center bg-gray-100 text-gray-600 rounded-full text-xs">
                        {request.submittedBy
                          .split(" ")
                          .map((n) => n[0])
                          .join("")}
                      </div>
                      <span className="text-sm">{request.submittedBy}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-sm text-gray-600">
                      {request.date}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        request.priority === "high"
                          ? "bg-red-100 text-red-700"
                          : request.priority === "medium"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {request.priority}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        request.status === "pending"
                          ? "bg-amber-100 text-amber-700"
                          : request.status === "approved"
                          ? "bg-emerald-100 text-emerald-700"
                          : request.status === "rejected"
                          ? "bg-red-100 text-red-700"
                          : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      {request.status.charAt(0).toUpperCase() +
                        request.status.slice(1)}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <button className="p-2 hover:bg-blue-50 text-blue-600 rounded-lg">
                        <Eye className="h-4 w-4" />
                      </button>
                      <button className="p-2 hover:bg-gray-100 text-gray-600 rounded-lg">
                        <MessageSquare className="h-4 w-4" />
                      </button>
                      {request.status === "pending" && (
                        <button className="px-3 py-1 bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700">
                          Approve
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// 4. Attendance & Leave Management Component
function AttendanceLeave() {
  const [view, setView] = useState("summary");

  return (
    <div className="space-y-6">
      {/* Attendance Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 bg-white rounded-xl shadow-lg p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">
                Attendance Summary
              </h3>
              <p className="text-gray-500 text-sm">
                Organization-wide attendance overview
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setView("summary")}
                className={`px-4 py-2 rounded-lg ${
                  view === "summary"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-100 text-gray-700"
                }`}
              >
                Summary
              </button>
              <button
                onClick={() => setView("details")}
                className={`px-4 py-2 rounded-lg ${
                  view === "details"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-100 text-gray-700"
                }`}
              >
                Details
              </button>
            </div>
          </div>

          {/* Attendance Chart */}
          <div className="h-64">
            {/* Chart visualization */}
            <div className="flex items-end h-48 gap-2 mt-4">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                (day, index) => {
                  const attendance = [92, 94, 96, 95, 93, 89, 88];
                  const absent = [8, 6, 4, 5, 7, 11, 12];
                  return (
                    <div
                      key={day}
                      className="flex flex-col items-center flex-1 gap-1"
                    >
                      <div className="flex flex-col-reverse w-full h-full">
                        <div
                          className="bg-emerald-500 rounded-t"
                          style={{ height: `${attendance[index]}%` }}
                        />
                        <div
                          className="bg-red-500 rounded-t"
                          style={{ height: `${absent[index]}%` }}
                        />
                      </div>
                      <div className="mt-2 text-xs text-gray-500">{day}</div>
                    </div>
                  );
                }
              )}
            </div>
          </div>

          <div className="flex items-center justify-between mt-6 pt-6 border-t border-gray-200">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div className="h-3 w-3 rounded-full bg-emerald-500" />
                <span className="text-sm text-gray-600">Present</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-3 w-3 rounded-full bg-red-500" />
                <span className="text-sm text-gray-600">Absent</span>
              </div>
            </div>
            <div className="text-sm text-gray-500">
              Current Week: 94.2% Attendance Rate
            </div>
          </div>
        </div>

        {/* Leave Statistics */}
        <div className="bg-white rounded-xl shadow-lg p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 bg-purple-100 rounded-lg">
              <Calendar className="h-5 w-5 text-purple-600" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">
                Leave Statistics
              </h3>
              <p className="text-gray-500 text-sm">This month overview</p>
            </div>
          </div>

          <div className="space-y-4">
            <StatItem
              label="Pending Approval"
              value="24"
              icon={Clock}
              color="amber"
            />
            <StatItem
              label="Approved This Month"
              value="18"
              icon={CheckCircle}
              color="emerald"
            />
            <StatItem
              label="Rejected This Month"
              value="3"
              icon={X}
              color="red"
            />
            <StatItem
              label="Total Leave Days"
              value="156"
              icon={Calendar}
              color="blue"
            />
            <StatItem
              label="Avg. Leave per Employee"
              value="2.4"
              icon={Users}
              color="purple"
            />
          </div>

          <button className="w-full mt-6 py-2.5 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700">
            View All Leave Requests
          </button>
        </div>
      </div>

      {/* Leave Approval Table */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              Pending Leave Approvals
            </h3>
            <p className="text-gray-500 text-sm">
              Requiring leadership approval
            </p>
          </div>
          <div className="flex items-center gap-3">
            <select className="px-4 py-2 border border-gray-300 rounded-lg">
              <option>All Departments</option>
              <option>Technology</option>
              <option>Finance</option>
              <option>Operations</option>
            </select>
            <button className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
              Bulk Approve
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                  Employee
                </th>
                <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                  Leave Type
                </th>
                <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                  Duration
                </th>
                <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                  Reason
                </th>
                <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                  Coverage
                </th>
                <th className="py-3 px-4 text-left text-sm font-medium text-gray-700">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {[
                {
                  id: 1,
                  name: "John Smith",
                  type: "Annual Leave",
                  duration: "5 days",
                  reason: "Vacation",
                  coverage: "Sarah Johnson",
                  status: "pending",
                },
                {
                  id: 2,
                  name: "Emma Wilson",
                  type: "Sick Leave",
                  duration: "3 days",
                  reason: "Medical",
                  coverage: "Michael Chen",
                  status: "pending",
                },
                {
                  id: 3,
                  name: "Robert Kim",
                  type: "Maternity Leave",
                  duration: "90 days",
                  reason: "Childbirth",
                  coverage: "David Lee",
                  status: "pending",
                },
                {
                  id: 4,
                  name: "Sarah Johnson",
                  type: "Emergency Leave",
                  duration: "2 days",
                  reason: "Family Emergency",
                  coverage: "John Smith",
                  status: "pending",
                },
              ].map((leave) => (
                <tr key={leave.id} className="hover:bg-gray-50">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 flex items-center justify-center bg-blue-100 text-blue-600 rounded-full">
                        {leave.name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")}
                      </div>
                      <span className="font-medium text-gray-900">
                        {leave.name}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-sm text-gray-700">{leave.type}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-1 bg-blue-100 text-blue-700 text-sm rounded-lg">
                      {leave.duration}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-sm text-gray-600">
                      {leave.reason}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-sm text-gray-700">
                      {leave.coverage}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <button className="px-3 py-1 bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700">
                        Approve
                      </button>
                      <button className="px-3 py-1 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700">
                        Reject
                      </button>
                      <button className="p-2 hover:bg-gray-100 rounded-lg">
                        <MessageSquare className="h-4 w-4 text-gray-600" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// 5. Reports & Analytics Component
function ReportsAnalytics() {
  const [selectedReport, setSelectedReport] = useState("workforce");

  const reports = [
    {
      id: "workforce",
      title: "Workforce Analytics",
      description: "Employee distribution & trends",
      icon: Users,
    },
    {
      id: "attrition",
      title: "Attrition Analysis",
      description: "Turnover rates & reasons",
      icon: TrendingDown,
    },
    {
      id: "hiring",
      title: "Hiring Metrics",
      description: "Recruitment performance",
      icon: UserPlus,
    },
    {
      id: "performance",
      title: "Performance Reports",
      description: "Employee performance data",
      icon: Award,
    },
    {
      id: "financial",
      title: "Financial Analytics",
      description: "HR cost analysis",
      icon: DollarSign,
    },
    {
      id: "compliance",
      title: "Compliance Reports",
      description: "Regulatory compliance status",
      icon: Shield,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Report Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {reports.map((report) => {
          const Icon = report.icon;
          return (
            <div
              key={report.id}
              onClick={() => setSelectedReport(report.id)}
              className={`bg-white rounded-xl shadow-lg p-6 cursor-pointer transition-all hover:shadow-xl ${
                selectedReport === report.id ? "ring-2 ring-blue-500" : ""
              }`}
            >
              <div className="flex items-center gap-3 mb-4">
                <div
                  className={`p-3 rounded-lg ${
                    report.id === "workforce"
                      ? "bg-blue-100 text-blue-600"
                      : report.id === "attrition"
                      ? "bg-red-100 text-red-600"
                      : report.id === "hiring"
                      ? "bg-emerald-100 text-emerald-600"
                      : report.id === "performance"
                      ? "bg-purple-100 text-purple-600"
                      : report.id === "financial"
                      ? "bg-amber-100 text-amber-600"
                      : "bg-indigo-100 text-indigo-600"
                  }`}
                >
                  <Icon className="h-6 w-6" />
                </div>
                <div>
                  <h4 className="font-semibold text-gray-900">
                    {report.title}
                  </h4>
                  <p className="text-sm text-gray-600">{report.description}</p>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <button className="text-blue-600 hover:text-blue-700 text-sm font-medium">
                  Generate Report
                </button>
                <ExternalLink className="h-4 w-4 text-gray-400" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Report Preview & Controls */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              {reports.find((r) => r.id === selectedReport)?.title} Report
            </h3>
            <p className="text-gray-500 text-sm">
              {reports.find((r) => r.id === selectedReport)?.description}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <select className="px-4 py-2 border border-gray-300 rounded-lg">
              <option>Last 30 days</option>
              <option>Last quarter</option>
              <option>Last year</option>
              <option>Custom range</option>
            </select>
            <button className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">
              <Download className="h-4 w-4" />
              <span>Export</span>
            </button>
            <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
              <BarChart3 className="h-4 w-4" />
              <span>Generate</span>
            </button>
          </div>
        </div>

        {/* Report Content */}
        <div className="border border-gray-200 rounded-lg p-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Chart/Graph */}
            <div>
              <h4 className="font-medium text-gray-900 mb-4">Key Metrics</h4>
              <div className="h-64 bg-gray-50 rounded-lg flex items-center justify-center">
                <div className="text-center">
                  <BarChart3 className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                  <p className="text-gray-500">
                    Report visualization will appear here
                  </p>
                </div>
              </div>
            </div>

            {/* Data Summary */}
            <div>
              <h4 className="font-medium text-gray-900 mb-4">Data Summary</h4>
              <div className="space-y-4">
                <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                  <span className="text-gray-700">Total Workforce</span>
                  <span className="font-semibold text-gray-900">1,560</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                  <span className="text-gray-700">Active Divisions</span>
                  <span className="font-semibold text-gray-900">24</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                  <span className="text-gray-700">Monthly Attrition Rate</span>
                  <span className="font-semibold text-red-600">1.8%</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                  <span className="text-gray-700">Average Tenure</span>
                  <span className="font-semibold text-gray-900">3.2 years</span>
                </div>
              </div>
            </div>
          </div>

          {/* Insights */}
          <div className="mt-8 pt-8 border-t border-gray-200">
            <h4 className="font-medium text-gray-900 mb-4">Key Insights</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-blue-50 rounded-lg">
                <div className="flex items-center gap-2 mb-2">
                  <TrendingUp className="h-4 w-4 text-blue-600" />
                  <span className="font-medium text-blue-700">
                    Positive Trend
                  </span>
                </div>
                <p className="text-sm text-gray-700">
                  Employee retention improved by 15% compared to last quarter.
                </p>
              </div>
              <div className="p-4 bg-amber-50 rounded-lg">
                <div className="flex items-center gap-2 mb-2">
                  <AlertCircle className="h-4 w-4 text-amber-600" />
                  <span className="font-medium text-amber-700">
                    Attention Needed
                  </span>
                </div>
                <p className="text-sm text-gray-700">
                  High attrition rate in Technology department requires
                  investigation.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Helper Components
function SummaryCard({ title, value, change, icon: Icon, color, trend }: any) {
  const colorClasses = {
    blue: "bg-blue-100 text-blue-600",
    emerald: "bg-emerald-100 text-emerald-600",
    amber: "bg-amber-100 text-amber-600",
    red: "bg-red-100 text-red-600",
    purple: "bg-purple-100 text-purple-600",
    indigo: "bg-indigo-100 text-indigo-600",
  };

  return (
    <div className="bg-white rounded-xl shadow-lg p-5 hover:shadow-xl transition-shadow">
      <div className="flex items-center justify-between mb-4">
        <div className={`p-2 rounded-lg `}>
          <Icon className="h-5 w-5" />
        </div>
        <div
          className={`flex items-center gap-1 text-sm font-medium ${
            trend === "up" ? "text-emerald-600" : "text-red-600"
          }`}
        >
          {trend === "up" ? (
            <TrendingUp className="h-4 w-4" />
          ) : (
            <TrendingDown className="h-4 w-4" />
          )}
          <span>
            {change > 0 ? "+" : ""}
            {change}%
          </span>
        </div>
      </div>
      <h3 className="text-2xl font-bold text-gray-900 mb-1">{value}</h3>
      <p className="text-sm text-gray-600">{title}</p>
    </div>
  );
}

function StatItem({ label, value, icon: Icon, color }: any) {
  const colorClasses = {
    blue: "text-blue-600 bg-blue-50",
    emerald: "text-emerald-600 bg-emerald-50",
    amber: "text-amber-600 bg-amber-50",
    red: "text-red-600 bg-red-50",
    purple: "text-purple-600 bg-purple-50",
    indigo: "text-indigo-600 bg-indigo-50",
  };

  return (
    <div className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 transition">
      <div className="flex items-center gap-3">
        <div className={`p-2 rounded-lg `}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="font-medium text-gray-900">{value}</div>
      </div>
      <div className="text-sm text-gray-600">{label}</div>
    </div>
  );
}

function DetailItem({ icon: Icon, label, value }: any) {
  return (
    <div className="flex items-center gap-3">
      <div className="p-2 bg-gray-100 text-gray-600 rounded-lg">
        <Icon className="h-4 w-4" />
      </div>
      <div className="flex-1">
        <div className="text-sm text-gray-600">{label}</div>
        <div className="font-medium text-gray-900">{value}</div>
      </div>
    </div>
  );
}
