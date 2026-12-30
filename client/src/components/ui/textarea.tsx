import * as React from "react";
import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "border border-gray-300 placeholder:text-muted-foreground bg-transparent flex field-sizing-content min-h-16 w-full rounded-md px-3 py-2 text-base shadow-xs outline-none transition-[color,box-shadow] md:text-sm",
        "focus-visible:border-gray-400 focus-visible:ring-1 focus-visible:ring-gray-200",
        "dark:border-gray-600 dark:focus-visible:border-gray-500 dark:focus-visible:ring-gray-700",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
