"use client";

import React, { useEffect, useState } from "react";
import {
  Plus,
  ChevronDown,
  ChevronUp,
  FileCheck,
  Trash2,
  Loader2,
} from "lucide-react";
import { toast } from "react-hot-toast";
import {
  getApprovalTemplateById,
  createApprovalTemplate,
  createApprovalTemplateStep,
  getCandidateApprovalTemplateById,
  createCandidateApprovalTemplate,
  createCandidateApprovalTemplateStep,
  type ApprovalTemplate,
  type EmployeeEventType,
  type CandidateApprovalTemplate,
  type CandidateEventType,
} from "@/api/super-admin";
import { getAllRoles } from "@/api/super-admin";
import { fetchData } from "@/api";

// ── types ────────────────────────────────────────────────────────────────────

interface Role {
  id: string;
  name: string;
  displayName: string;
}

type ActiveTab = "employee" | "candidate";

// ── constants ─────────────────────────────────────────────────────────────────

const EMPLOYEE_EVENT_TYPE_LABELS: Record<EmployeeEventType, string> = {
  RENEWAL: "Renewal",
  RESTAMPING: "Restamping",
  VISA_TRANSFER: "Visa Transfer",
  CONTRACT_UPDATE: "Contract Update",
};

const CANDIDATE_EVENT_TYPE_LABELS: Record<CandidateEventType, string> = {
  ONBOARDING: "Onboarding",
  DOCUMENT_REVIEW: "Document Review",
  CONTRACT_UPDATE: "Contract Update",
  PROFILE_UPDATE: "Profile Update",
  RESTAMPING: "Restamping",
  LE_REAPPLY: "LE - Reapply",
  RE_ONBOARDING: "Re-Onboarding",
};

const EMPLOYEE_EVENT_TYPE_OPTIONS = Object.entries(
  EMPLOYEE_EVENT_TYPE_LABELS,
) as [EmployeeEventType, string][];

const CANDIDATE_EVENT_TYPE_OPTIONS = Object.entries(
  CANDIDATE_EVENT_TYPE_LABELS,
) as [CandidateEventType, string][];

// ── shared template list component ────────────────────────────────────────────

interface TemplateListProps<
  T extends ApprovalTemplate | CandidateApprovalTemplate,
> {
  templates: T[];
  loading: boolean;
  expandedId: string | null;
  setExpandedId: (id: string | null) => void;
  eventTypeLabels: Record<string, string>;
  onAddStep: (templateId: string, nextOrder: number) => void;
  emptyLabel: string;
}

