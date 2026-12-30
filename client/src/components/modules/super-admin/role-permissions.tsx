"use client";

import { useState } from "react";

const modules = [
  "EMPLOYEE_MASTER_DATA",
  "ONBOARDING_VISA_PROCESSING",
  "PAYROLL_PROCESSING",
  "AUDIT_LOGS",
];

export default function RolePermissions() {
  const [permissions, setPermissions] = useState(
    modules.map((m) => ({
      moduleCode: m,
      canRead: true,
      canWrite: false,
    }))
  );

  const toggle = (i: number, key: "canRead" | "canWrite") => {
    const updated = [...permissions];
    updated[i][key] = !updated[i][key];

    if (key === "canWrite" && updated[i].canWrite) {
      updated[i].canRead = true;
    }

    setPermissions(updated);
  };

  return (
    <div className="bg-white rounded-xl shadow p-6">
      <h2 className="text-lg font-semibold mb-4">Module Permissions</h2>

      <table className="w-full">
        <thead className="bg-gray-50">
          <tr>
            <th className="p-3 text-left">Module</th>
            <th className="p-3 text-center">Read</th>
            <th className="p-3 text-center">Write</th>
          </tr>
        </thead>
        <tbody>
          {permissions.map((p, i) => (
            <tr key={p.moduleCode} className="border-t">
              <td className="p-3">{p.moduleCode}</td>
              <td className="p-3 text-center">
                <input
                  type="checkbox"
                  checked={p.canRead}
                  onChange={() => toggle(i, "canRead")}
                />
              </td>
              <td className="p-3 text-center">
                <input
                  type="checkbox"
                  checked={p.canWrite}
                  onChange={() => toggle(i, "canWrite")}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <button className="mt-4 px-6 py-2 bg-blue-600 text-white rounded-lg">
        Save Permissions
      </button>
    </div>
  );
}
