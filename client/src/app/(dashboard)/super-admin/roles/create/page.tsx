"use client";

import { createRoles, getAllModules } from "@/api/super-admin";
import { useState, useEffect } from "react";

interface Module {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  description: string;
}

const RoleCreationPage: React.FC = () => {
  const [modules, setModules] = useState<Module[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Role form state
  const [roleName, setRoleName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [isSystemRole, setIsSystemRole] = useState(true);
  
  // Module permissions state
  const [modulePermissions, setModulePermissions] = useState<
    Record<string, { canRead: boolean; canWrite: boolean }>
  >({});
  
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    fetchModules();
  }, []);

  const fetchModules = async () => {
    try {
      setLoading(true);
      const response = await getAllModules();

      if (response?.success) {
        setModules(response.data);
        // Initialize all modules with no permissions
        const initialPermissions: Record<string, { canRead: boolean; canWrite: boolean }> = {};
        response.data.forEach((module: Module) => {
          initialPermissions[module.code] = {
            canRead: false,
            canWrite: false,
          };
        });
        setModulePermissions(initialPermissions);
      } else {
        throw new Error(response?.message || "Failed to fetch modules");
      }
    } catch (error: any) {
      console.error("Error fetching modules:", error);
      setError(error?.message || "Failed to fetch modules. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handlePermissionChange = (
    moduleCode: string,
    permissionType: "canRead" | "canWrite",
    value: boolean
  ) => {
    setModulePermissions((prev) => {
      const updated = { ...prev };
      
      if (!updated[moduleCode]) {
        updated[moduleCode] = { canRead: false, canWrite: false };
      }
      
      updated[moduleCode] = {
        ...updated[moduleCode],
        [permissionType]: value,
      };
      
      // Auto-adjust dependencies
      if (permissionType === "canWrite" && value === true) {
        updated[moduleCode].canRead = true;
      }
      if (permissionType === "canRead" && value === false) {
        updated[moduleCode].canWrite = false;
      }
      
      return updated;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!roleName.trim()) {
      alert("Please enter a role name");
      return;
    }
    
    if (!roleDescription.trim()) {
      alert("Please enter a role description");
      return;
    }

    try {
      setSubmitting(true);
      
      // Filter modules with at least one permission
      const modulesWithPermissions = Object.entries(modulePermissions)
        .filter(([_, perms]) => perms.canRead || perms.canWrite)
        .map(([moduleCode, perms]) => ({
          moduleCode,
          canRead: perms.canRead,
          canWrite: perms.canWrite,
        }));
      
      const roleData = {
        role: roleName.trim(),
        displayName: displayName.trim(),
        description: roleDescription.trim(),
        isSystemRole,
        modules: modulesWithPermissions,
      };

      const response = await createRoles(roleData);
      
      if (response?.success) {
        setSuccess(true);
        // Reset form
        setRoleName("");
        setDisplayName("");
        setRoleDescription("");
        setIsSystemRole(true);
        
        // Reset all permissions
        const resetPermissions: Record<string, { canRead: boolean; canWrite: boolean }> = {};
        modules.forEach((module) => {
          resetPermissions[module.code] = {
            canRead: false,
            canWrite: false,
          };
        });
        setModulePermissions(resetPermissions);
        
        // Hide success message after 3 seconds
        setTimeout(() => setSuccess(false), 3000);
      } else {
        alert(response?.message || "Failed to create role");
      }
    } catch (error: any) {
      console.error("Error creating role:", error);
      alert(error?.message || "An error occurred while creating the role");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-lg text-gray-600">Loading modules...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-red-600">{error}</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">Create New Role</h1>
          <p className="text-gray-600 mt-2">
            Configure role permissions for system modules
          </p>
        </div>

        {/* Success Message */}
        {success && (
          <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg">
            <p className="text-green-700 font-medium">
              Role created successfully!
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Role Details Card */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
            <h2 className="text-lg font-semibold text-gray-800 mb-6">Role Details</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Role Name *
                </label>
                <input
                  type="text"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="e.g., FINANCE_TEAM"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Display Name *
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="e.g., Finance Team"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Description *
                </label>
                <input
                  type="text"
                  value={roleDescription}
                  onChange={(e) => setRoleDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="e.g., Finance team member handling payroll, invoices, and approvals"
                  required
                />
              </div>
            </div>
            
            <div className="mt-6">
              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={isSystemRole}
                  onChange={(e) => setIsSystemRole(e.target.checked)}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <span className="ml-2 text-sm text-gray-700">
                  This is a system role
                </span>
              </label>
            </div>
          </div>

          {/* Module Permissions Card */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-lg font-semibold text-gray-800">Module Permissions</h2>
              <div className="text-sm text-gray-500">
                {modules.length} modules available
              </div>
            </div>

            {/* Modules Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[600px] overflow-y-auto p-2">
              {modules.map((module) => {
                const permissions = modulePermissions[module.code] || { canRead: false, canWrite: false };
                
                return (
                  <div
                    key={module.id}
                    className="border border-gray-200 rounded-lg p-4 hover:border-gray-300 transition-colors"
                  >
                    <div className="mb-3">
                      <div className="flex justify-between items-start mb-2">
                        <h3 className="font-medium text-gray-900">
                          {module.name}
                        </h3>
                        <span className={`px-2 py-1 text-xs rounded-full ${
                          module.isActive
                            ? "bg-green-100 text-green-800"
                            : "bg-gray-100 text-gray-800"
                        }`}>
                          {module.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mb-1">{module.code}</p>
                      <p className="text-sm text-gray-600 line-clamp-2">
                        {module.description}
                      </p>
                    </div>

                    {/* Permission Toggles */}
                    <div className="space-y-3 pt-3 border-t border-gray-100">
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-gray-700">Read Access</span>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={permissions.canRead}
                            onChange={(e) =>
                              handlePermissionChange(
                                module.code,
                                "canRead",
                                e.target.checked
                              )
                            }
                            className="sr-only peer"
                          />
                          <div className="w-10 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-5 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                        </label>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-sm text-gray-700">Write Access</span>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={permissions.canWrite}
                            onChange={(e) =>
                              handlePermissionChange(
                                module.code,
                                "canWrite",
                                e.target.checked
                              )
                            }
                            disabled={!permissions.canRead}
                            className="sr-only peer disabled:opacity-50"
                          />
                          <div
                            className={`w-10 h-5 rounded-full peer peer-checked:after:translate-x-5 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:rounded-full after:h-4 after:w-4 after:transition-all ${
                              permissions.canRead
                                ? "bg-gray-200 peer-checked:bg-blue-600"
                                : "bg-gray-100 cursor-not-allowed"
                            }`}
                          ></div>
                        </label>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Summary & Submit */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="text-sm text-gray-600">
                <div className="font-medium text-gray-800 mb-1">Permissions Summary</div>
                <div>
                  Read Access:{" "}
                  <span className="font-medium">
                    {Object.values(modulePermissions).filter(p => p.canRead).length} modules
                  </span>
                </div>
                <div>
                  Write Access:{" "}
                  <span className="font-medium">
                    {Object.values(modulePermissions).filter(p => p.canWrite).length} modules
                  </span>
                </div>
              </div>
              
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors w-full sm:w-auto"
              >
                {submitting ? (
                  <span className="flex items-center justify-center">
                    <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Creating Role...
                  </span>
                ) : (
                  "Create Role"
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default RoleCreationPage;