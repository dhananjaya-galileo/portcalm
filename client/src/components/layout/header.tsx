"use client";

import { Suspense } from "react";
import { User, LogOut, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { DynamicBreadcrumb } from "@/components/layout/DynamicBreadcrumb";
import { useAuthStore } from "../../store/auth/auth.store";
import { useRouter } from "next/navigation";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import React from "react";

export function Header() {
  const [mounted, setMounted] = React.useState(false);
  const logout = useAuthStore((state) => state.logout);
  const auth = useAuthStore((state) => state.auth);
  const router = useRouter();

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const handleLogout = () => {
    void logout();
  };

  return (
    <header className="sticky top-0 z-50 flex-shrink-0 border-b border-gray-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/60 w-full px-6 py-3 shadow-sm">
      <div className="flex items-center justify-between">
        {/* LEFT SECTION */}
        <div className="flex items-center gap-6">
          <SidebarTrigger className="cursor-pointer p-2 hover:bg-gray-100 rounded-lg transition-colors" />

          <div className="hidden lg:block">
            <div className="flex items-center gap-1 text-sm text-gray-700">
              <Suspense fallback={<span className="text-gray-400">...</span>}>
                <DynamicBreadcrumb />
              </Suspense>
            </div>
          </div>
        </div>

        {/* RIGHT SECTION */}
        <div className="flex items-center gap-3">
          {/* Notifications - Using the new component */}
          {mounted && <NotificationDropdown />}

          {/* User Profile */}
          {mounted && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="flex items-center gap-3 h-auto py-2 px-2.5 rounded-lg hover:bg-gray-100"
                >
                  <Avatar className="h-8 w-8 border-2 border-white shadow-sm">
                    <div className="h-full w-full rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center">
                      <AvatarFallback className="bg-transparent">
                        <User className="h-4 w-4 text-white" />
                      </AvatarFallback>
                    </div>
                  </Avatar>

                  <div className="hidden md:block text-left">
                    <div className="text-sm font-medium text-gray-900">
                      {auth?.user?.name || "User"}
                    </div>
                    <div className="text-xs text-gray-500 ">
                      {auth?.user?.email || "email"}
                    </div>
                  </div>
                </Button>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                className="w-64 overflow-hidden rounded-xl border border-gray-200 p-0 shadow-lg"
              >
                <div className="px-4 py-3 bg-gradient-to-r from-gray-50 to-slate-50 border-b border-gray-100">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-10 w-10 border-2 border-white shadow-sm">
                      <div className="h-full w-full rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center">
                        <AvatarFallback className="bg-transparent">
                          <User className="h-5 w-5 text-white" />
                        </AvatarFallback>
                      </div>
                    </Avatar>

                    <div>
                      <div className="font-semibold text-gray-900">
                        {auth?.user?.name || "User"}
                      </div>
                      <div className="text-sm text-gray-500 ">
                        {auth?.user?.email || "email"}
                      </div>
                    </div>
                  </div>
                </div>

                <DropdownMenuSeparator />

                <DropdownMenuItem
                  className="flex items-center gap-3 py-3 cursor-pointer hover:bg-gray-50 rounded"
                  onClick={() => router.push("/profile")}
                >
                  <User className="h-4 w-4 text-gray-500" />
                  <div>
                    <div className="font-medium">Profile</div>
                    <div className="text-xs text-gray-500">View your profile</div>
                  </div>
                </DropdownMenuItem>

                <DropdownMenuItem className="flex items-center gap-3 py-3 cursor-pointer hover:bg-gray-50 rounded">
                  <Settings className="h-4 w-4 text-gray-500" />
                  <div>
                    <div className="font-medium">Settings</div>
                    <div className="text-xs text-gray-500">
                      Manage preferences
                    </div>
                  </div>
                </DropdownMenuItem>

                <DropdownMenuSeparator />

                <DropdownMenuItem
                  className="flex items-center gap-3 py-3 cursor-pointer hover:bg-red-50 text-red-600 rounded"
                  onClick={handleLogout}
                >
                  <LogOut className="h-4 w-4" />
                  <div>
                    <div className="font-medium">Logout</div>
                    <div className="text-xs text-red-400">
                      Sign out of your account
                    </div>
                  </div>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {/* Mobile Breadcrumb */}
      <div className="md:hidden mt-3">
        <Suspense fallback={<span className="text-gray-400">...</span>}>
          <DynamicBreadcrumb />
        </Suspense>
      </div>
    </header>
  );
}
