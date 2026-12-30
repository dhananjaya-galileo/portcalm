"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useApplicationStore } from "@/store/visa/applicationStore";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Edit, History } from "lucide-react";
import { CurrentVisaDetails } from "@/components/modules/visa/visa-team-head/update-details/CurrentVisaDetails";
import { UpdateVisaForm } from "@/components/modules/visa/visa-team-head/update-details/UpdateVisaForm";
import { UpdateHistoryLog } from "@/components/modules/visa/visa-team-head/update-details/UpdateHistoryLog";

export default function UpdateVisaDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { applications } = useApplicationStore();
  const [isEditing, setIsEditing] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const application = applications.find((app) => app.id === id);

  if (!application) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-700 mb-4">
            Application not found
          </h2>
          <Button onClick={() => router.push("/visa/applications")}>
            Back to Applications
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6 bg-gray-50">
      <div className=" mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push("/visa/applications")}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Update Visa Details
              </h1>
              <p className="text-gray-600">
                ID: {application.id} • Applicant: {application.name}
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowHistory(!showHistory)}
              className="gap-2"
            >
              <History className="h-4 w-4" />
              {showHistory ? "Hide History" : "Show History"}
            </Button>
            <Button
              variant={isEditing ? "outline" : "default"}
              size="sm"
              onClick={() => setIsEditing(!isEditing)}
              className="gap-2"
            >
              <Edit className="h-4 w-4" />
              {isEditing ? "Cancel Edit" : "Edit Details"}
            </Button>
          </div>
        </div>

        {/* Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {isEditing ? (
              <UpdateVisaForm
                applicationId={application.id}
                onCancel={() => setIsEditing(false)}
              />
            ) : (
              <CurrentVisaDetails applicationId={application.id} />
            )}

            {showHistory && <UpdateHistoryLog applicationId={application.id} />}
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow-sm border p-6">
              <h3 className="text-lg font-semibold mb-4">Quick Actions</h3>
              <div className="space-y-3">
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => setIsEditing(true)}
                >
                  Update Details
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => setShowHistory(true)}
                >
                  View History
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() =>
                    router.push(`/visa/team/total/${application.id}`)
                  }
                >
                  View Full Profile
                </Button>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow-sm border p-6">
              <h3 className="text-lg font-semibold mb-4">Summary</h3>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-600">Batch</span>
                  <span className="font-medium">{application.batchNo}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Serial No.</span>
                  <span className="font-medium">{application.slNo}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Submitted</span>
                  <span className="font-medium">
                    {new Date(application.submittedDate).toLocaleDateString()}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
