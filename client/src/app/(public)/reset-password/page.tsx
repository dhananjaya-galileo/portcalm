"use client";

import type React from "react";
import { useState, useEffect, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import toast from "react-hot-toast"; // ✅ FIXED
import { Loader2, Mail, ArrowLeft } from "lucide-react";
import { userForgotPassword } from "@/api/auth";
import { ZohoLoginWarningDialog } from "@/components/auth/ZohoLoginWarningDialog";
import { useDivisionZohoLoginGate } from "@/hooks/useDivisionZohoLoginGate";

function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isEmailSent, setIsEmailSent] = useState(false);
  const {
    showZohoWarning,
    gateAction,
    confirmZohoWarning,
    dismissZohoWarning,
  } = useDivisionZohoLoginGate();

  useEffect(() => {
    const emailFromQuery = searchParams.get("email");
    if (emailFromQuery) {
      setEmail(emailFromQuery);
    }
  }, [searchParams]);

  const sendResetInstructions = async () => {
    setIsLoading(true);

    try {
      await userForgotPassword(email);
      setIsEmailSent(true);
    } catch (err: any) {
      const errorMessage =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to send reset instructions. Please try again.";

      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!email) {
      toast.error("Please enter your email address");
      return;
    }

    if (!/\S+@\S+\.\S+/.test(email)) {
      toast.error("Please enter a valid email address");
      return;
    }

    void gateAction(email, () => {
      void sendResetInstructions();
    });
  };

  return (
    <>
      <div className="min-h-screen relative overflow-hidden bg-gradient-to-br from-[#0a4d8f] via-[#1565b5] to-[#0d5aa7] flex items-center justify-center p-4">
        {/* Decorative 3D blobs - Same as login */}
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
          {[...Array(20)].map((_, i) => (
            <div
              key={i}
              className="absolute w-1 h-1 bg-white/30 rounded-full"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                animation: `float-particle ${15 + Math.random() * 20
                  }s infinite ease-in-out`,
                animationDelay: `${Math.random() * 5}s`,
              }}
            />
          ))}
        </div>

        {/* Container */}
        <div className="relative z-10 w-full max-w-md">
          {/* Glass card */}
          <div className="backdrop-blur-xl bg-white/95 rounded-2xl shadow-2xl overflow-hidden border border-white/30">
            {/* Decorative top gradient bar */}
            <div className="bg-gradient-to-r from-[#0a4d8f] via-[#1565b5] to-[#0d5aa7]" />

            <div className="p-8">
              {/* Back to login */}
              <div className="mb-6">
                <Link
                  href="/login"
                  className="inline-flex items-center text-sm text-[#1565b5] hover:text-[#0a4d8f] transition-colors"
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back to login
                </Link>
              </div>

              {/* Header */}
              <div className="text-center mb-8">
                <div className="flex justify-center mb-6">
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
                <h1 className="text-2xl font-bold text-gray-800">
                  Forgot Password?
                </h1>
                <p className="text-gray-600 mt-2">
                  {isEmailSent
                    ? "Check your email for reset instructions"
                    : "Enter your email to reset your password"}
                </p>
              </div>

              {/* Success Message */}
              {isEmailSent ? (
                <div className="text-center space-y-6">
                  <div className="bg-green-50 border border-green-200 rounded-xl p-6">
                    <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Mail className="w-8 h-8 text-green-600" />
                    </div>
                    <h3 className="text-lg font-semibold text-gray-800 mb-2">
                      Check Your Email
                    </h3>
                    <p className="text-gray-600">
                      We've sent password reset instructions to{" "}
                      <span className="font-medium text-gray-800">{email}</span>
                    </p>
                    <p className="text-sm text-gray-500 mt-4">
                      Didn't receive the email? Check your spam folder or try
                      again.
                    </p>
                  </div>
                  <div className="space-y-4">
                    <Button
                      onClick={() => {
                        setIsEmailSent(false);
                        setEmail("");
                      }}
                      className="w-full h-12 bg-gradient-to-r from-[#0a4d8f] to-[#1565b5] hover:from-[#0a4d8f] hover:to-[#0d5aa7] text-white font-semibold shadow-lg hover:shadow-xl transition-all"
                    >
                      Resend Instructions
                    </Button>
                    <Link href="/login" className="block">
                      <Button
                        variant="outline"
                        className="w-full h-12 border-gray-200 hover:bg-gray-50"
                      >
                        Return to Login
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : (
                /* Reset Form */
                <form onSubmit={handleSubmit} className="space-y-6">
                  {/* Email Field */}
                  <div className="space-y-3">
                    <Label
                      htmlFor="email"
                      className="text-gray-700 font-medium"
                    >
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
                    <p className="text-sm text-gray-500">
                      Enter the email address associated with your account
                    </p>
                  </div>

                  {/* Submit Button */}
                  <Button
                    type="submit"
                    className="w-full h-12 bg-gradient-to-r from-[#0a4d8f] to-[#1565b5] hover:from-[#0a4d8f] hover:to-[#0d5aa7] text-white font-semibold shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                    disabled={isLoading}
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                        Sending...
                      </>
                    ) : (
                      "Send Reset Instructions"
                    )}
                  </Button>
                </form>
              )}
            </div>
          </div>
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

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
