"use client";

import React, { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { Plus, Pencil, Trash2, Briefcase, ChevronDown, ChevronUp, Loader2, X } from "lucide-react";
import {
  getAdminDepartments,
  createAdminDepartment,
  createAdminDesignation,
  updateAdminDesignation,
  deleteAdminDesignation,
  type Department,
  type Designation,
} from "@/api/super-admin";

const LEVELS = ["JUNIOR", "ENTRY_MID", "SENIOR"] as const;
type Level = (typeof LEVELS)[number];

const LEVEL_LABELS: Record<Level, string> = {
  JUNIOR: "Junior",
  ENTRY_MID: "Entry / Mid",
  SENIOR: "Senior",
};

const LEVEL_COLORS: Record<Level, string> = {
  JUNIOR: "bg-green-100 text-green-700",
  ENTRY_MID: "bg-blue-100 text-blue-700",
  SENIOR: "bg-purple-100 text-purple-700",
};

interface FormState {
  title: string;
  level: Level;
}

interface ModalState {
  open: boolean;
  departmentId: string;
  departmentName: string;
  designation: Designation | null;
}

export default function DesignationsPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");

  const [modal, setModal] = useState<ModalState>({
    open: false,
    departmentId: "",
    departmentName: "",
    designation: null,
  });
  const [form, setForm] = useState<FormState>({ title: "", level: "JUNIOR" });
  const [submitting, setSubmitting] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState<{
    open: boolean;
    designation: Designation | null;
  }>({ open: false, designation: null });
  const [deleting, setDeleting] = useState(false);

  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [deptName, setDeptName] = useState("");
  const [deptSubmitting, setDeptSubmitting] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const data = await getAdminDepartments();
      setDepartments(data);
      // Expand all by default
      const all: Record<string, boolean> = {};
      data.forEach((d) => (all[d.id] = true));
      setExpanded(all);
    } catch {
      toast.error("Failed to load departments");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openAddDept = () => {
    setDeptName("");
    setDeptModalOpen(true);
  };

  const closeAddDept = () => {
    if (deptSubmitting) return;
    setDeptModalOpen(false);
    setDeptName("");
  };

  const handleDeptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = deptName.trim();
    if (!trimmed) {
      toast.error("Department name is required");
      return;
    }
    try {
      setDeptSubmitting(true);
      const newDept = await createAdminDepartment({ name: trimmed });
      toast.success("Department added successfully");
      closeAddDept();
      await load();
      if (newDept?.id) {
        setExpanded((prev) => ({ ...prev, [newDept.id]: true }));
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to create department");
    } finally {
      setDeptSubmitting(false);
    }
  };

  const openAdd = (dept: Department) => {
    setForm({ title: "", level: "JUNIOR" });
    setModal({ open: true, departmentId: dept.id, departmentName: dept.name, designation: null });
  };

  const openEdit = (dept: Department, desig: Designation) => {
    setForm({ title: desig.title, level: desig.level });
    setModal({ open: true, departmentId: dept.id, departmentName: dept.name, designation: desig });
  };

  const closeModal = () => {
    if (submitting) return;
    setModal((m) => ({ ...m, open: false }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error("Title is required");
      return;
    }
    try {
      setSubmitting(true);
      if (modal.designation) {
        await updateAdminDesignation(modal.designation.id, form);
        toast.success("Designation updated");
      } else {
        await createAdminDesignation(modal.departmentId, form);
        toast.success("Designation added");
      }
      closeModal();
      await load();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm.designation) return;
    try {
      setDeleting(true);
      await deleteAdminDesignation(deleteConfirm.designation.id);
      toast.success("Designation deleted");
      setDeleteConfirm({ open: false, designation: null });
      await load();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete");
    } finally {
      setDeleting(false);
    }
  };

  // PP-909: the search also looks at designation titles. A department whose own name matches
  // is shown in full; otherwise it is shown, opened, with only the designations that match.
  const q = search.trim().toLowerCase();
  const norm = (s: string) => s.replace(/_/g, " ").toLowerCase();
  const filtered = !q
    ? departments
    : departments.flatMap((d) => {
        if (norm(d.name).includes(q)) return [d];
        const hits = d.designations.filter((x) => norm(x.title).includes(q));
        return hits.length ? [{ ...d, designations: hits }] : [];
      });
  const isOpen = (d: Department) => !!expanded[d.id] || (!!q && !norm(d.name).includes(q));
  const designationCount = (d: Department) =>
    departments.find((x) => x.id === d.id)?.designations.length ?? d.designations.length;

  const totalDesignations = departments.reduce((s, d) => s + d.designations.length, 0);

  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Departments & Designations</h1>
          <p className="text-gray-500 mt-1 text-sm">
            {departments.length} departments · {totalDesignations} designations
          </p>
        </div>
        <button
          onClick={openAddDept}
          className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white text-sm font-medium rounded-lg hover:bg-gray-800 transition-colors shadow-sm"
        >
          <Plus size={16} />
          Add Department
        </button>
      </div>

      {/* Search */}
      <div className="mb-6">
        <input
          type="text"
          placeholder="Search departments or designations..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-sm px-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
        />
      </div>

      {loading && (
        <div className="flex items-center justify-center py-20 text-gray-400">
          <Loader2 className="animate-spin mr-2" size={20} />
          Loading departments…
        </div>
      )}

      {!loading && filtered.length === 0 && (
        <div className="bg-white rounded-xl shadow p-10 text-center text-gray-400">
          No departments found.
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <div className="space-y-4">
          {filtered.map((dept) => (
            <div key={dept.id} className="bg-white rounded-xl shadow overflow-hidden">
              {/* Department header */}
              <div
                className="flex items-center justify-between px-6 py-4 cursor-pointer hover:bg-gray-50 transition-colors"
                onClick={() => setExpanded((e) => ({ ...e, [dept.id]: !e[dept.id] }))}
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-gray-100 flex items-center justify-center">
                    <Briefcase size={18} className="text-gray-600" />
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900">{dept.name.replace(/_/g, " ")}</p>
                    <p className="text-xs text-gray-400">
                      {designationCount(dept)} designation{designationCount(dept) !== 1 ? "s" : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openAdd(dept);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-900 text-white text-xs font-medium rounded-lg hover:bg-gray-700 transition-colors"
                  >
                    <Plus size={14} />
                    Add Designation
                  </button>
                  {isOpen(dept) ? (
                    <ChevronUp size={18} className="text-gray-400" />
                  ) : (
                    <ChevronDown size={18} className="text-gray-400" />
                  )}
                </div>
              </div>

              {/* Designations list */}
              {isOpen(dept) && (
                <div className="border-t border-gray-100">
                  {dept.designations.length === 0 ? (
                    <p className="px-6 py-4 text-sm text-gray-400 italic">
                      No designations yet. Click "Add Designation" to create one.
                    </p>
                  ) : (
                    <ul className="divide-y divide-gray-50">
                      {dept.designations.map((desig) => (
                        <li
                          key={desig.id}
                          className="flex items-center justify-between px-6 py-3 hover:bg-gray-50 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`text-xs font-medium px-2.5 py-0.5 rounded-full ${LEVEL_COLORS[desig.level]}`}
                            >
                              {LEVEL_LABELS[desig.level]}
                            </span>
                            <span className="text-sm text-gray-800">{desig.title}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => openEdit(dept, desig)}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                              title="Edit designation"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              onClick={() => setDeleteConfirm({ open: true, designation: desig })}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                              title="Delete designation"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {modal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-gray-900">
                {modal.designation ? "Edit Designation" : "Add Designation"}
              </h2>
              <button
                onClick={closeModal}
                className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-sm text-gray-500 mb-4">
              Department:{" "}
              <span className="font-medium text-gray-700">
                {modal.departmentName.replace(/_/g, " ")}
              </span>
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Software Engineer"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
                  disabled={submitting}
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Level <span className="text-red-500">*</span>
                </label>
                <div className="flex gap-2">
                  {LEVELS.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, level: lvl }))}
                      disabled={submitting}
                      className={`flex-1 py-2 rounded-lg border text-xs font-medium transition-colors ${
                        form.level === lvl
                          ? "border-gray-900 bg-gray-900 text-white"
                          : "border-gray-200 text-gray-600 hover:border-gray-400"
                      }`}
                    >
                      {LEVEL_LABELS[lvl]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="flex-1 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-700 transition-colors flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 size={14} className="animate-spin" />}
                  {modal.designation ? "Save Changes" : "Add Designation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deleteConfirm.open && deleteConfirm.designation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm mx-4 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-2">Delete Designation</h2>
            <p className="text-sm text-gray-500 mb-6">
              Are you sure you want to delete{" "}
              <span className="font-medium text-gray-700">
                "{deleteConfirm.designation.title}"
              </span>
              ? This action cannot be undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteConfirm({ open: false, designation: null })}
                disabled={deleting}
                className="flex-1 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors flex items-center justify-center gap-2"
              >
                {deleting && <Loader2 size={14} className="animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Add Department Modal */}
      {deptModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-gray-900">Add Department</h2>
              <button
                onClick={closeAddDept}
                disabled={deptSubmitting}
                className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleDeptSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Department Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  placeholder="e.g. Information Technology"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
                  disabled={deptSubmitting}
                  autoFocus
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeAddDept}
                  disabled={deptSubmitting}
                  className="flex-1 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deptSubmitting}
                  className="flex-1 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-700 transition-colors flex items-center justify-center gap-2"
                >
                  {deptSubmitting && <Loader2 size={14} className="animate-spin" />}
                  Add Department
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
