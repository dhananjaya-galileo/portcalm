"use client";

import { useState } from "react";
import { useApplicationStore } from "@/store/visa/applicationStore";
import type { VisaApplication } from "@/types/visa";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Save, X, FileEdit } from "lucide-react";

interface UpdateFormProps {
  applicationId: string;
  onCancel: () => void;
}

export function UpdateVisaForm({ applicationId, onCancel }: UpdateFormProps) {
  const { applications, setApplications, setSelectedApplication } =
    useApplicationStore();

  const updateApplication = (updatedApp: VisaApplication) => {
    const updatedApplications = applications.map((app) =>
      app.id === applicationId ? updatedApp : app
    );
    setApplications(updatedApplications);
    setSelectedApplication(updatedApp);
  };

  const application = applications.find((app) => app.id === applicationId);

  const [formData, setFormData] = useState({
    visaType: application?.visaType || "",
    duration: application?.duration || "",
    status: application?.status || "",
    priority: application?.priority || "",
    assignedTo: application?.assignedTo || "",
  });

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!application) return;

    const updatedApp: VisaApplication = {
      ...application,
      ...formData,
      status: formData.status as VisaApplication["status"],
      priority: formData.priority as VisaApplication["priority"],
    };

    updateApplication(updatedApp);
    toast.success("Visa details updated successfully!");
    onCancel();
  };

  if (!application) {
    return (
      <div className="bg-white rounded-xl border p-6 text-center">
        <div className="w-12 h-12 mx-auto mb-3 bg-gray-100 rounded-full flex items-center justify-center">
          <X className="h-6 w-6 text-gray-400" />
        </div>
        <p className="text-gray-600">Application not found</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="bg-gradient-to-r from-blue-50 to-white border-b border-blue-100 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
            <FileEdit className="h-5 w-5 text-blue-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              Update Visa Details
            </h3>
            <p className="text-sm text-gray-600">ID: {application.id}</p>
          </div>
        </div>
      </div>

      <div className="p-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-5">
              <div className="space-y-2.5">
                <Label className="text-sm font-medium text-gray-700">
                  Visa Type
                </Label>
                <Select
                  value={formData.visaType}
                  onValueChange={(value) => handleChange("visaType", value)}
                >
                  <SelectTrigger className="border-gray-300 focus:border-blue-500 focus:ring-blue-500 h-11">
                    <SelectValue placeholder="Select visa type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Landing Endorsement">
                      Landing Endorsement
                    </SelectItem>
                    <SelectItem value="POEA">POEA</SelectItem>
                    <SelectItem value="Entry Visa">Entry Visa</SelectItem>
                    <SelectItem value="Student Visa">Student Visa</SelectItem>
                    <SelectItem value="Tourist Visa">Tourist Visa</SelectItem>
                    <SelectItem value="Work Visa">Work Visa</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2.5">
                <Label className="text-sm font-medium text-gray-700">
                  Duration
                </Label>
                <Select
                  value={formData.duration}
                  onValueChange={(value) => handleChange("duration", value)}
                >
                  <SelectTrigger className="border-gray-300 focus:border-blue-500 focus:ring-blue-500 h-11">
                    <SelectValue placeholder="Select duration" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1 Month">1 Month</SelectItem>
                    <SelectItem value="3 Months">3 Months</SelectItem>
                    <SelectItem value="6 Months">6 Months</SelectItem>
                    <SelectItem value="1 Year">1 Year</SelectItem>
                    <SelectItem value="2 Years">2 Years</SelectItem>
                    <SelectItem value="5 Years">5 Years</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2.5">
                <Label className="text-sm font-medium text-gray-700">
                  Assigned To
                </Label>
                <Input
                  value={formData.assignedTo}
                  onChange={(e) => handleChange("assignedTo", e.target.value)}
                  placeholder="Enter officer name"
                  className="border-gray-300 focus:border-blue-500 focus:ring-blue-500 h-11"
                />
              </div>
            </div>

            <div className="space-y-5">
              <div className="space-y-2.5">
                <Label className="text-sm font-medium text-gray-700">
                  Status
                </Label>
                <Select
                  value={formData.status}
                  onValueChange={(value) => handleChange("status", value)}
                >
                  <SelectTrigger className="border-gray-300 focus:border-blue-500 focus:ring-blue-500 h-11">
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="Under Review">Under Review</SelectItem>
                    <SelectItem value="Approved">Approved</SelectItem>
                    <SelectItem value="Rejected">Rejected</SelectItem>
                    <SelectItem value="On Hold">On Hold</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2.5">
                <Label className="text-sm font-medium text-gray-700">
                  Priority
                </Label>
                <Select
                  value={formData.priority}
                  onValueChange={(value) => handleChange("priority", value)}
                >
                  <SelectTrigger className="border-gray-300 focus:border-blue-500 focus:ring-blue-500 h-11">
                    <SelectValue placeholder="Select priority" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Low">Low</SelectItem>
                    <SelectItem value="Medium">Medium</SelectItem>
                    <SelectItem value="High">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="pt-2">
                <p className="text-xs text-gray-500 mb-2">Current Status</p>
                <div className="flex items-center gap-3 bg-gray-50 rounded-lg p-3 border">
                  <div
                    className={`w-3 h-3 rounded-full ${
                      application.status === "Approved"
                        ? "bg-green-500"
                        : application.status === "Rejected"
                        ? "bg-red-500"
                        : application.status === "Under Review"
                        ? "bg-blue-500"
                        : application.status === "Pending"
                        ? "bg-yellow-500"
                        : "bg-gray-500"
                    }`}
                  />
                  <span className="font-medium">{application.status}</span>
                  <span className="text-sm text-gray-500 ml-auto">
                    Priority: {application.priority}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-6 border-t border-gray-100">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              className="gap-2 border-gray-300 hover:bg-gray-50 h-11 px-6"
            >
              <X className="h-4 w-4" />
              Cancel
            </Button>
            <Button
              type="submit"
              className="gap-2 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 shadow-sm h-11 px-6"
            >
              <Save className="h-4 w-4" />
              Save Changes
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
