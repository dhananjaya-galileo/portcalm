"use client";

import type React from "react";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";

import { Role } from "@/constants/roles";
import { getRedirectPath, roleRedirectMap } from "@/lib/auth/role-redirect";
import { userLogin, fetchAuthMe } from "@/api/auth";
import { useAuthStore } from "@/store/auth/auth.store";
import { isAuthStoreRehydrated } from "@/store/auth/auth.store";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";

// Icons
import { Eye, EyeOff, Loader2, Mail, Lock } from "lucide-react";
import toast from "react-hot-toast";
import { ZohoLoginWarningDialog } from "@/components/auth/ZohoLoginWarningDialog";
import {
  isTurnstileEnabled,
  TurnstileWidget,
  type TurnstileWidgetHandle,
} from "@/components/auth/TurnstileWidget";
import { useDivisionZohoLoginGate } from "@/hooks/useDivisionZohoLoginGate";

type Particle = { left: string; top: string; animation: string; animationDelay: string };
const SESSION_TIMEOUT_EVENT_KEY = "session-timeout-event";
const ABS_HOURS = Number(process.env.NEXT_PUBLIC_SESSION_ABSOLUTE_TIMEOUT_HOURS || 8);
const ABS_HOURS_REMEMBER = Number(
  process.env.NEXT_PUBLIC_SESSION_ABSOLUTE_TIMEOUT_HOURS_REMEMBER_ME || 168,
);

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const turnstileRequired = isTurnstileEnabled();

  useEffect(() => {
    setParticles(
      Array.from({ length: 20 }, () => ({
        left: `${Math.random() * 100}%`,
        top: `${Math.random() * 100}%`,
        animation: `float-particle ${15 + Math.random() * 20}s infinite ease-in-out`,
        animationDelay: `${Math.random() * 5}s`,
      }))
    );
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SESSION_TIMEOUT_EVENT_KEY);
      if (!raw) return;

      const parsed = JSON.parse(raw) as { reason?: string };
      if (parsed?.reason === "SESSION_IDLE_TIMEOUT") {
        toast.error("You were logged out due to inactivity.");
      } else if (parsed?.reason === "SESSION_ABSOLUTE_TIMEOUT") {
        toast.error("Your session expired. Please log in again.");
      } else if (parsed?.reason === "SESSION_REVOKED") {
        toast.error("You were signed out because your password was changed or your session was ended. Please log in again.");
      }

      localStorage.removeItem(SESSION_TIMEOUT_EVENT_KEY);
    } catch {
      localStorage.removeItem(SESSION_TIMEOUT_EVENT_KEY);
    }
  }, []);

  const router = useRouter();
  const setAuthFromLogin = useAuthStore((s) => s.setAuthFromLogin);
  const setAuthFromMe = useAuthStore((s) => s.setAuthFromMe);
  const {
    showZohoWarning,
    gateAction,
    confirmZohoWarning,
    dismissZohoWarning,
  } = useDivisionZohoLoginGate();

  const handleTurnstileVerify = useCallback((token: string) => {
    setTurnstileToken(token);
  }, []);

  const handleTurnstileExpire = useCallback(() => {
    setTurnstileToken(null);
    turnstileRef.current?.reset();
  }, []);

  const handleTurnstileError = useCallback(() => {
    setTurnstileToken(null);
    toast.error(
      "Captcha could not verify. Check your Turnstile site key and that this domain is allowed in Cloudflare.",
    );
  }, []);

  const resetTurnstile = useCallback(() => {
    setTurnstileToken(null);
    turnstileRef.current?.reset();
  }, []);

  // If user already has a token (e.g. refreshed or navigated to /login), redirect to dashboard.
  // If their role has no valid dashboard, clear the stale session so they can re-authenticate.
  useEffect(() => {
    const checkAndRedirect = () => {
      if (!isAuthStoreRehydrated()) return false;
      const state = useAuthStore.getState();
      if (state.auth?.user && state.auth?.user?.role) {
        const dest = getRedirectPath(state.auth.user.role as Role);
        if (dest === "/unauthorized") {
          void useAuthStore.getState().logout();
          return true;
        }
        router.replace(dest);
        return true;
      }
      return false;
    };
    if (checkAndRedirect()) return;
    const id = setInterval(() => {
      if (checkAndRedirect()) clearInterval(id);
    }, 100);
    return () => clearInterval(id);
  }, [router]);

  const performLogin = async () => {
    setIsLoading(true);

    try {
      const res = await userLogin(
        email,
        password,
        rememberMe,
        turnstileToken ?? undefined,
      );

      // console.log("LOGIN RESPONSE:", res);

      if (!res?.success) {
        toast.error(res?.message || "Login failed");
        resetTurnstile();
        return;
      }

      const role = res.data.user.role as Role;
      const redirectPath = getRedirectPath(role);

      // Block login for roles with no assigned dashboard
      if (redirectPath === "/unauthorized") {
        toast.error(
          "You do not have access to any dashboard. Please contact your administrator.",
        );
        resetTurnstile();
        return;
      }

      setAuthFromLogin(res);

      // Non-sensitive cookies for middleware route-guarding (real auth is the backend's
      // own httpOnly cookie, sent automatically on every API call).
      const maxAge = Math.max(
        60,
        (rememberMe ? ABS_HOURS_REMEMBER : ABS_HOURS) * 60 * 60,
      );
      document.cookie = `role=${encodeURIComponent(role)}; path=/; max-age=${maxAge}; SameSite=Lax`;
      document.cookie = `token_exp=${res.data.tokenExpiresAt}; path=/; max-age=${maxAge}; SameSite=Lax`;

      //  CALL /ME API AFTER LOGIN
      const meRes = await fetchAuthMe();

      if (!meRes?.success) {
        toast.error("Failed to fetch user profile");
        resetTurnstile();
        return;
      }
      setAuthFromMe(meRes.data);

      toast.success("Login successful! Redirecting...");

      // console.log(`Redirecting ${role} to: ${redirectPath}`);

      // Brief delay so cookies are set before redirect
      setTimeout(() => {
        router.push(redirectPath);
      }, 50);
    } catch (err: any) {
      console.error("Login error----:", err);
      toast.error(
        err.message || "Login failed. Please check your credentials.",
      );
      resetTurnstile();
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!email || !password) {
      toast.error("Please fill in all fields");
      return;
    }

    if (turnstileRequired && !turnstileToken) {
      toast.error("Please complete the captcha verification");
      return;
    }

    void gateAction(email, () => {
      void performLogin();
    });
  };

  const handleForgotPasswordClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const targetPath = trimmedEmail
      ? `/reset-password?email=${encodeURIComponent(trimmedEmail)}`
      : "/reset-password";
    router.push(targetPath);
  };

  return (
    <>
      <div className="min-h-screen relative overflow-hidden bg-gradient-to-br from-[#0a4d8f] via-[#1565b5] to-[#0d5aa7] flex items-center justify-center p-4">
        {/* Decorative 3D blobs */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-10 left-20 w-64 h-64 bg-[#2678c7]/20 rounded-full blur-3xl animate-float" />
          <div className="absolute top-40 right-32 w-80 h-80 bg-[#4a8fd8]/15 rounded-full blur-3xl animate-float-delayed" />
          <div className="absolute bottom-20 left-1/4 w-72 h-72 bg-[#5a9fe5]/20 rounded-full blur-3xl animate-float-slow" />
          <div className="absolute bottom-40 right-20 w-96 h-96 bg-[#3d7fc4]/15 rounded-full blur-3xl animate-pulse-slow" />

          {/* Abstract blob shapes */}
          <svg
            className="absolute top-32 left-1/4 w-48 h-48 opacity-30"
            viewBox="0 0 200 200"
          >
            <path
              fill="#5a9fe5"
              d="M42.7,-56.8C54.4,-45.7,62.3,-31.4,66.8,-15.9C71.3,-0.4,72.4,16.3,66.3,30.2C60.2,44.1,46.9,55.2,32,60.8C17.1,66.4,0.6,66.5,-16.2,64.1C-33,61.7,-50.1,56.8,-61.8,45.5C-73.5,34.2,-79.8,16.6,-78.9,-0.5C-78,-17.6,-69.9,-34.2,-58.2,-45.9C-46.5,-57.6,-31.2,-64.4,-15.8,-66.3C-0.4,-68.2,15.1,-65.2,27.4,-57.4C39.7,-49.6,48.8,-37,42.7,-56.8Z"
              transform="translate(100 100)"
            />
          </svg>

          <svg
            className="absolute bottom-32 right-1/4 w-56 h-56 opacity-25"
            viewBox="0 0 200 200"
          >
            <path
              fill="#4a8fd8"
              d="M39.5,-51.3C51.4,-42.2,61.3,-29.8,65.7,-15.5C70.1,-1.2,69,14.9,62.5,28.4C56,41.9,44.1,52.8,30.4,58.9C16.7,65,-8.8,66.3,-31.4,60.8C-54,55.3,-73.7,43,-80.8,26.3C-87.9,9.6,-82.4,-11.5,-72.5,-28.9C-62.6,-46.3,-48.3,-60,-32.4,-68.5C-16.5,-77,-8.3,-80.3,2.5,-83.5C13.3,-86.7,26.6,-89.8,39.5,-51.3Z"
              transform="translate(100 100)"
            />
          </svg>
        </div>

        {/* Floating particles */}
        <div className="absolute inset-0 pointer-events-none">
          {particles.map((p, i) => (
            <div
              key={i}
              className="absolute w-1 h-1 bg-white/30 rounded-full"
              style={{
                left: p.left,
                top: p.top,
                animation: p.animation,
                animationDelay: p.animationDelay,
              }}
            />
          ))}
        </div>

        {/* Login Container */}
        <div className="relative z-10 w-full max-w-md">
          {/* Glass card */}
          <div className="backdrop-blur-xl bg-white/95 rounded-2xl shadow-2xl overflow-hidden border border-white/30">
            {/* Decorative top gradient bar */}
            <div className="bg-gradient-to-r from-[#0a4d8f] via-[#1565b5] to-[#0d5aa7]" />

            <div className="p-8">
              {/* Header with your logo */}
              <div className="text-center mb-10">
                <div className="flex justify-center ">
                  {/* Your original logo */}
                  <div className="flex gap-3 items-center">
                    <div className="relative w-32 h-22">
                      <Image
                        src="/brand.png"
                        alt="Brand Logo"
                        fill
                        className="object-contain"
                        priority
                        sizes="(max-width: 128px) 100vw, 128px"
                      />
                    </div>
                  </div>
                </div>
                <h1 className="text-2xl font-bold text-gray-800 ">
                  Welcome Back
                </h1>
              </div>

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Email Field */}
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-gray-700 font-medium">
                    Email Address
                  </Label>
                  <div className="relative group">
                    <div className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 group-hover:text-[#1565b5] transition-colors">
                      <Mail className="w-5 h-5" />
                    </div>
                    <Input
                      id="email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value.replace(/\s/g, ""))}
                      className="pl-10 h-12 bg-gray-50 border-gray-200 focus:border-[#1565b5] focus:ring-0 focus:ring-[#1565b5] transition-all"
                      required
                      disabled={isLoading}
                    />
                  </div>
                </div>

                {/* Password Field */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <Label
                      htmlFor="password"
                      className="text-gray-700 font-medium"
                    >
                      Password
                    </Label>
                  </div>
                  <div className="relative group">
                    <div className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 group-hover:text-[#1565b5] transition-colors">
                      <Lock className="w-5 h-5" />
                    </div>
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value.replace(/\s/g, ""))}
                      className="pl-10 pr-10 h-12 bg-gray-50 border-gray-200 focus:border-[#1565b5] focus:ring-1 focus:ring-[#1565b5] transition-all"
                      required
                      disabled={isLoading}
                    />
                    <button
                      type="button"
                      className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-[#1565b5] transition-colors"
                      onClick={() => setShowPassword(!showPassword)}
                      disabled={isLoading}
                    >
                      {showPassword ? (
                        <EyeOff className="w-5 h-5 cursor-pointer" />
                      ) : (
                        <Eye className="w-5 h-5 cursor-pointer" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <label className="inline-flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      disabled={isLoading}
                      className="h-4 w-4 rounded border-gray-300 text-[#1565b5] focus:ring-[#1565b5]"
                    />
                    Remember me
                  </label>
                  <Link
                    href="/reset-password"
                    onClick={handleForgotPasswordClick}
                    className="text-sm text-[#1565b5] hover:text-[#0a4d8f] transition-colors cursor-pointer"
                  >
                    Forgot password?
                  </Link>
                </div>

                <TurnstileWidget
                  ref={turnstileRef}
                  onVerify={handleTurnstileVerify}
                  onExpire={handleTurnstileExpire}
                  onError={handleTurnstileError}
                />

                {/* Submit Button */}
                <Button
                  type="submit"
                  className="w-full h-12 bg-gradient-to-r cursor-pointer from-[#0a4d8f] to-[#1565b5] hover:from-[#0a4d8f] hover:to-[#0d5aa7] text-white font-semibold shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                  disabled={
                    isLoading || (turnstileRequired && !turnstileToken)
                  }
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    "Sign in"
                  )}
                </Button>

                {/* Remember Me & Terms */}
              </form>
            </div>
          </div>

          {/* Floating features */}
        </div>

        <style jsx>{`
          @keyframes float {
            0%,
            100% {
              transform: translateY(0px) translateX(0px);
            }
            50% {
              transform: translateY(-20px) translateX(10px);
            }
          }
          @keyframes float-delayed {
            0%,
            100% {
              transform: translateY(0px) translateX(0px);
            }
            50% {
              transform: translateY(-30px) translateX(-15px);
            }
          }
          @keyframes float-slow {
            0%,
            100% {
              transform: translateY(0px) translateX(0px);
            }
            50% {
              transform: translateY(25px) translateX(20px);
            }
          }
          @keyframes pulse-slow {
            0%,
            100% {
              opacity: 0.15;
            }
            50% {
              opacity: 0.25;
            }
          }
          @keyframes float-particle {
            0%,
            100% {
              transform: translateY(0) translateX(0);
              opacity: 0.3;
            }
            50% {
              transform: translateY(-20px) translateX(10px);
              opacity: 0.1;
            }
          }
          .animate-float {
            animation: float 8s ease-in-out infinite;
          }
          .animate-float-delayed {
            animation: float-delayed 10s ease-in-out infinite;
          }
          .animate-float-slow {
            animation: float-slow 12s ease-in-out infinite;
          }
          .animate-pulse-slow {
            animation: pulse-slow 6s ease-in-out infinite;
          }
        `}</style>
      </div>

      <ZohoLoginWarningDialog
        open={showZohoWarning}
        onOpenChange={dismissZohoWarning}
        onConfirm={confirmZohoWarning}
      />
    </>
  );
}
