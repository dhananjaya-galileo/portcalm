"use client";

import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { 
  FileCheck, 
  ClipboardClock, 
  GraduationCap, 
  ChevronRight,
  Activity
} from "lucide-react";

export type SupervisorActivityItem = {
  id: string;
  type: "REVIEW" | "PIP" | "CONFIRMATION";
  title: string;
  action: string;
  employeeName: string;
  date: string;
};

type Props = {
  items: SupervisorActivityItem[];
};

const ICONS = {
  REVIEW: FileCheck,
  PIP: ClipboardClock,
  CONFIRMATION: GraduationCap,
};

const COLORS = {
  REVIEW: "bg-violet-100 text-violet-600",
  PIP: "bg-amber-100 text-amber-600",
  CONFIRMATION: "bg-emerald-100 text-emerald-600",
};

export default function SupervisorRecentActivity({ items }: Props) {
  const router = useRouter();

  const handleItemClick = (type: string) => {
    switch (type) {
      case "REVIEW":
        router.push("/employee/supervisor/reviews");
        break;
      case "PIP":
        router.push("/employee/supervisor/pips");
        break;
      case "CONFIRMATION":
        router.push("/employee/supervisor/confirmations");
        break;
      default:
        break;
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 h-full">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
          <Activity className="h-5 w-5 text-emerald-600" />
          Recent Activities
        </h2>
        <div className="flex items-center gap-3">
          {items.length > 0 && (
            <span className="text-xs font-medium px-2.5 py-0.5 bg-gray-100 text-gray-600 rounded-full">
              Last {items.length} updates
            </span>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {items.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-sm text-gray-500">No recent activities found</p>
          </div>
        ) : (
          items.map((item) => {
            const Icon = ICONS[item.type] || Activity;
            const colorClass = COLORS[item.type] || "bg-gray-100 text-gray-600";
            
            return (
              <div
                key={`${item.type}-${item.id}`}
                onClick={() => handleItemClick(item.type)}
                className="group flex items-center gap-4 p-3 rounded-xl border border-transparent hover:border-gray-100 hover:bg-gray-50 transition-all cursor-pointer"
              >
                <div className={`p-2.5 rounded-lg ${colorClass} shrink-0`}>
                  <Icon className="h-5 w-5" />
                </div>
                
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-gray-900 truncate">
                      {item.employeeName}
                    </p>
                    <span className="text-[10px] text-gray-400 shrink-0">
                      {formatDistanceToNow(new Date(item.date), { addSuffix: true })}
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs text-gray-500">
                      {item.title}
                    </span>
                    <span className="text-gray-300 text-xs">•</span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                      item.action === "APPROVED" || item.action === "SUCCESS" 
                        ? "bg-emerald-50 text-emerald-600"
                        : "bg-blue-50 text-blue-600"
                    }`}>
                      {item.action.replace(/_/g, " ")}
                    </span>
                  </div>
                </div>
                
                <ChevronRight className="h-4 w-4 text-gray-300 group-hover:text-gray-400" />
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
