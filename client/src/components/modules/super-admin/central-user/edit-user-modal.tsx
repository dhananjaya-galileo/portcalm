// client/src/components/modules/super-admin/central-user/edit-user-modal.tsx

"use client";

import React, { useState, useEffect } from "react";
import toast from "react-hot-toast";
import { X, User, Mail, Phone, Shield, Building, Loader2 } from "lucide-react";
import { getCountriesWithPhoneCodes } from "@/utils/countries";
import { ModalPortal } from "@/components/ui/modal-portal";

export type EmployeeDetails = {
  id: string;
  publicId: string;
  email: string;
  phone: string;
  name: string;
  role: string;
  team: string | null;
  isActive: boolean;
  [key: string]: unknown;
};

type Props = {
  employee: EmployeeDetails;
  roles: { id: string; name: string; displayName?: string }[];
  loadingRoles: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    email: string;
    role: string;
    phone: string | null;
    team?: string;
    isActive: boolean;
    tags: string[];
  }) => Promise<void>;
};

// Parse full phone into country code + number for display
function parsePhone(phone: string | null | undefined): {
  countryCode: string;
  phoneNumber: string;
} {
  if (!phone || !phone.trim()) return { countryCode: "+94", phoneNumber: "" };
  const trimmed = phone.trim();
  const countries = getCountriesWithPhoneCodes();
  // Sort by phone code length descending to match longest first (+94 before +9)
  const sorted = [...countries].sort(
    (a, b) => (b.phoneCode?.length ?? 0) - (a.phoneCode?.length ?? 0)
  );
  for (const c of sorted) {
    if (c.phoneCode && trimmed.startsWith(c.phoneCode)) {
      return {
        countryCode: c.phoneCode,
        phoneNumber: trimmed.slice(c.phoneCode.length).replace(/\s/g, ""),
      };
    }
  }
  return { countryCode: "+94", phoneNumber: trimmed };
}

