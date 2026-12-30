"use client";

import React, { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { Loader2, Plus, Search, UserMinus, Users2 } from "lucide-react";
import {
  createUserGroup,
  getUserGroups,
  addUsersToGroup,
  removeUserFromGroup,
  getAllUsers,
  UserGroup,
} from "@/api/super-admin";
import CreateUserGroupModal from "./create-user-group-modal";

type GroupMember = UserGroup["users"][number];

function AddMemberToGroup({
  groupId,
  existingMemberIds,
  onAdded,
}: {
  groupId: string;
  existingMemberIds: string[];
  onAdded: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<GroupMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !search.trim()) {
      setResults([]);
      return;
    }
    const timeout = setTimeout(async () => {
      try {
        setLoading(true);
        const res = await getAllUsers({ limit: 20, search });
        const users: GroupMember[] = res?.data ?? [];
        setResults(users.filter((u) => !existingMemberIds.includes(u.id)));
      } catch {
        // ignore — search box just shows no results
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timeout);
  }, [search, open, existingMemberIds]);

  const handleAdd = async (userId: string) => {
    try {
      setAdding(userId);
      await addUsersToGroup(groupId, [userId]);
      toast.success("User added to group");
      setSearch("");
      setResults([]);
      onAdded();
    } catch (err: any) {
      toast.error(err?.message || "Failed to add user to group");
    } finally {
      setAdding(null);
    }
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
      >
        <Plus size={14} />
        Add User
      </button>
    );
  }

  return (
    <div className="mt-2 border border-gray-200 rounded-xl p-3 bg-gray-50/60">
      <div className="relative mb-2">
        <input
          autoFocus
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or email"
          className="w-full px-3 py-2 pl-9 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none bg-white"
        />
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
      </div>

      <div className="max-h-40 overflow-y-auto divide-y divide-gray-100 bg-white rounded-lg border border-gray-100">
        {loading ? (
          <div className="p-3 flex justify-center text-gray-400">
            <Loader2 size={16} className="animate-spin" />
          </div>
        ) : results.length === 0 ? (
          <div className="p-3 text-xs text-gray-400 text-center">
            {search.trim() ? "No users found" : "Search to find accounts"}
          </div>
        ) : (
          results.map((u) => (
            <button
              key={u.id}
              onClick={() => handleAdd(u.id)}
              disabled={adding === u.id}
              className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-gray-50 transition-colors disabled:opacity-50"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">{u.name || "—"}</p>
                <p className="text-xs text-gray-500 truncate">{u.email}</p>
              </div>
              {adding === u.id && <Loader2 size={14} className="animate-spin text-blue-600 shrink-0" />}
            </button>
          ))
        )}
      </div>

      <button
        onClick={() => {
          setOpen(false);
          setSearch("");
          setResults([]);
        }}
        className="mt-2 text-xs text-gray-500 hover:text-gray-700"
      >
        Close
      </button>
    </div>
  );
}

export default function UserGroupsData() {
  const [groups, setGroups] = useState<UserGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);

  const fetchGroups = async () => {
    try {
      setLoading(true);
      const res = await getUserGroups();
      setGroups(res?.data ?? []);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load user groups");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGroups();
  }, []);

  const handleCreateGroup = async (payload: { name: string; userIds: string[] }) => {
    try {
      await createUserGroup(payload);
      toast.success("User group created successfully");
      setShowCreateModal(false);
      fetchGroups();
    } catch (err: any) {
      toast.error(err?.message || "Failed to create user group");
      throw err;
    }
  };

  const handleRemoveMember = async (groupId: string, userId: string) => {
    try {
      setRemovingUserId(userId);
      await removeUserFromGroup(groupId, userId);
      toast.success("User removed from group");
      fetchGroups();
    } catch (err: any) {
      toast.error(err?.message || "Failed to remove user from group");
    } finally {
      setRemovingUserId(null);
    }
  };

  return (
    <div className="p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">User Groups</h1>
          <p className="text-gray-600 mt-1 text-sm">
            Group accounts that belong to the same person so reports count them once
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 text-sm font-medium"
        >
          + Create User Group
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16 text-gray-400">
          <Loader2 size={24} className="animate-spin" />
        </div>
      ) : groups.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-gray-400 border border-dashed border-gray-200 rounded-2xl">
          <Users2 size={32} className="mb-2" />
          <p className="text-sm">No user groups yet</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {groups.map((group) => (
            <div key={group.id} className="bg-white border border-gray-200 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-gray-900">{group.name}</h3>
                <span className="text-xs text-gray-400">
                  {group.users.length} account{group.users.length !== 1 ? "s" : ""}
                </span>
              </div>

              <div className="space-y-1.5">
                {group.users.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between px-3 py-2 bg-gray-50 rounded-lg"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {member.name || "—"}
                      </p>
                      <p className="text-xs text-gray-500 truncate">{member.email}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2 py-0.5 text-[11px] font-medium text-gray-600 bg-gray-200 rounded-full">
                        {member.role}
                      </span>
                      <button
                        onClick={() => handleRemoveMember(group.id, member.id)}
                        disabled={removingUserId === member.id}
                        className="p-1 text-gray-400 hover:text-red-600 transition-colors disabled:opacity-50"
                        aria-label="Remove from group"
                      >
                        {removingUserId === member.id ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <UserMinus size={14} />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <AddMemberToGroup
                groupId={group.id}
                existingMemberIds={group.users.map((u) => u.id)}
                onAdded={fetchGroups}
              />
            </div>
          ))}
        </div>
      )}

      {showCreateModal && (
        <CreateUserGroupModal
          onClose={() => setShowCreateModal(false)}
          onSubmit={handleCreateGroup}
        />
      )}
    </div>
  );
}
