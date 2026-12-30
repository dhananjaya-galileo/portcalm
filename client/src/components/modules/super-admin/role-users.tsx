"use client";

import { useState } from "react";

const users = [
  { id: "1", name: "Anil Kumar", email: "anil@company.com" },
  { id: "2", name: "Ravi Perera", email: "ravi@company.com" },
];

export default function RoleUsers() {
  const [assignedUsers, setAssignedUsers] = useState(users);

  const removeUser = (id: string) => {
    setAssignedUsers((u) => u.filter((x) => x.id !== id));
  };

  return (
    <div className="bg-white rounded-xl shadow p-6">
      <div className="flex justify-between mb-4">
        <h2 className="text-lg font-semibold">Assigned Users</h2>
        <button className="px-4 py-2 bg-blue-600 text-white rounded-lg">
          + Assign User
        </button>
      </div>

      <table className="w-full">
        <thead className="bg-gray-50">
          <tr>
            <th className="p-3 text-left">Name</th>
            <th className="p-3 text-left">Email</th>
            <th className="p-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody>
          {assignedUsers.map((u) => (
            <tr key={u.id} className="border-t">
              <td className="p-3">{u.name}</td>
              <td className="p-3 text-gray-500">{u.email}</td>
              <td className="p-3 text-right">
                <button
                  onClick={() => removeUser(u.id)}
                  className="text-red-600"
                >
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