export default function EditUserModal({
  employee,
  roles,
  loadingRoles,
  onClose,
  onSubmit,
}: Props) {
  const parsed = parsePhone(employee.phone);
  const [form, setForm] = useState({
    name: employee.name ?? "",
    email: employee.email ?? "",
    role: employee.role ?? "",
    countryCode: parsed.countryCode,
    phoneNumber: parsed.phoneNumber,
    team: employee.team ?? "",
  });
  const [isActive, setIsActive] = useState(employee.isActive ?? true);
  const [isTestAccount, setIsTestAccount] = useState(
    Array.isArray(employee.tags) && (employee.tags as string[]).includes("TEST")
  );
  const [submitting, setSubmitting] = useState(false);
  const countryOptions = getCountriesWithPhoneCodes();

  useEffect(() => {
    const p = parsePhone(employee.phone);
    setForm({
      name: employee.name ?? "",
      email: employee.email ?? "",
      role: employee.role ?? "",
      countryCode: p.countryCode,
      phoneNumber: p.phoneNumber,
      team: employee.team ?? "",
    });
    setIsActive(employee.isActive ?? true);
    setIsTestAccount(Array.isArray(employee.tags) && (employee.tags as string[]).includes("TEST"));
  }, [employee.id, employee.name, employee.email, employee.role, employee.phone, employee.team, employee.isActive, employee.tags]);

  const handleChange = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    const fullPhone = `${form.countryCode}${form.phoneNumber.replace(/\s/g, "").trim()}`;
    const phoneValue = fullPhone ? fullPhone : null;

    if (!form.name.trim() || !form.email.trim() || !form.role) {
      toast.error("Name, email, and role are required");
      setSubmitting(false);
      return;
    }

    try {
      await onSubmit({
        name: form.name.trim(),
        email: form.email.trim(),
        role: form.role,
        phone: phoneValue,
        team: form.team.trim() || undefined,
        isActive,
        tags: isTestAccount ? ["TEST"] : [],
      });
      onClose();
    } catch {
      // Error already shown by parent
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 z-50 animate-fadeIn">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[calc(100vh-1rem)] sm:max-h-none my-auto flex flex-col transform transition-all animate-slideUp">
          <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between shrink-0">
            <div className="min-w-0">
              <h2 className="text-xl sm:text-2xl font-bold text-gray-800 truncate">Edit User</h2>
              <p className="text-sm text-gray-500 mt-1">Update user details</p>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors shrink-0"
              aria-label="Close"
            >
              <X size={20} className="text-gray-500" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto flex-1 min-h-0">
            {(employee.role === "CANDIDATE" || employee.role === "EMPLOYEE") && (
              <div className="flex gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800 mb-4">
                <svg className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                </svg>
                <span>
                  {employee.role === "CANDIDATE"
                    ? "Changes to name, email, and phone will also be synced to the linked candidate record."
                    : "Changes to name, email, and phone will also be synced to the linked employee and candidate records."}
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              {/* Full Name */}
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <User size={16} />
                  Full Name *
                </label>
                <div className="relative">
                  <input
                    value={form.name}
                    onChange={(e) => handleChange("name", e.target.value)}
                    className="w-full px-4 py-3 pl-10 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all outline-none"
                    placeholder="John Doe"
                  />
                  <div className="absolute left-3 top-1/2 transform -translate-y-1/2">
                    <User size={18} className="text-gray-400" />
                  </div>
                </div>
              </div>

              {/* Email */}
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <Mail size={16} />
                  Email Address *
                </label>
                <div className="relative">
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => handleChange("email", e.target.value)}
                    className="w-full px-4 py-3 pl-10 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all outline-none"
                    placeholder="john.doe@company.com"
                  />
                  <div className="absolute left-3 top-1/2 transform -translate-y-1/2">
                    <Mail size={18} className="text-gray-400" />
                  </div>
                </div>
              </div>

              {/* Phone — spans full width due to country code selector */}
              <div className="col-span-2 space-y-2">
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <Phone size={16} />
                  Phone Number
                </label>
                <div className="flex gap-2">
                  <div className="relative w-[200px] shrink-0">
                    <select
                      value={form.countryCode}
                      onChange={(e) => handleChange("countryCode", e.target.value)}
                      className="w-full px-3 py-3 pr-8 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all outline-none appearance-none bg-white text-gray-700"
                    >
                      {countryOptions.map((c) => (
                        <option key={c.code} value={c.phoneCode}>
                          {c.flag} {c.name} ({c.phoneCode})
                        </option>
                      ))}
                    </select>
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                  <div className="relative flex-1 min-w-0">
                    <input
                      type="tel"
                      value={form.phoneNumber}
                      onChange={(e) => handleChange("phoneNumber", e.target.value)}
                      className="w-full px-4 py-3 pl-10 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all outline-none"
                      placeholder="77 123 4567"
                    />
                    <div className="absolute left-3 top-1/2 transform -translate-y-1/2">
                      <Phone size={18} className="text-gray-400" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Team */}
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <Building size={16} />
                  Team
                </label>
                <div className="relative">
                  <input
                    value={form.team}
                    onChange={(e) => handleChange("team", e.target.value)}
                    className="w-full px-4 py-3 pl-10 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all outline-none"
                    placeholder="Engineering, HR, etc."
                  />
                  <div className="absolute left-3 top-1/2 transform -translate-y-1/2">
                    <Building size={18} className="text-gray-400" />
                  </div>
                </div>
              </div>

              {/* Role */}
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <Shield size={16} />
                  Role *
                </label>
                {employee.role === "CANDIDATE" || employee.role === "EMPLOYEE" ? (
                  <div>
                    <div className="relative">
                      <div className="w-full px-4 py-3 pl-10 border border-gray-200 rounded-xl bg-gray-50 text-gray-500 cursor-not-allowed select-none flex items-center">
                        {roles.find((r) => r.name === employee.role)?.displayName ?? employee.role}
                      </div>
                      <div className="absolute left-3 top-1/2 -translate-y-1/2">
                        <Shield size={18} className="text-gray-300" />
                      </div>
                    </div>
                    <p className="text-xs text-amber-600 mt-1.5">
                      Role cannot be changed for Candidates and Employees.
                    </p>
                  </div>
                ) : (
                  <div className="relative">
                    <select
                      value={form.role}
                      onChange={(e) => handleChange("role", e.target.value)}
                      className="w-full px-4 py-3 pl-10 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all outline-none appearance-none bg-white"
                      disabled={loadingRoles}
                    >
                      <option value="" className="text-gray-400">
                        {loadingRoles ? "Loading roles..." : "Select a role"}
                      </option>
                      {roles.map((r) => (
                        <option key={r.id} value={r.name} className="py-2">
                          {r.displayName ?? r.name}
                        </option>
                      ))}
                    </select>
                    <div className="absolute left-3 top-1/2 transform -translate-y-1/2">
                      <Shield size={18} className="text-gray-400" />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <label className="text-sm font-medium text-gray-700">
                Account Status
              </label>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                <span className="ms-3 text-sm font-medium text-gray-700">
                  {isActive ? "Active" : "Inactive"}
                </span>
              </label>
            </div>

            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer mt-4">
              <input
                type="checkbox"
                checked={isTestAccount}
                onChange={(e) => setIsTestAccount(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              Mark as Test Account
            </label>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 sm:gap-3 pt-4 sm:pt-6 border-t border-gray-100 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-5 py-2.5 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-medium"
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:from-blue-700 hover:to-blue-800 transition-all font-medium shadow-sm hover:shadow disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
}
