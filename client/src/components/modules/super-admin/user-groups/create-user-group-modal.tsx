"use client";

import React, { useEffect, useState } from "react";
import { X, Users, Search, Loader2, Check } from "lucide-react";
import { ModalPortal } from "@/components/ui/modal-portal";
import { getAllUsers } from "@/api/super-admin";

type UserOption = {
  id: string;
  name: string | null;
  email: string;
  role: string;
};

type Props = {
  onClose: () => void;
  onSubmit: (payload: { name: string; userIds: string[] }) => Promise<void>;
};

export default function CreateUserGroupModal({ onClose, onSubmit }: Props) {
  const [groupName, setGroupName] = useState("");
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<UserOption[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState<Map<string, UserOption>>(new Map());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!search.trim()) {
      setUsers([]);
      return;
    }
    const timeout = setTimeout(async () => {
      try {
        setLoadingUsers(true);
        const res = await getAllUsers({ limit: 20, search });
        setUsers(res?.data ?? []);
      } catch {
        // ignore — search box just shows no results
      } finally {
        setLoadingUsers(false);
      }
    }, 300);
    return () => clearTimeout(timeout);
  }, [search]);

  const toggleUser = (user: UserOption) => {
    setSelectedUsers((prev) => {
      const next = new Map(prev);
      if (next.has(user.id)) next.delete(user.id);
      else next.set(user.id, user);
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) {
      return;
    }
    if (selectedUsers.size < 2) {
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({ name: groupName.trim(), userIds: [...selectedUsers.keys()] });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg">
          <div className="p-6 border-b border-gray-100 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-gray-800">Create User Group</h2>
              <p className="text-sm text-gray-500 mt-1">
                Group accounts that belong to the same person
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              aria-label="Close"
            >
              <X size={20} className="text-gray-500" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                <Users size={16} />
                Group Name *
              </label>
              <input
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                placeholder="e.g. John Doe (3 accounts)"
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">
                Select Accounts * ({selectedUsers.size} selected, minimum 2)
              </label>
              <div className="relative">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full px-4 py-2.5 pl-10 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  placeholder="Search by name or email"
                />
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              </div>

              {selectedUsers.size > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {[...selectedUsers.values()].map((u) => (
                    <span
                      key={u.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 text-xs rounded-full"
                    >
                      {u.name || u.email}
                      <button
                        type="button"
                        onClick={() => toggleUser(u)}
                        className="hover:text-blue-900"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="border border-gray-200 rounded-xl max-h-64 overflow-y-auto divide-y divide-gray-100">
                {loadingUsers ? (
                  <div className="p-4 flex items-center justify-center text-gray-400">
                    <Loader2 size={18} className="animate-spin" />
                  </div>
                ) : users.length === 0 ? (
                  <div className="p-4 text-sm text-gray-400 text-center">
                    {search.trim() ? "No users found" : "Search to find accounts"}
                  </div>
                ) : (
                  users.map((u) => {
                    const isSelected = selectedUsers.has(u.id);
                    return (
                      <button
                        type="button"
                        key={u.id}
                        onClick={() => toggleUser(u)}
                        className={`w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-gray-50 transition-colors ${
                          isSelected ? "bg-blue-50/60" : ""
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">
                            {u.name || "—"}
                          </p>
                          <p className="text-xs text-gray-500 truncate">{u.email}</p>
                        </div>
                        {isSelected && <Check size={16} className="text-blue-600 shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-medium"
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !groupName.trim() || selectedUsers.size < 2}
                className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:from-blue-700 hover:to-blue-800 transition-all font-medium shadow-sm hover:shadow disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Create Group"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
}
