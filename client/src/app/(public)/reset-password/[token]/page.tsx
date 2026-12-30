"use client";

import type React from "react";
import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  Loader2,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  CheckCircle,
  Mail,
  Shield,
  AlertCircle,
} from "lucide-react";
import { userResetPassword, fetchUserMail } from "@/api/auth";
import toast from "react-hot-toast";

export default function ResetPasswordPage() {
  const router = useRouter();
  const params = useParams();

  // Extract token from params
  const token = (params?.token as string) || "";

  // State management
  const [formData, setFormData] = useState({
    password: "",
    confirmPassword: "",
  });
  const [uiState, setUiState] = useState({
    showPassword: false,
    showConfirmPassword: false,
    isLoading: false,
    isValidatingToken: true,
    isSuccess: false,
  });
  const [userData, setUserData] = useState({
    email: "",
    passwordStrength: 0,
    validationError: "",
  });

  // Calculate password strength
  useEffect(() => {
    let strength = 0;
    const { password } = formData;

    if (password.length >= 8) strength += 25;
    if (/[A-Z]/.test(password)) strength += 25;
    if (/[0-9]/.test(password)) strength += 25;
    if (/[^A-Za-z0-9]/.test(password)) strength += 25;

    setUserData((prev) => ({ ...prev, passwordStrength: strength }));
  }, [formData.password]);

  // Validate token and fetch email
  useEffect(() => {
    const validateTokenAndFetchEmail = async () => {
      if (!token || token === "undefined" || token === "null") {
        setUserData((prev) => ({
          ...prev,
          validationError: "Invalid or missing reset token",
        }));
        toast.error("Invalid or missing reset token");
        setUiState((prev) => ({ ...prev, isValidatingToken: false }));
        return;
      }

      try {
        const res = await fetchUserMail(token);

        if (!res) {
          setUserData((prev) => ({
            ...prev,
            validationError: "No response from server",
          }));
          toast.error("Server error. Please try again.");
          return;
        }

        if (!res.success) {
          const errorMsg = res?.message || "Invalid or expired reset link";
          setUserData((prev) => ({ ...prev, validationError: errorMsg }));
          toast.error(errorMsg);
          return;
        }

        const email =
          res.data?.email ||
          res.email ||
          res.data?.user?.email ||
          res.user?.email ||
          "";

        if (!email) {
          setUserData((prev) => ({
            ...prev,
            validationError: "Unable to retrieve user information",
          }));
          toast.error("Unable to retrieve user information");
          return;
        }

        setUserData((prev) => ({ ...prev, email }));
        toast.success("Please enter your new password");
      } catch (err: any) {
        const errorMessage =
          err?.response?.data?.message ||
          err?.message ||
          "Invalid or expired reset link";
        setUserData((prev) => ({ ...prev, validationError: errorMessage }));
        toast.error(errorMessage);
      } finally {
        setUiState((prev) => ({ ...prev, isValidatingToken: false }));
      }
    };

    if (token) validateTokenAndFetchEmail();
    else setUiState((prev) => ({ ...prev, isValidatingToken: false }));
  }, [token]);

  // Helper functions
  const getStrengthColor = (strength: number) => {
    if (strength < 50) return "bg-red-500";
    if (strength < 75) return "bg-yellow-500";
    return "bg-green-500";
  };

  const getStrengthText = (strength: number) => {
    if (strength < 25) return "Very Weak";
    if (strength < 50) return "Weak";
    if (strength < 75) return "Moderate";
    return "Strong";
  };

  const handleInputChange =
    (field: keyof typeof formData) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setFormData((prev) => ({ ...prev, [field]: e.target.value.replace(/\s/g, "") }));
    };

  const togglePasswordVisibility = () => {
    setUiState((prev) => ({ ...prev, showPassword: !prev.showPassword }));
  };

  const toggleConfirmPasswordVisibility = () => {
    setUiState((prev) => ({
      ...prev,
      showConfirmPassword: !prev.showConfirmPassword,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const { password, confirmPassword } = formData;
    const { passwordStrength } = userData;

    // Validation
    if (!password || !confirmPassword) {
      toast.error("Please fill in all fields");
      return;
    }

    if (password !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    if (passwordStrength < 75) {
      toast.error("Please use a stronger password");
      return;
    }

    setUiState((prev) => ({ ...prev, isLoading: true }));

    try {
      const res = await userResetPassword(token, password);

      toast.success(res?.message || "Password reset successfully!");

      setUiState((prev) => ({ ...prev, isSuccess: true, isLoading: false }));

      // Redirect to login after 2 seconds
      setTimeout(() => {
        router.push("/login");
      }, 2000);
    } catch (err: any) {
      const errorMessage =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to reset password";
      toast.error(errorMessage);
    } finally {
      setUiState((prev) => ({ ...prev, isLoading: false }));
    }
  };

  // Loading state while validating token
  if (uiState.isValidatingToken) {
    return (
      <>
        <div className="min-h-screen relative overflow-hidden bg-gradient-to-br from-[#0a4d8f] via-[#1565b5] to-[#0d5aa7] flex items-center justify-center p-4">
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute top-10 left-20 w-64 h-64 bg-[#2678c7]/20 rounded-full blur-3xl animate-float" />
            <div className="absolute top-40 right-32 w-80 h-80 bg-[#4a8fd8]/15 rounded-full blur-3xl animate-float-delayed" />
          </div>

          <div className="relative z-10 w-full max-w-md">
            <div className="backdrop-blur-xl bg-white/95 rounded-2xl shadow-2xl overflow-hidden border border-white/30">
              <div className="bg-gradient-to-r from-[#0a4d8f] via-[#1565b5] to-[#0d5aa7]" />
              <div className="p-12 text-center">
                <div className="flex justify-center mb-8">
                  <div className="relative w-32 h-22">
                    <Image
                      src="/brand.png"
                      alt="Brand Logo"
                      fill
                      className="object-contain"
                      priority
                    />
                  </div>
                </div>
                <div className="space-y-4">
                  <Loader2 className="w-12 h-12 animate-spin text-[#1565b5] mx-auto" />
                  <h2 className="text-xl font-bold text-gray-800">
                    Verifying Reset Link
                  </h2>
                  <p className="text-gray-600">
                    Please wait while we validate your reset link...
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  // Error state
  if (userData.validationError) {
    return (
      <>
        <div className="min-h-screen relative overflow-hidden bg-gradient-to-br from-[#0a4d8f] via-[#1565b5] to-[#0d5aa7] flex items-center justify-center p-4">
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute top-10 left-20 w-64 h-64 bg-[#2678c7]/20 rounded-full blur-3xl animate-float" />
            <div className="absolute top-40 right-32 w-80 h-80 bg-[#4a8fd8]/15 rounded-full blur-3xl animate-float-delayed" />
          </div>

          <div className="relative z-10 w-full max-w-md">
            <div className="backdrop-blur-xl bg-white/95 rounded-2xl shadow-2xl overflow-hidden border border-white/30">
              <div className="bg-gradient-to-r from-[#0a4d8f] via-[#1565b5] to-[#0d5aa7]" />
              <div className="p-12 text-center">
                <div className="flex justify-center mb-8">
                  <div className="relative w-32 h-22">
                    <Image
                      src="/brand.png"
                      alt="Brand Logo"
                      fill
                      className="object-contain"
                      priority
                    />
                  </div>
                </div>
                <div className="space-y-6">
                  <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <AlertCircle className="w-8 h-8 text-red-600" />
                  </div>
                  <h2 className="text-xl font-bold text-gray-800">
                    Invalid Reset Link
                  </h2>
                  <p className="text-gray-600">{userData.validationError}</p>
                  <div className="pt-4 space-y-3">
                    <Link href="/reset-password" className="block">
                      <Button className="w-full h-12 bg-gradient-to-r from-[#0a4d8f] to-[#1565b5] hover:from-[#0a4d8f] hover:to-[#0d5aa7] text-white font-semibold">
                        Go to Forgot Password
                      </Button>
                    </Link>
                    <Link href="/login" className="block">
                      <Button variant="outline" className="w-full h-12">
                        Back to Login
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="min-h-screen relative overflow-hidden bg-gradient-to-br from-[#0a4d8f] via-[#1565b5] to-[#0d5aa7] flex items-center justify-center p-4">
        {/* Background effects */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-10 left-20 w-64 h-64 bg-[#2678c7]/20 rounded-full blur-3xl animate-float" />
          <div className="absolute top-40 right-32 w-80 h-80 bg-[#4a8fd8]/15 rounded-full blur-3xl animate-float-delayed" />
          <div className="absolute bottom-20 left-1/4 w-72 h-72 bg-[#5a9fe5]/20 rounded-full blur-3xl animate-float-slow" />
        </div>

        <div className="relative z-10 w-full max-w-md">
          <div className="backdrop-blur-xl bg-white/95 rounded-2xl shadow-2xl overflow-hidden border border-white/30">
            <div className="bg-gradient-to-r from-[#0a4d8f] via-[#1565b5] to-[#0d5aa7]" />

            <div className="p-8">
              {/* Navigation */}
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
                  {uiState.isSuccess ? "Password Reset!" : "Reset Password"}
                </h1>

                <p className="text-gray-600 mt-2">
                  {uiState.isSuccess
                    ? "Your password has been updated successfully"
                    : "Create a new password for your account"}
                </p>

                {/* User email display */}
                {userData.email && !uiState.isSuccess && (
                  <div className="mt-4 p-3 bg-blue-50 rounded-lg border border-blue-100">
                    <div className="flex items-center justify-center gap-2">
                      <Mail className="w-4 h-4 text-blue-600" />
                      <span className="text-sm text-gray-700">
                        Resetting password for:{" "}
                        <span className="font-medium text-gray-900">
                          {userData.email}
                        </span>
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Success state */}
              {uiState.isSuccess ? (
                <div className="text-center space-y-6">
                  <div className="bg-green-50 border border-green-200 rounded-xl p-6">
                    <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      <CheckCircle className="w-8 h-8 text-green-600" />
                    </div>
                    <h3 className="text-lg font-semibold text-gray-800 mb-2">
                      Password Updated Successfully!
                    </h3>
                    <p className="text-gray-600">
                      Your password has been reset. You will be redirected to
                      login shortly.
                    </p>
                  </div>
                  <Link href="/login" className="block">
                    <Button className="w-full h-12 bg-gradient-to-r from-[#0a4d8f] to-[#1565b5] hover:from-[#0a4d8f] hover:to-[#0d5aa7] text-white font-semibold shadow-lg hover:shadow-xl transition-all">
                      Go to Login Now
                    </Button>
                  </Link>
                </div>
              ) : (
                /* Reset form */
                <form onSubmit={handleSubmit} className="space-y-6">
                  {/* New Password */}
                  <div className="space-y-3">
                    <Label
                      htmlFor="password"
                      className="text-gray-700 font-medium"
                    >
                      New Password
                    </Label>
                    <div className="relative group">
                      <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                        <Lock className="w-5 h-5" />
                      </div>
                      <Input
                        id="password"
                        type={uiState.showPassword ? "text" : "password"}
                        placeholder="Enter your new password"
                        value={formData.password}
                        onChange={handleInputChange("password")}
                        className="pl-10 pr-10 h-12 bg-gray-50 border-gray-200 focus:border-[#1565b5] focus:ring-1 focus:ring-[#1565b5] transition-all"
                        required
                        disabled={uiState.isLoading}
                        autoComplete="new-password"
                      />
                      <Button
                        type="button"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#1565b5]"
                        onClick={togglePasswordVisibility}
                        disabled={uiState.isLoading}
                      >
                        {uiState.showPassword ? (
                          <EyeOff className="w-5 h-5 cursor-pointer" />
                        ) : (
                          <Eye className="w-5 h-5 cursor-pointer" />
                        )}
                      </Button>
                    </div>

                    {/* Password strength meter */}
                    {formData.password && (
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-sm text-gray-600">
                            Password Strength:
                          </span>
                          <span
                            className={`text-sm font-medium ${
                              userData.passwordStrength < 50
                                ? "text-red-600"
                                : userData.passwordStrength < 75
                                ? "text-yellow-600"
                                : "text-green-600"
                            }`}
                          >
                            {getStrengthText(userData.passwordStrength)}
                          </span>
                        </div>
                        <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${getStrengthColor(
                              userData.passwordStrength
                            )} transition-all duration-300`}
                            style={{ width: `${userData.passwordStrength}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Confirm Password */}
                  <div className="space-y-3">
                    <Label
                      htmlFor="confirmPassword"
                      className="text-gray-700 font-medium"
                    >
                      Confirm New Password
                    </Label>
                    <div className="relative group">
                      <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                        <Lock className="w-5 h-5" />
                      </div>
                      <Input
                        id="confirmPassword"
                        type={uiState.showConfirmPassword ? "text" : "password"}
                        placeholder="Confirm your new password"
                        value={formData.confirmPassword}
                        onChange={handleInputChange("confirmPassword")}
                        className="pl-10 pr-10 h-12 bg-gray-50 border-gray-200 focus:border-[#1565b5] focus:ring-1 focus:ring-[#1565b5] transition-all"
                        required
                        disabled={uiState.isLoading}
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#1565b5]"
                        onClick={toggleConfirmPasswordVisibility}
                        disabled={uiState.isLoading}
                      >
                        {uiState.showConfirmPassword ? (
                          <EyeOff className="w-5 h-5 cursor-pointer" />
                        ) : (
                          <Eye className="w-5 h-5 cursor-pointer" />
                        )}
                      </button>
                    </div>

                    {/* Password match indicators */}
                    {formData.confirmPassword &&
                      formData.password !== formData.confirmPassword && (
                        <p className="text-sm text-red-600 flex items-center">
                          <Shield className="w-3 h-3 mr-1" />
                          Passwords do not match
                        </p>
                      )}
                    {formData.confirmPassword &&
                      formData.password === formData.confirmPassword &&
                      formData.password && (
                        <p className="text-sm text-green-600 flex items-center">
                          <CheckCircle className="w-3 h-3 mr-1" />
                          Passwords match
                        </p>
                      )}
                  </div>

                  {/* Submit Button */}
                  <Button
                    type="submit"
                    className="w-full h-12 bg-gradient-to-r from-[#0a4d8f] to-[#1565b5] hover:from-[#0a4d8f] hover:to-[#0d5aa7] text-white font-semibold shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                    disabled={
                      uiState.isLoading ||
                      userData.passwordStrength < 75 ||
                      formData.password !== formData.confirmPassword
                    }
                  >
                    {uiState.isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                        Resetting Password...
                      </>
                    ) : (
                      "Reset Password"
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
          .animate-float {
            animation: float 8s ease-in-out infinite;
          }
          .animate-float-delayed {
            animation: float-delayed 10s ease-in-out infinite;
          }
          .animate-float-slow {
            animation: float-slow 12s ease-in-out infinite;
          }
        `}</style>
      </div>
    </>
  );
}
