"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Bell } from "lucide-react";

export default function EmployeeNotificationsPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Notifications</h1>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5" />
            Notifications
          </CardTitle>
          <p className="text-sm text-slate-500">
            Stay updated with important alerts and messages
          </p>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-slate-600">
            Your notifications will appear here once the feature is connected to
            the backend.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
