"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, FileCheck } from "lucide-react";
import Link from "next/link";

/**
 * Visa Team role dashboard at /visa. Links only to 4-role routes: applications, reviewer.
 */
export default function VisaTeamView() {
  const links = [
    { href: "/visa/applications", label: "Applications", icon: FileText },
    { href: "/visa/reviewer", label: "Review Queue", icon: FileCheck },
  ];

  return (
    <div className="p-6 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Visa Team</CardTitle>
          <p className="text-sm text-muted-foreground">
            Use the sidebar or links below. Dashboard stats load from API at
            /visa.
          </p>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-4">
          {links.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex items-center gap-2 rounded-lg border px-4 py-3 hover:bg-gray-50"
            >
              <Icon className="h-5 w-5" />
              {label}
            </Link>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
