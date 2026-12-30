"use client";

import React, { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useRolesStore } from "../../../../../../store/super-admin/useRolesStore";
import { getModules, editRolePermissions } from "../../../../../../api/super-admin/index";
import Link from "next/link";
import { ChevronLeft, Save, X, Check, AlertCircle } from "lucide-react";
import { toast } from "react-hot-toast";

interface Module {
    id: string;
    code: string;
    name: string;
    description?: string;
    isActive: boolean;
}

interface AssignedModule {
    id: string;
    moduleCode: string;
    canRead: boolean;
    canWrite: boolean;
    createdAt: string;
}

interface ModulePermissionPayload {
    module: string; // This should be the module CODE (e.g., "AUTH", "ROLE_MANAGEMENT")
    canRead: boolean;
    canWrite: boolean;
}

export default function EditRolePage() {
    const params = useParams();
    const router = useRouter();
    const { roles, loading, fetchRolesWithModule } = useRolesStore();

    const [allModules, setAllModules] = useState<Module[]>([]);
    const [loadingModules, setLoadingModules] = useState(false);
    const [saving, setSaving] = useState(false);
    // Use moduleCode as key instead of module ID
    const [roleModules, setRoleModules] = useState<Record<string, { canRead: boolean; canWrite: boolean }>>({});
    const [isClient, setIsClient] = useState(false);

    // List of valid module codes from the API error
    const validModuleCodes = [
        "AUTH", "ROLE_MANAGEMENT", "AUDIT_LOGS", "WORKFLOW_ENGINE", "APPROVALS", "NOTIFICATIONS",
        "DASHBOARDS", "REPORTING_ANALYTICS", "EMPLOYEE_MASTER_DATA", "CANDIDATE_MANAGEMENT",
        "OFFER_MANAGEMENT", "ONBOARDING_LOCAL", "ONBOARDING_EXPAT", "ONBOARDING_APPROVALS",
        "VISA_MANAGEMENT", "VISA_APPLICATIONS", "VISA_APPROVALS", "POEA_PROCESSING", "HEALTH_CHECK",
        "PCEC_SUBMISSIONS", "DIE_SUBMISSIONS", "DEPENDENT_MANAGEMENT", "EMPLOYEE_CONTRACT_MANAGEMENT",
        "TEMPLATE_ENGINE", "DOCUMENT_UPLOADS", "WORK_ORDERS", "VISA_BILLING", "PETTY_CASH",
        "PETTY_CASH_APPROVALS", "TRUST_RECEIPT", "RECEIPT_MANAGEMENT", "FOREX_RATE", "RECONCILIATION_REPORTS",
        "CORE_HRIS_OPERATIONS", "EMPLOYEE_SELF_SERVICE", "PROBATION_TRACKING", "PAYROLL_RULES_ENGINE",
        "ATTENDANCE_INPUTS", "SHIFT_ROSTER", "STATUTORY_CONFIG", "PAYROLL_PROCESSING", "PAYROLL_APPROVALS",
        "PAYROLL_COMPLIANCE", "PAYROLL_ADJUSTMENTS", "PAYROLL_REPORTS", "PAYSLIPS", "BANK_FILE_GENERATION"
    ];

    useEffect(() => {
        setIsClient(true);
    }, []);

    useEffect(() => {
        if (roles.length === 0) {
            fetchRolesWithModule();
        }
    }, [roles.length, fetchRolesWithModule]);

    useEffect(() => {
        fetchAllModules();
    }, []);

    const role = roles.find((r) => r.roleId === params.id);

    useEffect(() => {
        if (role?.modules && allModules.length > 0) {
            // console.log("Role modules from API:", role.modules);
            // console.log("All modules loaded:", allModules);

            // Initialize roleModules state with current permissions
            const initialPermissions: Record<string, { canRead: boolean; canWrite: boolean }> = {};

            // Create a map of module codes to their data for easy lookup
            const moduleByCode: Record<string, Module> = {};
            allModules.forEach(module => {
                moduleByCode[module.code] = module;
            });

            // Initialize permissions using moduleCode as the key
            role.modules.forEach((module: AssignedModule) => {
                const moduleCode = module.moduleCode;
                if (moduleCode) {
                    initialPermissions[moduleCode] = {
                        canRead: module.canRead,
                        canWrite: module.canWrite,
                    };
                }
            });

            // console.log("Initial permissions by moduleCode:", initialPermissions);
            setRoleModules(initialPermissions);
        }
    }, [role, allModules]);

    const fetchAllModules = async () => {
        setLoadingModules(true);
        try {
            const response = await getModules();
            // console.log("getModules API response:", response);

            let modules: any[] = [];

            // Handle different response structures
            if (Array.isArray(response)) {
                modules = response;
            } else if (response && Array.isArray(response.data)) {
                modules = response.data;
            } else if (response && Array.isArray(response.modules)) {
                modules = response.modules;
            } else if (response && response.success && Array.isArray(response.data)) {
                modules = response.data;
            }

            // Transform modules to ensure consistent structure
            const transformedModules = modules.map(module => {
                // Handle different field names from API
                const code = module.moduleCode || module.code || '';
                const name = module.moduleName || module.name || '';
                const id = module.id || module.moduleId || code; // Use code as fallback ID

                return {
                    id: id,
                    code: code.toUpperCase(), // Convert to uppercase to match API expectations
                    name: name,
                    description: module.description || '',
                    isActive: module.isActive !== undefined ? module.isActive : true,
                };
            })
                .filter(module => module.code) // Only keep modules with a code
                .filter(module => validModuleCodes.includes(module.code)); // Only keep valid modules

            // console.log("Transformed modules:", transformedModules);
            // console.log("Filtered out modules:", modules.filter(module => {
            //     const code = (module.moduleCode || module.code || '').toUpperCase();
            //     return !validModuleCodes.includes(code);
            // }).map(m => m.moduleCode || m.code));

            setAllModules(transformedModules);
        } catch (error) {
            console.error("Error fetching modules:", error);
            toast.error("Failed to load modules");
            setAllModules([]);
        } finally {
            setLoadingModules(false);
        }
    };

    const togglePermission = (moduleCode: string, permissionType: 'canRead' | 'canWrite') => {
        setRoleModules(prev => ({
            ...prev,
            [moduleCode]: {
                ...prev[moduleCode],
                [permissionType]: !prev[moduleCode]?.[permissionType]
            }
        }));
    };

    const addModule = (moduleCode: string) => {
        if (!roleModules[moduleCode]) {
            setRoleModules(prev => ({
                ...prev,
                [moduleCode]: { canRead: true, canWrite: false }
            }));
        }
    };

    const removeModule = (moduleCode: string) => {
        //   console.log("Removing module:", moduleCode);
        //   console.log("Current roleModules before removal:", roleModules);

        setRoleModules(prev => {
            const newState = { ...prev };
            delete newState[moduleCode];
            // console.log("New state after removal:", newState);
            return newState;
        });
    };

    const handleSave = async () => {
        if (!role) return;

        setSaving(true);

        try {
            // Build modules array for the API payload
            const modulesPayload = Object.entries(roleModules).map(
                ([moduleCode, perms]) => ({
                    moduleCode: moduleCode, // This should match the backend expectation
                    canRead: perms.canRead,
                    canWrite: perms.canWrite,
                })
            );

            // // Debug the payload structure
            // console.log("=== DEBUG PAYLOAD ===");
            // console.log("Role ID:", role.roleId);
            // console.log("Number of modules:", modulesPayload.length);
            // console.log("First module sample:", modulesPayload[0]);
            // console.log("Full payload:", {
            //   roleId: role.roleId,
            //   modules: modulesPayload,
            // });

            // Call the API using your existing editRolePermissions function
            const response = await editRolePermissions({
                roleId: role.roleId,
                modules: modulesPayload,
            });

            // console.log("Save response:", response);

            if (response.success) {
                toast.success("Permissions updated successfully!");
                // Refresh role data
                await fetchRolesWithModule();
                // Navigate back after a short delay
                setTimeout(() => {
                    router.push(`/super-admin/roles/${role.roleId}`);
                }, 1000);
            } else {
                toast.error(response.message || "Failed to update permissions");

                // Log detailed error information if available
                if (response.error) {
                    console.error("API Error:", response.error);
                }
                if (response.errors) {
                    console.error("Validation Errors:", response.errors);
                }
            }
        } catch (error: any) {
            console.error("Error updating permissions:", error);

            // More detailed error handling
            if (error.response) {
                // The request was made and the server responded with a status code
                // that falls out of the range of 2xx
                //   console.error("Error data:", error.response.data);
                //   console.error("Error status:", error.response.status);
                //   console.error("Error headers:", error.response.headers);

                // Try to extract error message from response
                const errorMessage = error.response.data?.message ||
                    error.response.data?.error ||
                    "Failed to update permissions";
                toast.error(errorMessage);
            } else if (error.request) {
                // The request was made but no response was received
                console.error("No response received:", error.request);
                toast.error("No response from server. Please check your connection.");
            } else {
                // Something happened in setting up the request that triggered an Error
                console.error("Error message:", error.message);
                toast.error("Failed to update permissions");
            }
        } finally {
            setSaving(false);
        }
    };

    if (loading || loadingModules) {
        return (
            <div className="max-w-6xl mx-auto p-4">
                <div className="p-8 text-center">
                    <p className="text-gray-600">Loading...</p>
                </div>
            </div>
        );
    }

    if (!role) {
        return (
            <div className="max-w-6xl mx-auto p-4">
                <div className="p-8 text-center">
                    <h2 className="text-xl font-bold text-gray-900 mt-4">Role Not Found</h2>
                    <Link
                        href="/super-admin/roles"
                        className="inline-flex items-center mt-4 text-blue-600 hover:text-blue-800"
                    >
                        <ChevronLeft size={20} className="mr-1" />
                        Back to Roles
                    </Link>
                </div>
            </div>
        );
    }

    // Get assigned modules - filter allModules where module.code is in roleModules
    const assignedModules = allModules
        .filter(module => roleModules[module.code])
        .map(module => ({
            ...module,
            canRead: roleModules[module.code]?.canRead || false,
            canWrite: roleModules[module.code]?.canWrite || false
        }));

    // Get available modules - allModules not in roleModules
    const availableModules = allModules.filter(module => !roleModules[module.code]);

    // console.log("Debug Info:");
    // console.log("- All modules count:", allModules.length);
    // console.log("- Valid module codes count:", validModuleCodes.length);
    // console.log("- Role modules (permissions) count:", Object.keys(roleModules).length);
    // console.log("- Assigned modules count:", assignedModules.length);
    // console.log("- Available modules count:", availableModules.length);
    // console.log("- Current role modules from API:", role?.modules?.map(m => ({ code: m.moduleCode, id: m.id })));
    // console.log("- Sample of assigned modules:", assignedModules.slice(0, 3).map(m => m.code));

    return (
        <div className="max-w-6xl mx-auto p-4">

            {/* Back Button */}
            <div className="mb-6">
                <Link
                    href={`/super-admin/roles/${role.roleId}`}
                    className="inline-flex items-center text-blue-600 hover:text-blue-800"
                >
                    <ChevronLeft size={20} className="mr-1" />
                    Back to Role Details
                </Link>
            </div>

            {/* Header */}
            <div className="bg-white rounded-lg shadow p-6 mb-6">
                <div className="flex justify-between items-start mb-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 mb-2">
                            Edit Permissions - {role.role}
                        </h1>
                        <p className="text-gray-600">
                            Modify module permissions for this role
                        </p>
                    </div>

                    <div className="flex space-x-3">
                        <button
                            onClick={() => router.push(`/super-admin/roles/${role.roleId}`)}
                            className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 flex items-center"
                            disabled={saving}
                        >
                            <X size={18} className="mr-2" />
                            Cancel
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={saving}
                            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {saving ? (
                                <>
                                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                                    Saving...
                                </>
                            ) : (
                                <>
                                    <Save size={18} className="mr-2" />
                                    Save Changes
                                </>
                            )}
                        </button>
                    </div>
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
                    <div className="flex items-start">
                        <AlertCircle size={20} className="text-blue-600 mr-2 mt-0.5" />
                        <div>
                            <p className="text-blue-800 font-medium">Note:</p>
                            <p className="text-blue-700 text-sm">
                                Changes will affect all users with this role. Toggle permissions for each module.
                                Removing a module will revoke all permissions for that module.
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Assigned Modules Section */}
            <div className="bg-white rounded-lg shadow p-6 mb-6">
                <h2 className="text-xl font-bold text-gray-900 mb-4">
                    Assigned Modules ({assignedModules.length})
                </h2>

                {assignedModules.length === 0 ? (
                    <div className="text-center py-8">
                        <p className="text-gray-500">No modules assigned to this role.</p>
                        <p className="text-sm text-gray-400 mt-2">
                            Click on modules in the "Available Modules" section to assign them.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {assignedModules.map((module) => (
                            <div key={module.code} className="border border-gray-200 rounded-lg p-4 hover:border-blue-300 transition-colors">
                                <div className="flex justify-between items-start mb-4">
                                    <div>
                                        <h3 className="font-semibold text-gray-900">{module.code}</h3>
                                        <p className="text-sm text-gray-600">{module.name}</p>
                                        {module.description && (
                                            <p className="text-sm text-gray-500 mt-1">{module.description}</p>
                                        )}
                                    </div>
                                    <button
                                        onClick={() => removeModule(module.code)}
                                        className="text-red-600 hover:text-red-800 p-1"
                                        title="Remove module"
                                    >
                                        <X size={20} />
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="flex items-center space-x-3 cursor-pointer">
                                            <div className="relative">
                                                <input
                                                    type="checkbox"
                                                    checked={roleModules[module.code]?.canRead || false}
                                                    onChange={() => togglePermission(module.code, 'canRead')}
                                                    className="sr-only"
                                                />
                                                <div className={`w-10 h-6 rounded-full transition-colors ${roleModules[module.code]?.canRead ? 'bg-blue-600' : 'bg-gray-300'}`}>
                                                    <div className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${roleModules[module.code]?.canRead ? 'transform translate-x-4' : ''}`} />
                                                </div>
                                            </div>
                                            <span className="text-gray-700">Read Permission</span>
                                            {roleModules[module.code]?.canRead && (
                                                <Check size={16} className="text-green-600" />
                                            )}
                                        </label>
                                        <p className="text-xs text-gray-500 ml-12 mt-1">
                                            Allows viewing and reading data from this module
                                        </p>
                                    </div>

                                    <div>
                                        <label className="flex items-center space-x-3 cursor-pointer">
                                            <div className="relative">
                                                <input
                                                    type="checkbox"
                                                    checked={roleModules[module.code]?.canWrite || false}
                                                    onChange={() => togglePermission(module.code, 'canWrite')}
                                                    className="sr-only"
                                                    disabled={!roleModules[module.code]?.canRead}
                                                />
                                                <div className={`w-10 h-6 rounded-full transition-colors ${roleModules[module.code]?.canWrite ? 'bg-green-600' : 'bg-gray-300'} ${!roleModules[module.code]?.canRead ? 'opacity-50 cursor-not-allowed' : ''}`}>
                                                    <div className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${roleModules[module.code]?.canWrite ? 'transform translate-x-4' : ''}`} />
                                                </div>
                                            </div>
                                            <span className={`${!roleModules[module.code]?.canRead ? 'text-gray-400' : 'text-gray-700'}`}>
                                                Write Permission
                                            </span>
                                            {roleModules[module.code]?.canWrite && (
                                                <Check size={16} className="text-green-600" />
                                            )}
                                        </label>
                                        <p className="text-xs text-gray-500 ml-12 mt-1">
                                            Allows creating, editing, and deleting data in this module
                                        </p>
                                        {!roleModules[module.code]?.canRead && (
                                            <p className="text-xs text-red-500 ml-12 mt-1">
                                                Enable read permission first
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Available Modules Section */}
            <div className="bg-white rounded-lg shadow p-6">
                <h2 className="text-xl font-bold text-gray-900 mb-4">
                    Available Modules ({availableModules.length})
                </h2>

                {availableModules.length === 0 ? (
                    <p className="text-gray-500">All modules are already assigned.</p>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {availableModules.map((module) => (
                            <div
                                key={module.code}
                                className="border border-gray-200 rounded-lg p-4 hover:border-blue-300 hover:bg-blue-50 transition-colors cursor-pointer"
                                onClick={() => addModule(module.code)}
                            >
                                <div className="flex justify-between items-start">
                                    <div>
                                        <h3 className="font-medium text-gray-900">{module.code}</h3>
                                        <p className="text-sm text-gray-600">{module.name}</p>
                                        {module.description && (
                                            <p className="text-sm text-gray-500 mt-2 line-clamp-2">
                                                {module.description}
                                            </p>
                                        )}
                                        <div className="mt-2 text-xs text-gray-500">
                                            Status: {module.isActive ? (
                                                <span className="text-green-600">Active</span>
                                            ) : (
                                                <span className="text-red-600">Inactive</span>
                                            )}
                                        </div>
                                    </div>
                                    <div className="text-blue-600">
                                        <Check size={20} />
                                    </div>
                                </div>
                                <div className="mt-4 pt-4 border-t border-gray-100">
                                    <p className="text-xs text-gray-500">
                                        Click to assign with default permissions (Read: Yes, Write: No)
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}