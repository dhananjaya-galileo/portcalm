// components/ui/stats-cards.tsx
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  TrendingUp, 
  TrendingDown, 
  CheckCircle, 
  Clock, 
  RefreshCw, 
  Users,
  ChevronRight,
  BarChart3
} from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";

interface StatsCardProps {
  title: string;
  count: number;
  type: "all" | "pending" | "approved" | "reverted";
  trend?: number;
  isLoading?: boolean;
  href: string;
  description?: string;
}

export function StatsCard({ 
  title, 
  count, 
  type, 
  trend = 0, 
  isLoading = false,
  href,
  description
}: StatsCardProps) {
  const config = {
    all: {
      icon: Users,
      gradient: "bg-gradient-to-r from-blue-500 to-blue-600",
      iconBg: "bg-blue-100",
      iconColor: "text-blue-600",
      textColor: "text-blue-700",
      hoverGradient: "hover:from-blue-600 hover:to-blue-700",
    },
    pending: {
      icon: Clock,
      gradient: "bg-gradient-to-r from-amber-500 to-amber-600",
      iconBg: "bg-amber-100",
      iconColor: "text-amber-600",
      textColor: "text-amber-700",
      hoverGradient: "hover:from-amber-600 hover:to-amber-700",
    },
    approved: {
      icon: CheckCircle,
      gradient: "bg-gradient-to-r from-emerald-500 to-emerald-600",
      iconBg: "bg-emerald-100",
      iconColor: "text-emerald-600",
      textColor: "text-emerald-700",
      hoverGradient: "hover:from-emerald-600 hover:to-emerald-700",
    },
    reverted: {
      icon: RefreshCw,
      gradient: "bg-gradient-to-r from-rose-500 to-rose-600",
      iconBg: "bg-rose-100",
      iconColor: "text-rose-600",
      textColor: "text-rose-700",
      hoverGradient: "hover:from-rose-600 hover:to-rose-700",
    },
  };

  const { icon: Icon, gradient, iconBg, iconColor, textColor, hoverGradient } = config[type];
  const isPositive = trend > 0;
  const isNegative = trend < 0;

  return (
    <Link href={href} className="no-underline">
      <Card 
        className={cn(
          "relative overflow-hidden transition-all duration-300 cursor-pointer",
          "hover:shadow-xl transform hover:-translate-y-1",
          "border-0 shadow-md",
          "group"
        )}
      >
        {/* Gradient overlay on hover */}
        <div className={cn(
          "absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300",
          gradient,
          hoverGradient
        )} />
        
        {/* Content */}
        <div className="relative z-10 bg-white group-hover:bg-transparent transition-colors duration-300">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className={cn("text-sm font-medium uppercase tracking-wider", textColor)}>
              {title}
            </CardTitle>
            <div className={cn("p-2 rounded-lg", iconBg)}>
              <Icon className={cn("h-5 w-5", iconColor)} />
            </div>
          </CardHeader>
          
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">
                <div className="h-8 w-24 bg-gray-200 rounded animate-pulse" />
                <div className="h-4 w-16 bg-gray-200 rounded animate-pulse" />
              </div>
            ) : (
              <>
                <div className="text-3xl font-bold text-gray-900 group-hover:text-white transition-colors">
                  {count.toLocaleString()}
                </div>
                
                {description && (
                  <p className="text-sm text-gray-500 mt-1 group-hover:text-white/80">
                    {description}
                  </p>
                )}
                
                {trend !== 0 && (
                  <div className="flex items-center gap-2 mt-3">
                    <div className={cn(
                      "flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold",
                      isPositive ? "bg-emerald-100 text-emerald-700 group-hover:bg-white/20 group-hover:text-white" : 
                      isNegative ? "bg-rose-100 text-rose-700 group-hover:bg-white/20 group-hover:text-white" : 
                      "bg-gray-100 text-gray-700 group-hover:bg-white/20 group-hover:text-white"
                    )}>
                      {isPositive ? (
                        <TrendingUp className="h-3 w-3" />
                      ) : isNegative ? (
                        <TrendingDown className="h-3 w-3" />
                      ) : null}
                      <span>{trend > 0 ? "+" : ""}{trend}%</span>
                    </div>
                    <span className="text-xs text-gray-500 group-hover:text-white/70">
                      from last month
                    </span>
                  </div>
                )}
                
                {/* View link */}
                <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-100 group-hover:border-white/30">
                  <span className="text-xs text-gray-500 group-hover:text-white/70">
                    View details
                  </span>
                  <ChevronRight className="h-4 w-4 text-gray-400 group-hover:text-white" />
                </div>
              </>
            )}
          </CardContent>
        </div>
      </Card>
    </Link>
  );
}

// Stats Dashboard Component
interface DashboardStatsProps {
  stats: {
    all: number;
    pending: number;
    approved: number;
    reverted: number;
  };
  isLoading?: boolean;
  basePath?: string;
  trends?: {
    all?: number;
    pending?: number;
    approved?: number;
    reverted?: number;
  };
}

export function DashboardStats({
  stats,
  isLoading = false,
  basePath = "/candidates",
  trends = {},
}: DashboardStatsProps) {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Candidate Overview</h2>
          <p className="text-gray-600">Click on any card to view detailed list</p>
        </div>
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <BarChart3 className="h-4 w-4" />
          <span>Live Statistics</span>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatsCard
          title="Total Candidates"
          count={stats.all}
          type="all"
          trend={trends.all}
          isLoading={isLoading}
          href={basePath}
          description="All candidates in system"
        />
        
        <StatsCard
          title="Pending Review"
          count={stats.pending}
          type="pending"
          trend={trends.pending}
          isLoading={isLoading}
          href={`${basePath}/pending`}
          description="Awaiting review"
        />
        
        <StatsCard
          title="Approved"
          count={stats.approved}
          type="approved"
          trend={trends.approved}
          isLoading={isLoading}
          href={`${basePath}/approved`}
          description="Successfully approved"
        />
        
        <StatsCard
          title="Reverted"
          count={stats.reverted}
          type="reverted"
          trend={trends.reverted}
          isLoading={isLoading}
          href={`${basePath}/reverted`}
          description="Returned for corrections"
        />
      </div>
    </div>
  );
}