// client/src/components/modules/super-admin/central-user/reset-password-modal.tsx

"use client";

import React, { useState, useEffect } from "react";
import toast from "react-hot-toast";
import {
  X,
  Lock,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle,
  Loader2,
  Shield,
  KeyRound,
} from "lucide-react";
import { ModalPortal } from "@/components/ui/modal-portal";
import { adminResetUserPassword } from "@/api/super-admin";
import { isDirectPasswordResetEnabled } from "@/utils/featureFlags";

export type TargetUserInfo = {
  id: string;
  name?: string;
  email: string;
  role?: string;
};

type Props = {
  user: TargetUserInfo;
  onClose: () => void;
  onSuccess?: () => void;
};

export default function AdminResetPasswordModal({
  user,
  onClose,
  onSuccess,
}: Props) {
  const [formData, setFormData] = useState({
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [passwordStrength, setPasswordStrength] = useState(0);

  // Calculate password strength
  useEffect(() => {
    let strength = 0;
    const { password } = formData;

    if (password.length >= 8) strength += 25;
    if (/[A-Z]/.test(password)) strength += 25;
    if (/[0-9]/.test(password)) strength += 25;
    if (/[^A-Za-z0-9]/.test(password)) strength += 25;

    setPasswordStrength(strength);
  }, [formData.password]);

  const getStrengthColor = (strength: number) => {
    if (strength < 50) return "bg-red-500";
    if (strength < 75) return "bg-amber-500";
    return "bg-emerald-500";
  };

  const getStrengthText = (strength: number) => {
    if (strength < 25) return "Too Weak";
    if (strength < 50) return "Weak";
    if (strength < 75) return "Moderate";
    return "Strong";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isDirectPasswordResetEnabled()) {
      toast.error("Direct password reset is disabled in production environment");
      onClose();
      return;
    }

    if (!formData.password) {
      toast.error("Please enter a new password");
      return;
    }

    if (formData.password.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    try {
      setSubmitting(true);
      const res = await adminResetUserPassword(
        user.id,
        formData.password,
        formData.confirmPassword
      );

      toast.success(
        res?.message || "Password updated successfully"
      );
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to reset password");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
        {/* Backdrop */}
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
          onClick={onClose}
        />

        {/* Modal Dialog */}
        <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-gray-100 flex flex-col max-h-[92vh] overflow-hidden z-10 animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="flex items-center justify-between p-5 sm:p-6 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-indigo-50 border border-indigo-100 rounded-xl text-indigo-600">
                <KeyRound size={22} />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-gray-900">
                  Reset Password
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Set a new direct password for this account
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              disabled={submitting}
              className="p-2 hover:bg-gray-100 rounded-lg text-gray-400 hover:text-gray-600 transition-colors"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto space-y-5">
            {/* Target User Info Card */}
            <div className="p-3.5 bg-gray-50 border border-gray-200/80 rounded-xl flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Target Account
                </p>
                <p className="text-sm font-bold text-gray-900 truncate mt-0.5">
                  {user.name || "User"}
                </p>
                <p className="text-xs text-gray-600 truncate">{user.email}</p>
              </div>
              {user.role && (
                <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-white text-gray-700 border border-gray-200 shadow-sm">
                  <Shield size={12} className="text-indigo-500" />
                  {user.role.replace(/_/g, " ")}
                </span>
              )}
            </div>

            {/* New Password */}
            <div className="space-y-1.5">
              <label className="text-xs sm:text-sm font-semibold text-gray-700 flex items-center gap-1.5">
                <Lock size={14} className="text-gray-400" />
                New Password *
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={formData.password}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      password: e.target.value.replace(/\s/g, ""),
                    }))
                  }
                  placeholder="Enter new password"
                  autoComplete="new-password"
                  required
                  className="w-full px-3.5 py-2.5 pr-10 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {/* Password Strength Meter */}
              {formData.password && (
                <div className="pt-1.5 space-y-1">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-gray-500">Strength:</span>
                    <span className="font-semibold text-gray-700">
                      {getStrengthText(passwordStrength)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${getStrengthColor(
                        passwordStrength
                      )}`}
                      style={{ width: `${passwordStrength}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Confirm New Password */}
            <div className="space-y-1.5">
              <label className="text-xs sm:text-sm font-semibold text-gray-700 flex items-center gap-1.5">
                <CheckCircle size={14} className="text-gray-400" />
                Confirm New Password *
              </label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  value={formData.confirmPassword}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      confirmPassword: e.target.value.replace(/\s/g, ""),
                    }))
                  }
                  placeholder="Re-type new password"
                  autoComplete="new-password"
                  required
                  className="w-full px-3.5 py-2.5 pr-10 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                >
                  {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {formData.confirmPassword &&
                formData.password !== formData.confirmPassword && (
                  <p className="text-xs text-red-500 font-medium">
                    Passwords do not match
                  </p>
                )}
            </div>

            {/* Password Requirements */}
            <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 text-xs text-gray-500 space-y-1">
              <p className="font-semibold text-gray-700">Requirements:</p>
              <p className={formData.password.length >= 8 ? "text-emerald-600 font-medium" : ""}>
                • Minimum 8 characters
              </p>
              <p className={/[A-Z]/.test(formData.password) ? "text-emerald-600 font-medium" : ""}>
                • At least one uppercase letter (A-Z)
              </p>
              <p className={/[0-9]/.test(formData.password) ? "text-emerald-600 font-medium" : ""}>
                • At least one number (0-9)
              </p>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  submitting ||
                  !formData.password ||
                  formData.password.length < 8 ||
                  formData.password !== formData.confirmPassword
                }
                className="px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-all shadow-sm flex items-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Resetting...
                  </>
                ) : (
                  <>
                    <KeyRound size={16} />
                    Reset Password
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
}

