"use client";

import Link from "next/link";
import { slugify } from "@/utils/slug-id";
import { useState } from "react";
import {
  Search,
  Filter,
  ChevronDown,
  Eye,
  Clock,
  CheckCircle,
  AlertCircle,
  MoreVertical,
  User,
  Mail,
  Calendar,
  FileText,
  Globe,
  MapPin,
  Briefcase,
  Hash,
  ListOrdered,
  Edit,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApplicationStore } from "@/store/visa/applicationStore";

export default function ApplicationsTable() {
  const {
    applications,
    searchQuery,
    selectedStatus,
    selectedVisaType,
    selectedBatchNo,
    sortBy,
    setSearchQuery,
    setSelectedStatus,
    setSelectedVisaType,
    setSelectedBatchNo,
    setSortBy,
    getFilteredApplications,
    setSelectedApplication,
  } = useApplicationStore();

  const filteredApplications = getFilteredApplications();
  const batchNumbers = [
    "all",
    ...Array.from(new Set(applications.map((app) => app.batchNo))),
  ];

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Pending":
        return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "Under Review":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "Approved":
        return "bg-green-100 text-green-800 border-green-200";
      case "Rejected":
        return "bg-red-100 text-red-800 border-red-200";
      case "On Hold":
        return "bg-purple-100 text-purple-800 border-purple-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "Pending":
        return <Clock className="h-3 w-3" />;
      case "Under Review":
        return <Eye className="h-3 w-3" />;
      case "Approved":
        return <CheckCircle className="h-3 w-3" />;
      case "Rejected":
        return <AlertCircle className="h-3 w-3" />;
      case "On Hold":
        return <Clock className="h-3 w-3" />;
      default:
        return null;
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "High":
        return "bg-red-500";
      case "Medium":
        return "bg-yellow-500";
      case "Low":
        return "bg-green-500";
      default:
        return "bg-gray-500";
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-lg border border-gray-200 overflow-hidden">
      <div className="p-6 border-b border-gray-200">
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search by name, email, ID, passport, or designation..."
              className="pl-10 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger className="w-[180px] border-gray-300">
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4" />
                  <SelectValue placeholder="Status" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Under Review">Under Review</SelectItem>
                <SelectItem value="Approved">Approved</SelectItem>
                <SelectItem value="Rejected">Rejected</SelectItem>
                <SelectItem value="On Hold">On Hold</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={selectedVisaType}
              onValueChange={setSelectedVisaType}
            >
              <SelectTrigger className="w-[180px] border-gray-300">
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4" />
                  <SelectValue placeholder="Visa Type" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Visa Types</SelectItem>
                <SelectItem value="Landing Endorsement">
                  Landing Endorsement
                </SelectItem>
                <SelectItem value="POEA">POEA</SelectItem>
                <SelectItem value="Entry Visa">Entry Visa</SelectItem>
                <SelectItem value="Student Visa">Student Visa</SelectItem>
                <SelectItem value="Tourist Visa">Tourist Visa</SelectItem>
                <SelectItem value="Investor Visa">Investor Visa</SelectItem>
                <SelectItem value="Work Visa">Work Visa</SelectItem>
              </SelectContent>
            </Select>

            <Select value={selectedBatchNo} onValueChange={setSelectedBatchNo}>
              <SelectTrigger className="w-[180px] border-gray-300">
                <div className="flex items-center gap-2">
                  <Hash className="h-4 w-4" />
                  <SelectValue placeholder="Batch No" />
                </div>
              </SelectTrigger>
              <SelectContent>
                {batchNumbers.map((batch) => (
                  <SelectItem key={batch} value={batch}>
                    {batch === "all" ? "All Batches" : batch}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="w-[180px] border-gray-300">
                <div className="flex items-center gap-2">
                  <ChevronDown className="h-4 w-4" />
                  <SelectValue placeholder="Sort by" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest First</SelectItem>
                <SelectItem value="oldest">Oldest First</SelectItem>
                <SelectItem value="priority">Priority</SelectItem>
                <SelectItem value="slNo">Serial No</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="px-6 py-3 bg-gradient-to-r from-gray-50 to-blue-50 border-b border-gray-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <span className="font-medium text-gray-700">
              Total Applications:{" "}
              <span className="text-blue-600 font-bold">
                {applications.length}
              </span>
            </span>
            <span className="font-medium text-gray-700">
              Showing:{" "}
              <span className="text-blue-600 font-bold">
                {filteredApplications.length}
              </span>
            </span>
            <span className="font-medium text-gray-700">
              Batches:{" "}
              <span className="text-blue-600 font-bold">
                {
                  Array.from(
                    new Set(filteredApplications.map((app) => app.batchNo))
                  ).length
                }
              </span>
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline" className="bg-white hover:bg-gray-50">
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                Under Review:{" "}
                {applications.filter((a) => a.status === "Under Review").length}
              </div>
            </Badge>
            <Badge variant="outline" className="bg-white hover:bg-gray-50">
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-yellow-500"></div>
                Pending:{" "}
                {applications.filter((a) => a.status === "Pending").length}
              </div>
            </Badge>
            <Badge variant="outline" className="bg-white hover:bg-gray-50">
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-green-500"></div>
                Approved:{" "}
                {applications.filter((a) => a.status === "Approved").length}
              </div>
            </Badge>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="text-left py-4 px-6">
                <div className="flex items-center gap-2">
                  <ListOrdered className="h-4 w-4 text-gray-500" />
                  <span className="text-sm font-semibold text-gray-700 uppercase tracking-wider">
                    SL No
                  </span>
                </div>
              </th>
              <th className="text-left py-4 px-6">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-gray-500" />
                  <span className="text-sm font-semibold text-gray-700 uppercase tracking-wider">
                    Applicant Details
                  </span>
                </div>
              </th>
              <th className="text-left py-4 px-6">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-gray-500" />
                  <span className="text-sm font-semibold text-gray-700 uppercase tracking-wider">
                    Application Info
                  </span>
                </div>
              </th>
              <th className="text-left py-4 px-6">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-gray-500" />
                  <span className="text-sm font-semibold text-gray-700 uppercase tracking-wider">
                    Timeline
                  </span>
                </div>
              </th>
              <th className="text-left py-4 px-6">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-gray-500" />
                  <span className="text-sm font-semibold text-gray-700 uppercase tracking-wider">
                    Status
                  </span>
                </div>
              </th>
              <th className="text-left py-4 px-6">
                <span className="text-sm font-semibold text-gray-700 uppercase tracking-wider">
                  Actions
                </span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {filteredApplications.map((app) => (
              <tr
                key={app.id}
                className="hover:bg-gray-50 transition-colors duration-150"
              >
                <td className="py-4 px-6">
                  <div className="flex flex-col items-center">
                    <span className="font-bold text-lg text-gray-900">
                      {app.slNo}
                    </span>
                    <span className="text-xs text-gray-500 mt-1">
                      {app.batchNo}
                    </span>
                  </div>
                </td>

                <td className="py-4 px-6">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-blue-100 to-blue-200 rounded-lg flex items-center justify-center">
                      <User className="h-5 w-5 text-blue-600" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{app.name}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <Mail className="h-3 w-3 text-gray-400" />
                        <p className="text-sm text-gray-600">{app.email}</p>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <Briefcase className="h-3 w-3 text-gray-400" />
                        <p className="text-sm text-gray-600">
                          {app.designation}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <FileText className="h-3 w-3 text-gray-400" />
                        <p className="text-xs text-gray-500">
                          Passport: {app.passportNo}
                        </p>
                      </div>
                    </div>
                  </div>
                </td>

                <td className="py-4 px-6">
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <Badge
                        variant="outline"
                        className="bg-blue-50 text-blue-700 border-blue-200"
                      >
                        {app.visaType}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="bg-gray-100 border-gray-200"
                      >
                        <Globe className="h-3 w-3 mr-1" />
                        {app.nationality}
                      </Badge>
                    </div>
                    <div className="space-y-2 text-sm">
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-2 h-2 rounded-full ${getPriorityColor(
                            app.priority
                          )}`}
                        ></div>
                        <span className="text-gray-600">
                          {app.priority} Priority
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <User className="h-3 w-3 text-gray-400" />
                        <span className="text-gray-600">
                          Assigned: {app.assignedTo}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="h-3 w-3 text-gray-400" />
                        <span className="text-gray-600">
                          Duration: {app.duration}
                        </span>
                      </div>
                    </div>
                  </div>
                </td>

                <td className="py-4 px-6">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-gray-400" />
                      <p className="text-sm font-medium text-gray-900">
                        {new Date(app.submittedDate).toLocaleDateString(
                          "en-US",
                          {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          }
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="h-3 w-3 text-gray-400" />
                      <span className="text-sm text-gray-600">
                        {app.processingTime} days processing
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-1.5">
                      <div
                        className="bg-gradient-to-r from-blue-500 to-blue-600 h-1.5 rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(
                            100,
                            (app.processingTime / 30) * 100
                          )}%`,
                        }}
                      ></div>
                    </div>
                  </div>
                </td>

                <td className="py-4 px-6">
                  <div className="flex flex-col gap-2">
                    <Badge
                      className={`${getStatusColor(
                        app.status
                      )} px-3 py-1.5 rounded-full border flex items-center gap-2 w-fit`}
                    >
                      {getStatusIcon(app.status)}
                      {app.status}
                    </Badge>
                    <div className="text-xs text-gray-500 flex items-center gap-2">
                      <span>ID: {app.id}</span>
                      <div className="w-1 h-1 rounded-full bg-gray-300"></div>
                      <span className="capitalize">
                        {app.priority} Priority
                      </span>
                    </div>
                  </div>
                </td>

                <td className="py-4 px-6">
                  <div className="flex items-center gap-3">
                    <Link
                      href={`/visa/reviewer/total/${app.id}${app.name ? `?name=${encodeURIComponent(slugify(app.name))}` : ""}`}
                      onClick={() => setSelectedApplication(app)}
                      className="inline-flex"
                    >
                      <Eye className="h-5 w-5 text-gray-500 hover:text-gray-700 cursor-pointer" />
                    </Link>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 hover:bg-gray-100"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuItem className="gap-2 cursor-pointer hover:bg-gray-50">
                          <Edit className="h-4 w-4" />
                          <Link
                            href={`/visa/update-visa-details/${app.id}`}
                            onClick={() => setSelectedApplication(app)}
                            className="inline-flex"
                          >
                            Update Detail
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem className="gap-2 cursor-pointer hover:bg-gray-50 text-red-600 hover:text-red-700 hover:bg-red-50">
                          <AlertCircle className="h-4 w-4" />
                          Reject Application
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="px-6 py-4 border-t border-gray-200 bg-gray-50">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-sm text-gray-600">
            Showing{" "}
            <span className="font-medium">{filteredApplications.length}</span>{" "}
            of <span className="font-medium">{applications.length}</span>{" "}
            applications across{" "}
            <span className="font-medium">
              {
                Array.from(
                  new Set(filteredApplications.map((app) => app.batchNo))
                ).length
              }
            </span>{" "}
            batches
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled
              className="border-gray-300 hover:bg-gray-100"
            >
              Previous
            </Button>
            <div className="flex items-center gap-1">
              {[1, 2, 3].map((page) => (
                <Button
                  key={page}
                  variant={page === 1 ? "default" : "outline"}
                  size="sm"
                  className={`min-w-8 h-8 transition-colors ${
                    page === 1
                      ? "bg-blue-600 hover:bg-blue-700 text-white"
                      : "border-gray-300 hover:bg-gray-100"
                  }`}
                >
                  {page}
                </Button>
              ))}
            </div>
            <Button
              variant="outline"
              size="sm"
              className="border-gray-300 hover:bg-gray-100"
            >
              Next
            </Button>
          </div>
        </div>
      </div>

      {filteredApplications.length === 0 && (
        <div className="py-16 text-center">
          <div className="mx-auto w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mb-4">
            <Search className="h-12 w-12 text-gray-400" />
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            No applications found
          </h3>
          <p className="text-gray-600 max-w-md mx-auto mb-6">
            Try adjusting your search or filter criteria to find what you're
            looking for.
          </p>
        </div>
      )}
    </div>
  );
}
