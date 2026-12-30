"use client";

import { useApplicationStore } from "@/store/visa/applicationStore";
import { Badge } from "@/components/ui/badge";
import {
  Calendar,
  Clock,
  User,
  FileText,
  Globe,
  Briefcase,
} from "lucide-react";

interface CurrentDetailsProps {
  applicationId: string;
}

export function CurrentVisaDetails({ applicationId }: CurrentDetailsProps) {
  const { applications } = useApplicationStore();
  const application = applications.find((app) => app.id === applicationId);

  if (!application) {
    return <div>Application not found</div>;
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Pending":
        return "bg-yellow-100 text-yellow-800";
      case "Under Review":
        return "bg-blue-100 text-blue-800";
      case "Approved":
        return "bg-green-100 text-green-800";
      case "Rejected":
        return "bg-red-100 text-red-800";
      case "On Hold":
        return "bg-purple-100 text-purple-800";
      default:
        return "bg-gray-100 text-gray-800";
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
    <div className="bg-white rounded-lg shadow-sm border p-6">
      <h3 className="text-lg font-semibold mb-4">Current Visa Details</h3>

      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <div>
              <p className="text-sm text-gray-500 mb-1">Application ID</p>
              <p className="font-medium">{application.id}</p>
            </div>

            <div>
              <p className="text-sm text-gray-500 mb-1">Applicant Name</p>
              <p className="font-medium">{application.name}</p>
            </div>

            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-gray-400" />
              <div>
                <p className="text-sm text-gray-500">Passport</p>
                <p className="font-medium">{application.passportNo}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-gray-400" />
              <div>
                <p className="text-sm text-gray-500">Nationality</p>
                <p className="font-medium">{application.nationality}</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500 mb-1">Status</p>
                <Badge className={getStatusColor(application.status)}>
                  {application.status}
                </Badge>
              </div>
              <div>
                <p className="text-sm text-gray-500 mb-1">Priority</p>
                <div className="flex items-center gap-2">
                  <div
                    className={`w-2 h-2 rounded-full ${getPriorityColor(
                      application.priority
                    )}`}
                  />
                  <span className="font-medium">{application.priority}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-gray-400" />
              <div>
                <p className="text-sm text-gray-500">Visa Type</p>
                <p className="font-medium">{application.visaType}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-gray-400" />
              <div>
                <p className="text-sm text-gray-500">Duration</p>
                <p className="font-medium">{application.duration}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-gray-400" />
              <div>
                <p className="text-sm text-gray-500">Assigned To</p>
                <p className="font-medium">{application.assignedTo}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-gray-400" />
            <div>
              <p className="text-sm text-gray-500">Processing Time</p>
              <p className="font-medium">{application.processingTime} days</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
