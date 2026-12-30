"use client";

import { useRouter } from "next/navigation";
import { BarChart3 } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DashboardStats } from "@/types/division-head";

export default function ApplicationStats({ stats }: { stats: DashboardStats }) {
  const router = useRouter();

  const statItems = [
    {
      label: "Pending Review",
      value: stats.pending,
      color: "bg-amber-50 text-amber-700 border-amber-200",
      href: "/division-head?filter=pending",
    },
    {
      label: "Approved",
      value: stats.approved,
      color: "bg-emerald-50 text-emerald-700 border-emerald-200",
      href: "/division-head?filter=approved",
    },
    {
      label: "Reverted",
      value: stats.reverted,
      color: "bg-rose-50 text-rose-700 border-rose-200",
      href: "/division-head?filter=reverted",
    },
    {
      label: "Onboarding",
      value: stats.inOnboarding,
      color: "bg-violet-50 text-violet-700 border-violet-200",
      href: "/division-head?filter=onboarding",
    },
  ];

  return (
    <Card className="border border-gray-200 shadow-lg">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Application Stats
          </CardTitle>

          <Badge variant="outline" className="border-gray-300">
            Total: {stats.total}
          </Badge>
        </div>
      </CardHeader>

      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {statItems.map((item) => {
            const percentage =
              stats.total > 0
                ? Math.round((item.value / stats.total) * 100)
                : 0;

            return (
              <div
                key={item.label}
                onClick={() => router.push(item.href)}
                className="p-4 rounded-lg border border-gray-200 cursor-pointer hover:border-gray-300 hover:bg-gray-50 transition-all duration-200 cursor-pointer"
              >
                <div className="flex flex-col items-center gap-2">
                  <span className="text-sm font-medium text-gray-600 text-center">
                    {item.label}
                  </span>

                  <Badge
                    variant="outline"
                    className={`text-lg font-bold px-4 py-1.5 ${item.color}`}
                  >
                    {item.value}
                  </Badge>

                  <span className="text-xs text-gray-500">
                    {percentage}% of total
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
