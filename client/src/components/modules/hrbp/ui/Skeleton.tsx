import { cn } from "@/lib/utils";

interface SkeletonProps {
  className?: string;
  variant?: "default" | "card" | "text" | "circle" | "table";
  rows?: number;
  animated?: boolean;
}

export default function Skeleton({
  className,
  variant = "default",
  rows = 3,
  animated = true,
}: SkeletonProps) {
  const baseClasses = cn(
    "bg-gray-200 rounded-md",
    animated && "animate-pulse"
  );

  if (variant === "card") {
    return (
      <div className="space-y-4 p-4">
        <div className={cn("h-8 w-1/3", baseClasses, className)} />
        <div className="space-y-3">
          <div className={cn("h-4 w-full", baseClasses)} />
          <div className={cn("h-4 w-5/6", baseClasses)} />
          <div className={cn("h-4 w-4/6", baseClasses)} />
        </div>
      </div>
    );
  }

  if (variant === "table") {
    return (
      <div className="space-y-4">
        {/* Table Header */}
        <div className="grid grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className={cn("h-6", baseClasses)} />
          ))}
        </div>
        
        {/* Table Rows */}
        {Array.from({ length: 5 }).map((_, rowIndex) => (
          <div key={rowIndex} className="grid grid-cols-6 gap-4">
            {Array.from({ length: 6 }).map((_, colIndex) => (
              <div
                key={colIndex}
                className={cn("h-10", baseClasses, colIndex === 5 && "w-24")}
              />
            ))}
          </div>
        ))}
      </div>
    );
  }

  if (variant === "text") {
    return (
      <div className="space-y-2">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className={cn("h-4", baseClasses, className, i === rows - 1 && "w-3/4")}
          />
        ))}
      </div>
    );
  }

  if (variant === "circle") {
    return <div className={cn("rounded-full h-12 w-12", baseClasses, className)} />;
  }

  // Default: visible page block (plain <div> with only bg had zero height — looked like "no loading UI")
  return (
    <div className={cn("w-full min-h-[220px] space-y-4 p-4", className)}>
      <div className={cn("h-9 w-48 max-w-full rounded-md", baseClasses)} />
      <div className="space-y-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className={cn(
              "h-4 w-full rounded-md",
              baseClasses,
              i === rows - 1 && "w-2/3",
            )}
          />
        ))}
      </div>
      <div className={cn("h-48 w-full rounded-lg", baseClasses)} />
    </div>
  );
}

// Skeleton Table Component
export function SkeletonTable({
  columns = 6,
  rows = 5,
  showHeader = true,
  className,
}: {
  columns?: number;
  rows?: number;
  showHeader?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("space-y-4", className)}>
      {/* Table Header */}
      {showHeader && (
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
          {Array.from({ length: columns }).map((_, i) => (
            <div key={`header-${i}`} className={cn("h-6 bg-gray-200 rounded animate-pulse")} />
          ))}
        </div>
      )}
      
      {/* Table Rows */}
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div
          key={rowIndex}
          className="grid gap-4"
          style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}
        >
          {Array.from({ length: columns }).map((_, colIndex) => (
            <div
              key={`row-${rowIndex}-col-${colIndex}`}
              className={cn(
                "h-10 bg-gray-200 rounded animate-pulse",
                colIndex === columns - 1 && "w-24"
              )}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

// Skeleton Card Component
export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn("bg-white border border-gray-200 rounded-xl shadow-sm p-6", className)}>
      <div className="space-y-4">
        <div className="h-6 w-1/3 bg-gray-200 rounded animate-pulse" />
        <div className="space-y-3">
          <div className="h-4 w-full bg-gray-200 rounded animate-pulse" />
          <div className="h-4 w-5/6 bg-gray-200 rounded animate-pulse" />
          <div className="h-4 w-4/6 bg-gray-200 rounded animate-pulse" />
        </div>
      </div>
    </div>
  );
}