function TemplateList<T extends ApprovalTemplate | CandidateApprovalTemplate>({
  templates,
  loading,
  expandedId,
  setExpandedId,
  eventTypeLabels,
  onAddStep,
  emptyLabel,
}: TemplateListProps<T>) {
  if (loading) {
    return (
      <div className="bg-white rounded-xl shadow p-10 text-center text-gray-500">
        <Loader2
          className="mx-auto mb-3 animate-spin text-gray-400"
          size={28}
        />
        Loading approval templates…
      </div>
    );
  }

  if (templates.length === 0) {
    return (
      <div className="bg-white rounded-xl shadow p-10 text-center text-gray-500">
        <FileCheck className="mx-auto mb-3 text-gray-300" size={40} />
        <p className="font-medium">No approval templates yet</p>
        <p className="text-sm mt-1">{emptyLabel}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {templates.map((template) => (
        <div
          key={template.id}
          className="bg-white rounded-xl shadow border border-gray-100 overflow-hidden"
        >
          <button
            className="w-full flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition-colors text-left"
            onClick={() =>
              setExpandedId(expandedId === template.id ? null : template.id)
            }
          >
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
                <FileCheck className="text-gray-600" size={20} />
              </div>
              <div>
                <p className="font-semibold text-gray-900">{template.name}</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium">
                    {eventTypeLabels[template.eventType] ?? template.eventType}
                  </span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      template.isActive
                        ? "bg-green-50 text-green-700"
                        : "bg-gray-100 text-gray-500"
                    }`}
                  >
                    {template.isActive ? "Active" : "Inactive"}
                  </span>
                  <span className="text-xs text-gray-400">
                    {template.steps?.length ?? 0} step
                    {(template.steps?.length ?? 0) !== 1 ? "s" : ""}
                  </span>
                </div>
              </div>
            </div>
            {expandedId === template.id ? (
              <ChevronUp className="text-gray-400 flex-shrink-0" size={18} />
            ) : (
              <ChevronDown className="text-gray-400 flex-shrink-0" size={18} />
            )}
          </button>

          {expandedId === template.id && (
            <div className="border-t border-gray-100">
              {!template.steps || template.steps.length === 0 ? (
                <div className="px-6 py-5 text-sm text-gray-500 text-center">
                  No steps defined yet.{" "}
                  <button
                    className="text-blue-600 hover:underline"
                    onClick={() => onAddStep(template.id, 1)}
                  >
                    Add a step
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-gray-50">
                  <div className="grid grid-cols-12 gap-2 px-6 py-2 bg-gray-50 text-xs font-medium text-gray-500 uppercase tracking-wide">
                    <span className="col-span-1">Step</span>
                    <span className="col-span-5">Role</span>
                    <span className="col-span-4">Role Name</span>
                    <span className="col-span-2">Send Back</span>
                  </div>
                  {[...template.steps]
                    .sort((a, b) => a.stepOrder - b.stepOrder)
                    .map((step) => (
                      <div
                        key={step.id}
                        className="grid grid-cols-12 gap-2 px-6 py-3 items-center text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                      >
                        <span className="col-span-1 font-semibold text-gray-900">
                          #{step.stepOrder}
                        </span>
                        <span className="col-span-5 font-medium">
                          {step.role?.displayName || step.role?.name || "—"}
                        </span>
                        <span className="col-span-4 text-gray-500 text-xs font-mono truncate">
                          {step.role?.name || step.roleId}
                        </span>
                        <span className="col-span-2">
                          <span
                            className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                              step.canSendBack
                                ? "bg-amber-50 text-amber-700"
                                : "bg-gray-100 text-gray-400"
                            }`}
                          >
                            {step.canSendBack ? "Yes" : "No"}
                          </span>
                        </span>
                      </div>
                    ))}
                </div>
              )}
              <div className="px-6 py-3 border-t border-gray-100 flex justify-end">
                <button
                  onClick={() => {
                    onAddStep(template.id, (template.steps?.length ?? 0) + 1);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="inline-flex items-center text-xs text-gray-600 hover:text-gray-900 font-medium gap-1 transition-colors"
                >
                  <Plus size={13} />
                  Add step to this template
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ── main component ────────────────────────────────────────────────────────────

export default function VisaApprovalPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("employee");
  const [roles, setRoles] = useState<Role[]>([]);

  // ── employee state ──────────────────────────────────────────────────────────
  const [empTemplates, setEmpTemplates] = useState<ApprovalTemplate[]>([]);
  const [empLoading, setEmpLoading] = useState(true);
  const [empExpandedId, setEmpExpandedId] = useState<string | null>(null);
  const [showEmpTemplateForm, setShowEmpTemplateForm] = useState(false);
  const [empTemplateForm, setEmpTemplateForm] = useState({
    name: "",
    eventType: "" as EmployeeEventType | "",
    isActive: true,
  });
  const [empTemplateSubmitting, setEmpTemplateSubmitting] = useState(false);
  const [showEmpStepForm, setShowEmpStepForm] = useState(false);
  const [empStepForm, setEmpStepForm] = useState({
    templateId: "",
    stepOrder: 1,
    roleId: "",
    canSendBack: true,
  });
  const [empStepSubmitting, setEmpStepSubmitting] = useState(false);

  // ── candidate state ─────────────────────────────────────────────────────────
  const [candTemplates, setCandTemplates] = useState<
    CandidateApprovalTemplate[]
  >([]);
  const [candLoading, setCandLoading] = useState(true);
  const [candExpandedId, setCandExpandedId] = useState<string | null>(null);
  const [showCandTemplateForm, setShowCandTemplateForm] = useState(false);
  const [candTemplateForm, setCandTemplateForm] = useState({
    name: "",
    eventType: "" as CandidateEventType | "",
    isActive: true,
  });
  const [candTemplateSubmitting, setCandTemplateSubmitting] = useState(false);
  const [showCandStepForm, setShowCandStepForm] = useState(false);
  const [candStepForm, setCandStepForm] = useState({
    templateId: "",
    stepOrder: 1,
    roleId: "",
    canSendBack: true,
  });
  const [candStepSubmitting, setCandStepSubmitting] = useState(false);

  // ── fetch ───────────────────────────────────────────────────────────────────

  const fetchEmpTemplates = async () => {
    try {
      const res = await fetchData({
        endpoint: "/users/admin/approval-templates",
        method: "GET",
        cache: "no-store",
      });
      const list: ApprovalTemplate[] =
        res?.success && Array.isArray(res?.data)
          ? (res.data as ApprovalTemplate[])
          : [];

      // enrich each template with its steps
      const enriched = await Promise.all(
        list.map(async (t) => {
          const detail = await getApprovalTemplateById(t.id);
          return detail ?? t;
        }),
      );
      setEmpTemplates(enriched);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to load employee approval templates",
      );
    }
  };

  const fetchCandTemplates = async () => {
    try {
      const res = await fetchData({
        endpoint: "/users/admin/candidate-approval-templates",
        method: "GET",
        cache: "no-store",
      });
      const list: CandidateApprovalTemplate[] =
        res?.success && Array.isArray(res?.data)
          ? (res.data as CandidateApprovalTemplate[])
          : [];
      const enriched = await Promise.all(
        list.map(async (t) => {
          const detail = await getCandidateApprovalTemplateById(t.id);
          return detail ?? t;
        }),
      );
      setCandTemplates(enriched);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to load approval templates",
      );
    }
  };

  const fetchRoles = async () => {
    try {
      const res = await getAllRoles();
      if (res?.success && Array.isArray(res?.data)) {
        setRoles(res.data as Role[]);
      }
    } catch {
      // non-critical
    }
  };

  useEffect(() => {
    const init = async () => {
      await fetchRoles();
      setEmpLoading(true);
      await fetchEmpTemplates();
      setEmpLoading(false);
      setCandLoading(true);
      await fetchCandTemplates();
      setCandLoading(false);
    };
    init();
  }, []);

  // ── employee handlers ───────────────────────────────────────────────────────

  const handleEmpTemplateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empTemplateForm.name.trim())
      return toast.error("Template name is required");
    if (!empTemplateForm.eventType)
      return toast.error("Event type is required");
    setEmpTemplateSubmitting(true);
    try {
      const res = await createApprovalTemplate({
        name: empTemplateForm.name.trim(),
        eventType: empTemplateForm.eventType as EmployeeEventType,
        isActive: empTemplateForm.isActive,
      });
      if (res?.success) {
        toast.success("Approval template created successfully");
        setEmpTemplateForm({ name: "", eventType: "", isActive: true });
        setShowEmpTemplateForm(false);
        await fetchEmpTemplates();
      } else {
        toast.error(res?.message ?? "Failed to create template");
      }
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to create template",
      );
    } finally {
      setEmpTemplateSubmitting(false);
    }
  };

  const handleCandTemplateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candTemplateForm.name.trim())
      return toast.error("Template name is required");
    if (!candTemplateForm.eventType)
      return toast.error("Event type is required");
    setCandTemplateSubmitting(true);
    try {
      const res = await createCandidateApprovalTemplate({
        name: candTemplateForm.name.trim(),
        eventType: candTemplateForm.eventType as CandidateEventType,
        isActive: candTemplateForm.isActive,
      });
      if (res?.success) {
        toast.success("Approval template created successfully");
        setCandTemplateForm({ name: "", eventType: "", isActive: true });
        setShowCandTemplateForm(false);
        await fetchCandTemplates();
      } else {
        toast.error(res?.message ?? "Failed to create template");
      }
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to create template",
      );
    } finally {
      setCandTemplateSubmitting(false);
    }
  };

  const handleEmpStepSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empStepForm.templateId) {
      toast.error("Please select a template");
      return;
    }
    if (!empStepForm.roleId) {
      toast.error("Please select a role");
      return;
    }
    if (empStepForm.stepOrder < 1) {
      toast.error("Step order must be at least 1");
      return;
    }
    setEmpStepSubmitting(true);
    try {
      const res = await createApprovalTemplateStep({
        templateId: empStepForm.templateId,
        stepOrder: empStepForm.stepOrder,
        roleId: empStepForm.roleId,
        canSendBack: empStepForm.canSendBack,
      });
      if (res?.success) {
        toast.success("Step added successfully");
        setEmpStepForm({
          templateId: "",
          stepOrder: 1,
          roleId: "",
          canSendBack: true,
        });
        setShowEmpStepForm(false);
        await fetchEmpTemplates();
      } else {
        toast.error(res?.message ?? "Failed to add step");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to add step");
    } finally {
      setEmpStepSubmitting(false);
    }
  };

  const handleCandStepSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candStepForm.templateId) {
      toast.error("Please select a template");
      return;
    }
    if (!candStepForm.roleId) {
      toast.error("Please select a role");
      return;
    }
    if (candStepForm.stepOrder < 1) {
      toast.error("Step order must be at least 1");
      return;
    }
    setCandStepSubmitting(true);
    try {
      const res = await createCandidateApprovalTemplateStep({
        templateId: candStepForm.templateId,
        stepOrder: candStepForm.stepOrder,
        roleId: candStepForm.roleId,
        canSendBack: candStepForm.canSendBack,
      });
      if (res?.success) {
        toast.success("Step added successfully");
        setCandStepForm({
          templateId: "",
          stepOrder: 1,
          roleId: "",
          canSendBack: true,
        });
        setShowCandStepForm(false);
        await fetchCandTemplates();
      } else {
        toast.error(res?.message ?? "Failed to add step");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to add step");
    } finally {
      setCandStepSubmitting(false);
    }
  };

  // ── helpers ─────────────────────────────────────────────────────────────────

  const isEmployee = activeTab === "employee";

  const currentTemplates = isEmployee ? empTemplates : candTemplates;

  const showTemplateForm = isEmployee
    ? showEmpTemplateForm
    : showCandTemplateForm;
  const showStepForm = isEmployee ? showEmpStepForm : showCandStepForm;

  const templateForm = isEmployee ? empTemplateForm : candTemplateForm;
  const stepForm = isEmployee ? empStepForm : candStepForm;
  const templateSubmitting = isEmployee
    ? empTemplateSubmitting
    : candTemplateSubmitting;
  const stepSubmitting = isEmployee ? empStepSubmitting : candStepSubmitting;

  const setShowTemplateForm = isEmployee
    ? setShowEmpTemplateForm
    : setShowCandTemplateForm;
  const setShowStepForm = isEmployee ? setShowEmpStepForm : setShowCandStepForm;

  const handleTemplateSubmit = isEmployee
    ? handleEmpTemplateSubmit
    : handleCandTemplateSubmit;
  const handleStepSubmit = isEmployee
    ? handleEmpStepSubmit
    : handleCandStepSubmit;

  const eventTypeOptions = isEmployee
    ? EMPLOYEE_EVENT_TYPE_OPTIONS
    : CANDIDATE_EVENT_TYPE_OPTIONS;

  const setTemplateFormField = isEmployee
    ? (patch: Partial<typeof empTemplateForm>) =>
        setEmpTemplateForm((f) => ({ ...f, ...patch }))
    : (patch: Partial<typeof candTemplateForm>) =>
        setCandTemplateForm((f) => ({ ...f, ...patch }));

  const setStepFormField = isEmployee
    ? (patch: Partial<typeof empStepForm>) =>
        setEmpStepForm((f) => ({ ...f, ...patch }))
    : (patch: Partial<typeof candStepForm>) =>
        setCandStepForm((f) => ({ ...f, ...patch }));

  const handleAddStepClick = (templateId: string, nextOrder: number) => {
    setStepFormField({ templateId, stepOrder: nextOrder });
    setShowStepForm(true);
    setShowTemplateForm(false);
  };

  // ── render ──────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-5xl mx-auto">
      {/* header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            Approval Templates
          </h1>
          <p className="text-gray-600 mt-1">
            Manage approval templates and workflow steps
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setShowStepForm(!showStepForm);
              setShowTemplateForm(false);
            }}
            className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium text-gray-700"
          >
            <Plus size={16} className="mr-2" />
            Add Step
          </button>
          <button
            onClick={() => {
              setShowTemplateForm(!showTemplateForm);
              setShowStepForm(false);
            }}
            className="inline-flex items-center px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors text-sm font-medium"
          >
            <Plus size={16} className="mr-2" />
            New Template
          </button>
        </div>
      </div>

      {/* tabs */}
      <div className="flex gap-1 mb-6 bg-gray-100 p-1 rounded-lg w-fit">
        <button
          onClick={() => setActiveTab("employee")}
          className={`px-5 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === "employee"
              ? "bg-white text-gray-900 shadow-sm"
              : "text-gray-500 hover:text-gray-700"
          }`}
        >
          Employee (Visa)
        </button>
        <button
          onClick={() => setActiveTab("candidate")}
          className={`px-5 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === "candidate"
              ? "bg-white text-gray-900 shadow-sm"
              : "text-gray-500 hover:text-gray-700"
          }`}
        >
          Candidate (Onboarding)
        </button>
      </div>

      {/* create template form */}
      {showTemplateForm && (
        <div className="mb-6 bg-white rounded-xl shadow border border-gray-100 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <FileCheck size={18} className="text-gray-600" />
            Create {isEmployee ? "Employee" : "Candidate"} Approval Template
          </h2>
          <form onSubmit={handleTemplateSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Template Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={templateForm.name}
                  onChange={(e) =>
                    setTemplateFormField({ name: e.target.value })
                  }
                  placeholder="e.g. Standard Onboarding Approval"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Event Type <span className="text-red-500">*</span>
                </label>
                <select
                  value={templateForm.eventType}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (isEmployee) {
                      setEmpTemplateForm((f) => ({
                        ...f,
                        eventType: v as EmployeeEventType | "",
                      }));
                    } else {
                      setCandTemplateForm((f) => ({
                        ...f,
                        eventType: v as CandidateEventType | "",
                      }));
                    }
                  }}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent bg-white"
                >
                  <option value="">Select event type…</option>
                  {eventTypeOptions.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="tpl-isActive"
                type="checkbox"
                checked={templateForm.isActive}
                onChange={(e) =>
                  setTemplateFormField({ isActive: e.target.checked })
                }
                className="h-4 w-4 rounded border-gray-300 text-gray-900"
              />
              <label htmlFor="tpl-isActive" className="text-sm text-gray-700">
                Active
              </label>
            </div>
            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={templateSubmitting}
                className="inline-flex items-center px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors text-sm font-medium disabled:opacity-60"
              >
                {templateSubmitting && (
                  <Loader2 size={14} className="mr-2 animate-spin" />
                )}
                Create Template
              </button>
              <button
                type="button"
                onClick={() => setShowTemplateForm(false)}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-900 transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* create step form */}
      {showStepForm && (
        <div className="mb-6 bg-white rounded-xl shadow border border-gray-100 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Plus size={18} className="text-gray-600" />
            Add {isEmployee ? "Employee" : "Candidate"} Approval Template Step
          </h2>
          <form onSubmit={handleStepSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Template <span className="text-red-500">*</span>
                </label>
                <select
                  value={stepForm.templateId}
                  onChange={(e) => {
                    const selectedId = e.target.value;
                    const selected = currentTemplates.find(
                      (t) => t.id === selectedId,
                    );
                    const nextOrder = (selected?.steps?.length ?? 0) + 1;
                    setStepFormField({
                      templateId: selectedId,
                      stepOrder: nextOrder,
                    });
                  }}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent bg-white"
                >
                  <option value="">Select template…</option>
                  {currentTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}{" "}
                      (
                      {isEmployee
                        ? EMPLOYEE_EVENT_TYPE_LABELS[
                            t.eventType as EmployeeEventType
                          ]
                        : CANDIDATE_EVENT_TYPE_LABELS[
                            t.eventType as CandidateEventType
                          ]}
                      )
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Role <span className="text-red-500">*</span>
                </label>
                <select
                  value={stepForm.roleId}
                  onChange={(e) => setStepFormField({ roleId: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent bg-white"
                >
                  <option value="">Select role…</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.displayName || r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Step Order
                </label>
                <input
                  type="number"
                  readOnly
                  disabled
                  value={stepForm.stepOrder}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-gray-50 text-gray-500 cursor-not-allowed"
                />
                <p className="text-xs text-gray-400 mt-1">
                  Auto-calculated based on existing steps
                </p>
              </div>
              <div className="flex items-end pb-2">
                <div className="flex items-center gap-2">
                  <input
                    id="step-canSendBack"
                    type="checkbox"
                    checked={stepForm.canSendBack}
                    onChange={(e) =>
                      setStepFormField({ canSendBack: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-gray-300 text-gray-900"
                  />
                  <label
                    htmlFor="step-canSendBack"
                    className="text-sm text-gray-700"
                  >
                    Can send back to previous step
                  </label>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={stepSubmitting}
                className="inline-flex items-center px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors text-sm font-medium disabled:opacity-60"
              >
                {stepSubmitting && (
                  <Loader2 size={14} className="mr-2 animate-spin" />
                )}
                Add Step
              </button>
              <button
                type="button"
                onClick={() => setShowStepForm(false)}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-900 transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {isEmployee ? (
        <TemplateList
          templates={empTemplates}
          loading={empLoading}
          expandedId={empExpandedId}
          setExpandedId={setEmpExpandedId}
          eventTypeLabels={EMPLOYEE_EVENT_TYPE_LABELS}
          onAddStep={handleAddStepClick}
          emptyLabel="Click New Template to add an employee (visa) approval workflow."
        />
      ) : (
        <TemplateList
          templates={candTemplates}
          loading={candLoading}
          expandedId={candExpandedId}
          setExpandedId={setCandExpandedId}
          eventTypeLabels={CANDIDATE_EVENT_TYPE_LABELS}
          onAddStep={handleAddStepClick}
          emptyLabel="Click New Template to add a candidate (onboarding) approval workflow."
        />
      )}
    </div>
  );
}
