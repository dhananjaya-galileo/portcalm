"use client";

import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface HrStatCardProps {
  title: string;
  description: string;
  value: string;
  icon: LucideIcon;
  highlight?: boolean;
  onClick?: () => void;
  clickable?: boolean;
}

export function HrStatCard({
  title,
  description,
  value,
  icon: Icon,
  highlight = false,
  onClick,
  clickable = false,
}: HrStatCardProps) {
  const cardClasses = cn(
    "bg-white border border-gray-200 rounded-xl shadow-sm p-5 transition-all duration-200",
    highlight && "border-blue-300 bg-gradient-to-br from-blue-50 to-white",
    clickable && "cursor-pointer hover:shadow-md hover:border-blue-300 hover:translate-y-[-2px]",
    onClick && "cursor-pointer"
  );

  const handleClick = () => {
    if (onClick) {
      onClick();
    }
  };

  return (
    <div className={cardClasses} onClick={handleClick}>
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <p className="text-sm font-medium text-gray-600">{title}</p>
          <p className="text-2xl font-bold text-gray-900">{value}</p>
          <p className="text-xs text-gray-500">{description}</p>
        </div>
        <div
          className={cn(
            "p-3 rounded-lg",
            highlight
              ? "bg-gradient-to-br from-blue-500 to-blue-600 text-white"
              : "bg-gray-50 text-gray-600"
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {clickable && (
        <div className="mt-4 pt-3 border-t border-gray-100">
          <p className="text-xs text-blue-600 font-medium flex items-center gap-1">
            Click to view details
            <svg className="w-3 h-3 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </p>
        </div>
      )}
    </div>
  );
}