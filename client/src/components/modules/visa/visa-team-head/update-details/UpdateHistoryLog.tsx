"use client";

import { Badge } from "@/components/ui/badge";
import { Clock, User, MessageSquare } from "lucide-react";

interface HistoryLogProps {
  applicationId: string;
}

export function UpdateHistoryLog({ applicationId }: HistoryLogProps) {
  // TODO: Load history from API using applicationId when available
  const history: {
    id: number;
    action: string;
    from: string;
    to: string;
    user: string;
    timestamp: string;
    comment: string;
  }[] = [];

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border p-6">
      <h3 className="text-lg font-semibold mb-4">Update History</h3>

      <div className="space-y-4">
        {history.map((item) => (
          <div
            key={item.id}
            className="border-l-2 border-blue-200 pl-4 pb-4 last:pb-0"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs">
                    {item.action}
                  </Badge>
                  <span className="text-sm text-gray-600">
                    {item.from && `${item.from} → ${item.to}`}
                  </span>
                </div>

                <div className="flex items-center gap-2 mt-1 text-sm text-gray-500">
                  <User className="h-3 w-3" />
                  <span>By {item.user}</span>
                  <Clock className="h-3 w-3 ml-2" />
                  <span>{formatDate(item.timestamp)}</span>
                </div>

                {item.comment && (
                  <div className="flex items-start gap-2 mt-2 text-sm">
                    <MessageSquare className="h-3 w-3 text-gray-400 mt-0.5" />
                    <p className="text-gray-600">{item.comment}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}

        {history.length === 0 && (
          <p className="text-gray-500 text-center py-6">
            No update history available. History will appear when loaded from
            the API.
          </p>
        )}
      </div>
    </div>
  );
}
