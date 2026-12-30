"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Calendar } from "lucide-react";

export default function EmployeeLeavePage() {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Leave Management</h1>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            Leave Requests
          </CardTitle>
          <p className="text-sm text-slate-500">
            Request and track your leave applications
          </p>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-slate-600">
            Leave management will be available once the feature is connected to
            the backend.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
