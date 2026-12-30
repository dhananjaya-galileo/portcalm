"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FileText, Loader2, Plus, ToggleLeft, ToggleRight, Pencil, X, Check } from "lucide-react";
import toast from "react-hot-toast";
import {
  getAllLetterTypes,
  createLetterType,
  toggleLetterType,
  updateLetterTypeRoles,
  updateLetterTypeApprover,
} from "@/api/super-admin/officialLetter";
import { OfficialLetterType } from "@/api/employee/officialLetter";
import { OFFICIAL_LETTER_CODE_OPTIONS } from "@/constants/documentTypes";

const REQUESTABLE_ROLES: { value: string; label: string }[] = [
  { value: "EMPLOYEE", label: "Employee" },
  { value: "DIVISION_ER", label: "Division ER" },
  { value: "DIVISION_HEAD", label: "Division Head" },
  { value: "HRBP", label: "HRBP" },
  { value: "HRBP_HEAD", label: "HRBP Head" },
];

const SIGNATORY_ROLES: { value: string; label: string }[] = [
  { value: "SENIOR_MANAGER_HR", label: "Senior Manager HR" },
  { value: "GM", label: "GM" },
  { value: "CEO", label: "CEO" },
  { value: "COO", label: "COO" },
];

function RoleCheckboxes({
  roles,
  selected,
  onChange,
}: {
  roles: { value: string; label: string }[];
  selected: string[];
  onChange: (roles: string[]) => void;
}) {
  const toggle = (role: string) => {
    onChange(
      selected.includes(role) ? selected.filter((r) => r !== role) : [...selected, role],
    );
  };
  return (
    <div className="flex flex-wrap gap-2">
      {roles.map((r) => (
        <button
          key={r.value}
          type="button"
          onClick={() => toggle(r.value)}
          className={`inline-flex items-center gap-1.5 cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
            selected.includes(r.value)
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"
          }`}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}

export default function OfficialLetterTypesPage() {
  const [types, setTypes] = useState<OfficialLetterType[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Create form
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [allowedRoles, setAllowedRoles] = useState<string[]>([]);
  const [approverRole, setApproverRole] = useState<string>("");
  const [creating, setCreating] = useState(false);

  // Edit roles inline
  const [editingRolesId, setEditingRolesId] = useState<string | null>(null);
  const [editRoles, setEditRoles] = useState<string[]>([]);
  const [savingRoles, setSavingRoles] = useState(false);

  // Edit approver inline
  const [editingApproverId, setEditingApproverId] = useState<string | null>(null);
  const [editApproverRole, setEditApproverRole] = useState<string>("");
  const [savingApprover, setSavingApprover] = useState(false);

  useEffect(() => {
    getAllLetterTypes()
      .then((res) => setTypes(res.data ?? []))
      .catch(() => toast.error("Failed to load letter types"))
      .finally(() => setLoading(false));
  }, []);

  const handleCodeChange = (selectedCode: string) => {
    setCode(selectedCode);
    const option = OFFICIAL_LETTER_CODE_OPTIONS.find((o) => o.value === selectedCode);
    if (option) setName(option.label);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) {
      toast.error("Document type is required");
      return;
    }
    if (!name.trim()) {
      toast.error("Display name is required");
      return;
    }
    if (allowedRoles.length === 0) {
      toast.error("Select at least one role that can request this letter type");
      return;
    }
    setCreating(true);
    try {
      const res = await createLetterType({
        name: name.trim(),
        code: code.trim(),
        allowedRoles,
        approverRole: approverRole || undefined,
      });
      toast.success("Letter type created");
      setTypes((prev) => [...prev, res.data]);
      setName("");
      setCode("");
      setAllowedRoles([]);
      setApproverRole("");
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to create letter type");
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (type: OfficialLetterType) => {
    setTogglingId(type.id);
    try {
      const res = await toggleLetterType(type.id, !type.isActive);
      setTypes((prev) => prev.map((t) => (t.id === type.id ? res.data : t)));
      toast.success(`Letter type ${res.data.isActive ? "enabled" : "disabled"}`);
    } catch {
      toast.error("Failed to update letter type");
    } finally {
      setTogglingId(null);
    }
  };

  const startEditRoles = (type: OfficialLetterType) => {
    setEditingRolesId(type.id);
    setEditRoles(type.allowedRoles ?? []);
  };

  const cancelEditRoles = () => {
    setEditingRolesId(null);
    setEditRoles([]);
  };

  const handleSaveRoles = async (typeId: string) => {
    if (editRoles.length === 0) {
      toast.error("Select at least one role");
      return;
    }
    setSavingRoles(true);
    try {
      const res = await updateLetterTypeRoles(typeId, editRoles);
      setTypes((prev) => prev.map((t) => (t.id === typeId ? res.data : t)));
      toast.success("Allowed roles updated");
      setEditingRolesId(null);
    } catch {
      toast.error("Failed to update roles");
    } finally {
      setSavingRoles(false);
    }
  };

  const startEditApprover = (type: OfficialLetterType) => {
    setEditingApproverId(type.id);
    setEditApproverRole(type.approverRole ?? "");
  };

  const cancelEditApprover = () => {
    setEditingApproverId(null);
    setEditApproverRole("");
  };

  const handleSaveApprover = async (typeId: string) => {
    setSavingApprover(true);
    try {
      const res = await updateLetterTypeApprover(typeId, editApproverRole || null);
      setTypes((prev) => prev.map((t) => (t.id === typeId ? res.data : t)));
      toast.success("Approver role updated");
      setEditingApproverId(null);
    } catch {
      toast.error("Failed to update approver role");
    } finally {
      setSavingApprover(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      {/* Page Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-1">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600">
            <FileText className="h-5 w-5 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Official Letter Types</h1>
        </div>
        <p className="text-sm text-gray-500 ml-12">Configure letter types and define who can request or approve them.</p>
      </div>

      {/* Two-column layout */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">

        {/* LEFT: Create Form */}
        <div className="xl:col-span-2">
          <Card className="bg-white shadow-sm border border-gray-200">
            <CardHeader className="pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-50">
                  <Plus className="h-4 w-4 text-blue-600" />
                </div>
                <div>
                  <CardTitle className="text-base font-semibold text-gray-900">Add New Letter Type</CardTitle>
                  <p className="text-xs text-gray-500 mt-0.5">Define roles that can raise a request.</p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="code" className="text-xs font-medium text-gray-700">Document Type</Label>
                  <select
                    id="code"
                    value={code}
                    onChange={(e) => handleCodeChange(e.target.value)}
                    className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                    required
                  >
                    <option value="">Select a document type…</option>
                    {OFFICIAL_LETTER_CODE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="name" className="text-xs font-medium text-gray-700">Display Name</Label>
                  <Input
                    id="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Auto-filled or customise…"
                    className="rounded-lg border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-medium text-gray-700">Who can request this letter?</Label>
                  <div className="rounded-lg bg-gray-50 border border-gray-100 p-3">
                    <RoleCheckboxes roles={REQUESTABLE_ROLES} selected={allowedRoles} onChange={setAllowedRoles} />
                    {allowedRoles.length === 0 && (
                      <p className="text-xs text-amber-500 mt-2">At least one role must be selected.</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="approverRole" className="text-xs font-medium text-gray-700">Who approves &amp; signs?</Label>
                  <select
                    id="approverRole"
                    value={approverRole}
                    onChange={(e) => setApproverRole(e.target.value)}
                    className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  >
                    <option value="">None (no approval required)</option>
                    {SIGNATORY_ROLES.map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </div>

                <Button
                  type="submit"
                  disabled={creating || !name.trim() || !code.trim() || allowedRoles.length === 0}
                  className="w-full bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {creating ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4 mr-2" />
                  )}
                  {creating ? "Creating…" : "Create Letter Type"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* RIGHT: Types List */}
        <div className="xl:col-span-3">
          <Card className="bg-white shadow-sm border border-gray-200">
            <CardHeader className="pb-3 border-b border-gray-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100">
                    <FileText className="h-4 w-4 text-slate-600" />
                  </div>
                  <CardTitle className="text-base font-semibold text-gray-900">All Letter Types</CardTitle>
                </div>
                {types.length > 0 && (
                  <span className="text-xs font-medium bg-blue-50 text-blue-600 rounded-full px-2.5 py-1">
                    {types.length} type{types.length !== 1 ? "s" : ""}
                  </span>
                )}
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {loading ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3">
                  <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
                  <span className="text-sm text-gray-500">Loading letter types…</span>
                </div>
              ) : types.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 gap-2 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-100">
                    <FileText className="h-6 w-6 text-gray-400" />
                  </div>
                  <p className="text-sm font-medium text-gray-500">No letter types yet</p>
                  <p className="text-xs text-gray-400">Create one using the form on the left.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {types.map((type) => (
                    <div
                      key={type.id}
                      className={`rounded-xl border px-4 py-3.5 transition-all ${
                        type.isActive
                          ? "border-gray-200 bg-white hover:border-blue-200 hover:shadow-sm"
                          : "border-gray-100 bg-gray-50 opacity-70"
                      }`}
                    >
                      {/* Header row */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${type.isActive ? "bg-blue-50" : "bg-gray-100"}`}>
                            <FileText className={`h-4 w-4 ${type.isActive ? "text-blue-600" : "text-gray-400"}`} />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-gray-900 truncate">{type.name}</p>
                            <span className="inline-block font-mono text-[10px] text-gray-400 bg-gray-100 rounded px-1.5 py-0.5 mt-0.5">{type.code}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            type.isActive ? "bg-emerald-50 text-emerald-600" : "bg-gray-100 text-gray-400"
                          }`}>
                            {type.isActive ? "Active" : "Inactive"}
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0"
                            onClick={() => handleToggle(type)}
                            disabled={togglingId === type.id}
                          >
                            {togglingId === type.id ? (
                              <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                            ) : type.isActive ? (
                              <ToggleRight className="h-5 w-5 text-emerald-500" />
                            ) : (
                              <ToggleLeft className="h-5 w-5 text-gray-300" />
                            )}
                          </Button>
                        </div>
                      </div>

                      {/* Allowed roles row */}
                      <div className="mt-3 pt-3 border-t border-gray-100">
                        {editingRolesId === type.id ? (
                          <div className="space-y-2">
                            <p className="text-xs font-medium text-gray-600">Who can request this?</p>
                            <RoleCheckboxes roles={REQUESTABLE_ROLES} selected={editRoles} onChange={setEditRoles} />
                            <div className="flex gap-2 pt-1">
                              <Button type="button" size="sm" onClick={() => handleSaveRoles(type.id)} disabled={savingRoles || editRoles.length === 0} className="h-7 text-xs px-3">
                                {savingRoles ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Check className="h-3 w-3 mr-1" />}
                                Save
                              </Button>
                              <Button type="button" size="sm" variant="outline" onClick={cancelEditRoles} className="h-7 text-xs px-3">
                                <X className="h-3 w-3 mr-1" />Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="flex flex-wrap gap-1 flex-1">
                              <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wide mr-1 self-center">Requesters</span>
                              {(type.allowedRoles ?? []).length === 0 ? (
                                <span className="text-xs text-gray-400 italic">No roles assigned</span>
                              ) : (
                                (type.allowedRoles ?? []).map((role) => {
                                  const label = REQUESTABLE_ROLES.find((r) => r.value === role)?.label ?? role;
                                  return (
                                    <span key={role} className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 font-medium">
                                      {label}
                                    </span>
                                  );
                                })
                              )}
                            </div>
                            <Button variant="ghost" size="sm" className="h-6 px-2 text-xs text-gray-400 hover:text-blue-600 shrink-0" onClick={() => startEditRoles(type)}>
                              <Pencil className="h-3 w-3 mr-1" />Edit
                            </Button>
                          </div>
                        )}
                      </div>

                      {/* Approver row */}
                      <div className="mt-2 pt-2 border-t border-gray-100">
                        {editingApproverId === type.id ? (
                          <div className="space-y-2">
                            <p className="text-xs font-medium text-gray-600">Who approves &amp; signs?</p>
                            <select
                              value={editApproverRole}
                              onChange={(e) => setEditApproverRole(e.target.value)}
                              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            >
                              <option value="">None</option>
                              {SIGNATORY_ROLES.map((r) => (
                                <option key={r.value} value={r.value}>{r.label}</option>
                              ))}
                            </select>
                            <div className="flex gap-2">
                              <Button type="button" size="sm" onClick={() => handleSaveApprover(type.id)} disabled={savingApprover} className="h-7 text-xs px-3">
                                {savingApprover ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Check className="h-3 w-3 mr-1" />}
                                Save
                              </Button>
                              <Button type="button" size="sm" variant="outline" onClick={cancelEditApprover} className="h-7 text-xs px-3">
                                <X className="h-3 w-3 mr-1" />Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1.5 flex-1">
                              <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wide">Approver</span>
                              {type.approverRole ? (
                                <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-100 px-2 py-0.5 text-xs text-amber-700 font-medium">
                                  {SIGNATORY_ROLES.find((r) => r.value === type.approverRole)?.label ?? type.approverRole}
                                </span>
                              ) : (
                                <span className="text-xs text-gray-400 italic">None required</span>
                              )}
                            </div>
                            <Button variant="ghost" size="sm" className="h-6 px-2 text-xs text-gray-400 hover:text-blue-600 shrink-0" onClick={() => startEditApprover(type)}>
                              <Pencil className="h-3 w-3 mr-1" />Edit
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
