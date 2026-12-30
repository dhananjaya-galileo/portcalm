import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = {
  title: string;
  subtitle: string;
  lastUpdated?: string;
  onRefresh?: () => void;
};

export default function DashboardHeader({
  title,
  subtitle,
  lastUpdated,
  onRefresh,
}: Props) {
  return (
    <div className="mb-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">{title}</h1>
          <p className="text-gray-600 mt-2">{subtitle}</p>
        </div>

        <div className="flex items-center gap-3">
          {lastUpdated != null && (
            <div className="text-sm text-gray-500 bg-white px-4 py-2 rounded-lg border border-gray-200">
              Last updated: {lastUpdated}
            </div>
          )}
          {onRefresh && (
            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              className="gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
