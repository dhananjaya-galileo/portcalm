import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Download, MoreVertical, RefreshCw } from "lucide-react";

interface DashboardHeaderProps {
  onRefresh?: () => void;
  onExport?: () => void;
  lastUpdated?: string;
}

export default function DashboardHeader({
  onRefresh,
  onExport,
  lastUpdated,
}: DashboardHeaderProps) {
  return (
    <div>
      <div className="px-6 py-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          {/* LEFT */}
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
              Division Head{" "}
              <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                Dashboard
              </span>
            </h1>
            <p className="text-sm sm:text-base text-gray-600 mt-1">
              Manage and review candidate applications easily
              {lastUpdated && (
                <span className="block mt-1 text-xs text-gray-500">
                  Last updated: {lastUpdated}
                </span>
              )}
            </p>
          </div>

          {/* RIGHT */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Refresh */}
            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              className="gap-2 border-gray-300 cursor-pointer bg-white/60 hover:bg-gray-50 shadow-sm hover:shadow-md transition-all"
            >
              <RefreshCw className="h-4 w-4" />
              <span className="hidden sm:inline">Refresh</span>
            </Button>

            {/* Export */}
            {/* <Button
              variant="outline"
              size="sm"
              onClick={onExport}
              className="gap-2 border-gray-300 bg-white/60 hover:bg-gray-50 shadow-sm hover:shadow-md transition-all"
            >
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">Export</span>
            </Button> */}

            {/* Actions */}
            {/* <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  className="gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md hover:shadow-lg transition-all"
                >
                  <MoreVertical className="h-4 w-4" />
                  <span className="hidden sm:inline">Actions</span>
                </Button>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                className="w-48 rounded-xl border border-gray-200 shadow-xl"
              >
                <DropdownMenuItem className="cursor-pointer">
                  View Reports
                </DropdownMenuItem>
                <DropdownMenuItem className="cursor-pointer">
                  Manage Team
                </DropdownMenuItem>
                <DropdownMenuSeparator className="bg-gray-200" />
                <DropdownMenuItem className="cursor-pointer">
                  Settings
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu> */}
          </div>
        </div>
      </div>
    </div>
  );
}
