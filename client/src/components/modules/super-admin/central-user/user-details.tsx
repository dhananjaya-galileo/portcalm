"use client";

import React from "react";
import { ModalPortal } from "@/components/ui/modal-portal";
import {
  Mail,
  Phone,
  User,
  Shield,
  Building,
  Calendar,
  CheckCircle,
  XCircle,
  Clock,
  Pencil,
  KeyRound,
} from "lucide-react";

export type EmployeeDetails = {
  id: string;
  publicId: string;
  email: string;
  phone: string;
  name: string;
  role: string;
  team: string | null;
  lastLoginAt: string | null;
  isActive: boolean;
  isAccepted: boolean;
  isInvited: boolean;
  createdAt: string;
  [key: string]: unknown;
};

type Props = {
  selectedEmployee: string;
  employees?: EmployeeDetails[];
  employee?: EmployeeDetails | null;
  onClose: () => void;
  onEdit?: (employee: EmployeeDetails) => void;
  onResetPassword?: (employee: EmployeeDetails) => void;
};

export default function EmployeeDetailsModal({
  selectedEmployee,
  employees = [],
  employee: employeeProp,
  onClose,
  onEdit,
  onResetPassword,
}: Props) {
  const employee =
    employeeProp ?? employees.find((e) => e.id === selectedEmployee);

  if (!employee) return null;

  const status = !employee.isActive
    ? "inactive"
    : !employee.isAccepted
    ? "pending"
    : "active";

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "—";
    try {
      return new Date(dateString).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "—";
    }
  };

  return (
    <ModalPortal>
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden">
        <div className="p-6 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <User className="text-blue-600" size={24} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">User Details</h2>
              <p className="text-gray-600 text-sm">System user information</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onResetPassword && (
              <button
                onClick={() => onResetPassword(employee)}
                className="p-2 hover:bg-indigo-50 rounded-lg text-indigo-600 hover:text-indigo-800 flex items-center gap-1.5 text-sm font-medium transition-colors"
                aria-label="Reset Password"
              >
                <KeyRound size={18} />
                Reset Password
              </button>
            )}
            {onEdit && (
              <button
                onClick={() => onEdit(employee)}
                className="p-2 hover:bg-gray-100 rounded-lg text-gray-600 hover:text-gray-900 flex items-center gap-1.5 text-sm font-medium"
                aria-label="Edit"
              >
                <Pencil size={18} />
                Edit
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 hover:text-gray-700"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-6">
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center text-white text-2xl font-bold shrink-0">
              {employee.name?.charAt(0) ?? "?"}
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-xl font-bold text-gray-900">
                {employee.name}
              </h3>
              <p className="text-sm text-gray-500 mt-0.5">
                ID: {employee.publicId}
              </p>
              <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border bg-gray-50 text-gray-700 border-gray-200">
                <Shield size={12} />
                {String(employee.role).replace(/_/g, " ")}
              </div>
              <div className="mt-2 flex items-center gap-2 text-sm text-gray-600">
                {status === "active" && (
                  <CheckCircle size={14} className="text-green-600" />
                )}
                {status === "inactive" && (
                  <XCircle size={14} className="text-red-600" />
                )}
                {status === "pending" && (
                  <Clock size={14} className="text-amber-600" />
                )}
                <span className="capitalize">{status}</span>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-gray-50 rounded-xl p-4">
              <h4 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <Mail size={16} className="text-gray-500" />
                Contact
              </h4>
              <p className="text-sm text-gray-700">
                Email: {employee.email ?? "—"}
              </p>
              <p className="text-sm text-gray-700 mt-1">
                Phone: {employee.phone ?? "—"}
              </p>
            </div>
            <div className="bg-gray-50 rounded-xl p-4">
              <h4 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <Building size={16} className="text-gray-500" />
                Account info
              </h4>
              <p className="text-sm text-gray-700">
                Team: {employee.team ?? "—"}
              </p>
              <p className="text-sm text-gray-700 mt-1">
                Invited: {employee.isInvited ? "Yes" : "No"}
              </p>
              <p className="text-sm text-gray-700 mt-1">
                Accepted: {employee.isAccepted ? "Yes" : "No"}
              </p>
            </div>
          </div>

          <div className="mt-4 bg-gray-50 rounded-xl p-4">
            <h4 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <Calendar size={16} className="text-gray-500" />
              Activity
            </h4>
            <p className="text-sm text-gray-700">
              Created: {formatDate(employee.createdAt)}
            </p>
            <p className="text-sm text-gray-700 mt-1">
              Last login: {formatDate(employee.lastLoginAt)}
            </p>
          </div>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
