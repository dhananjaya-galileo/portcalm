"use client";

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AnalyticsReportsTab from "./AnalyticsReportsTab";
import MonthlyReportTab from "./MonthlyReportTab";
import ScheduledReportsTab from "./ScheduledReportsTab";
import { BarChart3, CalendarClock, CalendarDays, LineChart } from "lucide-react";

export default function AdminReportsModule() {
  const [activeTab, setActiveTab] = useState("analytics");

  return (
    <div className="min-h-full bg-gradient-to-b from-slate-50 to-white">
      <div className="border-b border-slate-200 bg-white">
        <div className="max-w-[1440px] mx-auto px-6 py-5">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-200">
              <LineChart size={24} />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                System Analytics & Reports
              </h1>
              <p className="text-slate-500 mt-0.5 text-sm">
                User and employee insights with automated email delivery
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-[1440px] mx-auto px-6 py-6">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-6 bg-slate-100 p-1 h-auto">
            <TabsTrigger
              value="analytics"
              className="gap-2 px-5 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <BarChart3 size={16} />
              Analytics Reports
            </TabsTrigger>
            <TabsTrigger
              value="monthly"
              className="gap-2 px-5 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <CalendarDays size={16} />
              Monthly Report
            </TabsTrigger>
            {/* <TabsTrigger
              value="scheduled"
              className="gap-2 px-5 py-2.5 data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <CalendarClock size={16} />
              Scheduled Reports
            </TabsTrigger> */}
          </TabsList>

          <TabsContent value="analytics" className="mt-0">
            <AnalyticsReportsTab />
          </TabsContent>

          <TabsContent value="monthly" className="mt-0">
            <MonthlyReportTab />
          </TabsContent>

          <TabsContent value="scheduled" className="mt-0">
            <ScheduledReportsTab />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
