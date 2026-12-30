// client/src/components/modules/super-admin/central-user/central-user-data.tsx

"use client";

import React, { useEffect, useState } from "react";
import {
  createUser,
  getAllRoles,
  updateUser,
  resendInvitation,
} from "@/api/super-admin";
import { toast } from "react-hot-toast";
import EmployeeTableContainer from "./EmployeeTableContainer";
import EmployeeDetailsModal from "./user-details";
import AddEmployeeModal from "./add-user-modal";
import EditUserModal from "./edit-user-modal";
import AdminResetPasswordModal, { type TargetUserInfo } from "./reset-password-modal";
import { useEmployeeStore } from "@/store/super-admin/employeeStore";
import { isDirectPasswordResetEnabled } from "@/utils/featureFlags";
import type { EmployeeDetails } from "./user-details";

type RoleItem = {
  id: string;
  name: string;
  displayName?: string;
  description?: string;
  isSystemRole?: boolean;
};

const EmployeeMasterData = () => {
  const [selectedEmployee, setSelectedEmployee] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [employeeToEdit, setEmployeeToEdit] = useState<EmployeeDetails | null>(
    null
  );
  const [userToResetPassword, setUserToResetPassword] = useState<TargetUserInfo | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const allowDirectReset = isDirectPasswordResetEnabled();
  const employeeFromStore = useEmployeeStore((s) => s.selectedEmployee);

  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [loadingRoles, setLoadingRoles] = useState(false);

  // Fetch roles on component mount
  useEffect(() => {
    fetchRoles();
  }, []);

  // Fetch Roles
  const fetchRoles = async () => {
    try {
      setLoadingRoles(true);
      const res = await getAllRoles();
      // console.log("Roles API Response:", res);

      const roleList = Array.isArray(res?.data) ? res.data : [];
      setRoles(roleList);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load roles");
    } finally {
      setLoadingRoles(false);
    }
  };

  const handleCreateEmployee = async (payload: {
    name: string;
    email: string;
    role: string;
    phone: string;
    tags: string[];
  }) => {
    try {
      const res = await createUser(payload);
      toast.success(res?.message || "User created successfully");
      setShowAddModal(false);
      setRefreshTrigger((t) => t + 1);
    } catch (err: any) {
      toast.error(err?.message || "Failed to create user");
    }
  };

  const handleResendInvitation = async (employee: { id: string }) => {
    try {
      const res = await resendInvitation(employee.id);
      toast.success(res?.message || "Invitation resent successfully");
      setRefreshTrigger((t) => t + 1);
    } catch (err: any) {
      toast.error(err?.message || "Failed to resend invitation");
    }
  };

  const handleUpdateEmployee = async (
    id: string,
    payload: {
      name: string;
      email: string;
      role: string;
      phone: string | null;
      team?: string;
      isActive: boolean;
      tags: string[];
    }
  ) => {
    try {
      const res = await updateUser(id, payload);
      toast.success(res?.message || "User updated successfully");
      setShowEditModal(false);
      setEmployeeToEdit(null);
      setRefreshTrigger((t) => t + 1);
    } catch (err: any) {
      toast.error(err?.message || "Failed to update user");
      throw err;
    }
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            System User Management
          </h1>
          <p className="text-gray-600 mt-1 text-sm">
            Manage all system users, roles, and permissions
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 text-sm font-medium"
        >
          + Add User
        </button>
      </div>

      <EmployeeTableContainer
        selectedEmployee={selectedEmployee}
        setSelectedEmployee={setSelectedEmployee}
        refreshTrigger={refreshTrigger}
        onResendInvitation={handleResendInvitation}
        onResetPassword={allowDirectReset ? (employee) => setUserToResetPassword(employee) : undefined}
      />

      {selectedEmployee && (
        <EmployeeDetailsModal
          selectedEmployee={selectedEmployee}
          employee={
            employeeFromStore?.id === selectedEmployee
              ? (employeeFromStore as any)
              : undefined
          }
          onClose={() => setSelectedEmployee(null)}
          onEdit={(employee) => {
            setSelectedEmployee(null);
            setEmployeeToEdit(employee);
            setShowEditModal(true);
          }}
          onResetPassword={
            allowDirectReset
              ? (employee) => {
                  setSelectedEmployee(null);
                  setUserToResetPassword(employee);
                }
              : undefined
          }
        />
      )}

      {allowDirectReset && userToResetPassword && (
        <AdminResetPasswordModal
          user={userToResetPassword}
          onClose={() => setUserToResetPassword(null)}
          onSuccess={() => setRefreshTrigger((t) => t + 1)}
        />
      )}

      {showAddModal && (
        <AddEmployeeModal
          roles={roles}
          loadingRoles={loadingRoles}
          onClose={() => setShowAddModal(false)}
          onSubmit={handleCreateEmployee}
        />
      )}

      {showEditModal && employeeToEdit && (
        <EditUserModal
          employee={employeeToEdit}
          roles={roles}
          loadingRoles={loadingRoles}
          onClose={() => {
            setShowEditModal(false);
            setEmployeeToEdit(null);
          }}
          onSubmit={(payload) =>
            handleUpdateEmployee(employeeToEdit.id, payload)
          }
        />
      )}
    </div>
  );
};

export default EmployeeMasterData;
