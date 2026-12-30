import { AppSidebar } from "@/components/layout/app-sidebar";
import { DashboardAuthGuard } from "@/components/layout/DashboardAuthGuard";
import { Header } from "@/components/layout/header";
import { LogoutOverlay } from "@/components/layout/LogoutOverlay";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import React from "react";

type Props = {
  children: React.ReactNode;
};

export default function DashboardLayout({ children }: Props) {
  return (
    <SidebarProvider>
      <DashboardAuthGuard />
      <LogoutOverlay />
      <AppSidebar />

      {/* CONTENT AREA — min-w-0 overflow-hidden so content cannot overlap sidebar */}
      <SidebarInset className="flex min-h-screen min-w-0 flex-1 flex-col overflow-hidden">
        {/* HEADER — FIXED AREA */}
        <Header />

        {/* PAGE CONTENT — min-h-0 min-w-0 so flex child shrinks; overflow prevents overlap with sidebar */}
        <main className="flex-1 min-h-0 min-w-0 overflow-x-hidden overflow-y-auto bg-gray-50 p-6">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
