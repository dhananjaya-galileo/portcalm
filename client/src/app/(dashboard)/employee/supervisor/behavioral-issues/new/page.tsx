"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, Send, Check, ChevronsUpDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { createBehavioralIssue } from "@/api/hris/behavioral-issue";
import toast from "react-hot-toast";

import { getMySubordinates, SubordinateEmployee } from "@/api/hris";
import { ExecutiveApprovalPageHeader } from "@/components/modules/executive/ExecutiveApprovalPageHeader";

export default function NewBehavioralIssuePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [fetchingSubs, setFetchingSubs] = useState(true);
  const [subordinates, setSubordinates] = useState<SubordinateEmployee[]>([]);
  const [openCombobox, setOpenCombobox] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredSubordinates = subordinates.filter(sub => 
    (sub.fullName || "").toLowerCase().includes(searchQuery.toLowerCase()) || 
    (sub.employeeNo || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const [formData, setFormData] = useState({
    employeeId: "",
    issueType: "",
    incidentDate: "",
    description: "",
    sopReference: "",
    explanationDays: "3",
  });

  useEffect(() => {
    const fetchSubs = async () => {
      try {
        const res = await getMySubordinates({ limit: 100 });
        if (res?.success) {
          setSubordinates(res.data);
        }
      } catch (err) {
        console.error("Failed to fetch subordinates", err);
      } finally {
        setFetchingSubs(false);
      }
    };
    fetchSubs();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.employeeId || !formData.issueType || !formData.incidentDate || !formData.description) {
      toast.error("Please fill all required fields.");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        employeeId: formData.employeeId,
        issueType: formData.issueType,
        incidentDate: formData.incidentDate,
        description: formData.description,
        sopReference: formData.sopReference || undefined,
        explanationDays: formData.explanationDays || undefined,
      };

      const res = await createBehavioralIssue(payload);
      if (res?.success) {
        toast.success("Warning request raised successfully.");
        router.push("/employee/supervisor/behavioral-issues");
      } else {
        toast.error(res?.message || "Failed to raise request.");
      }
    } catch (err: any) {
      toast.error(err.message || "An error occurred.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
        <div className="flex items-start gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
            className="hover:bg-white rounded-full bg-white shadow-sm h-10 w-10 text-gray-500 hover:text-gray-900 shrink-0 mt-1"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <ExecutiveApprovalPageHeader
            className="mb-6 flex-1"
            title="Raise Warning Request"
            description="Initiate a behavioral or disciplinary issue review for a subordinate."
          />
        </div>

        <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 md:p-8 max-w-3xl">
          <form className="space-y-6" onSubmit={handleSubmit}>
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-rose-500" />
                Issue Details
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700">Select Employee <span className="text-rose-500">*</span></label>
                  <Popover open={openCombobox} onOpenChange={setOpenCombobox}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={openCombobox}
                        className="w-full h-11 justify-between rounded-xl shadow-sm border-gray-200 hover:bg-gray-50 focus:ring-rose-500 font-normal text-left px-3"
                      >
                        <span className="truncate">
                          {formData.employeeId
                            ? (() => {
                                const selected = subordinates.find((s: any) => s.id === formData.employeeId);
                                return selected ? `${selected.fullName} (${selected.employeeNo})` : "Select subordinate...";
                              })()
                            : fetchingSubs
                            ? "Loading subordinates..."
                            : "Select subordinate..."}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl shadow-lg border-gray-100" align="start">
                      <div className="flex items-center border-b px-3">
                        <Search className="mr-2 h-4 w-4 shrink-0 opacity-50 text-gray-500" />
                        <input
                          className="flex h-11 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-gray-500 disabled:cursor-not-allowed disabled:opacity-50"
                          placeholder="Search by name or employee ID..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                        />
                      </div>
                      <div className="max-h-[220px] overflow-y-auto p-1 custom-scrollbar">
                        {filteredSubordinates.length === 0 ? (
                          <p className="py-6 text-center text-sm text-gray-500">No subordinate found.</p>
                        ) : (
                          filteredSubordinates.map((sub: any) => (
                            <div
                              key={sub.id}
                              className={`relative flex w-full cursor-pointer select-none items-center rounded-lg py-2.5 px-3 text-sm outline-none transition-colors ${
                                formData.employeeId === sub.id 
                                  ? "bg-rose-50 text-rose-700 font-medium" 
                                  : sub.activeCarder === false 
                                  ? "opacity-60 cursor-not-allowed bg-gray-50/50" 
                                  : "text-gray-700 hover:bg-gray-100"
                              }`}
                              onClick={() => {
                                if (sub.activeCarder === false) {
                                  toast.error("This employee is inactive and cannot be selected.");
                                  return;
                                }
                                setFormData({ ...formData, employeeId: sub.id });
                                setOpenCombobox(false);
                                setSearchQuery("");
                              }}
                            >
                              <div className="flex flex-col flex-1">
                                <div className="flex items-center gap-2">
                                  <span>{sub.fullName}</span>
                                  {sub.activeCarder === false && (
                                    <div className="flex items-center gap-1.5">
                                      <span className="relative flex h-2 w-2">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                                      </span>
                                      <span className="text-[10px] font-bold text-rose-600 uppercase tracking-tight bg-rose-50 px-1 rounded">Inactive</span>
                                    </div>
                                  )}
                                </div>
                                <span className={`text-[10px] font-medium mt-0.5 ${formData.employeeId === sub.id ? "text-rose-500/80" : "text-gray-400"}`}>
                                  {sub.employeeNo}
                                </span>
                              </div>
                              {formData.employeeId === sub.id && (
                                <Check className="ml-auto h-4 w-4 text-rose-600" />
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </PopoverContent>
                  </Popover>
                  <p className="text-[11px] text-gray-400 font-medium">Only assigned subordinates are visible.</p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-semibold text-gray-700">Issue Type <span className="text-rose-500">*</span></label>
                  <Select value={formData.issueType} onValueChange={(val) => setFormData({ ...formData, issueType: val })}>
                    <SelectTrigger className="h-11 rounded-xl shadow-sm focus:ring-rose-500">
                      <SelectValue placeholder="Select type..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DISCIPLINARY">Disciplinary Issue</SelectItem>
                      <SelectItem value="PERFORMANCE">Performance Gap</SelectItem>
                      <SelectItem value="SOP_VIOLATION">SOP Violation</SelectItem>
                      <SelectItem value="WORK_QUALITY">Poor Work Quality</SelectItem>
                      <SelectItem value="PUNCTUALITY">Lateness / Punctuality</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2 md:col-span-2">
                  <label className="text-sm font-semibold text-gray-700">Date of Incident <span className="text-rose-500">*</span></label>
                  <Input
                    type="date"
                    value={formData.incidentDate}
                    onChange={(e) => setFormData({ ...formData, incidentDate: e.target.value })}
                    className="h-11 rounded-xl shadow-sm focus:border-rose-500"
                    max={new Date().toISOString().split("T")[0]}
                  />
                </div>

                <div className="space-y-2 md:col-span-2">
                  <label className="text-sm font-semibold text-gray-700">Description of the Issue <span className="text-rose-500">*</span></label>
                  <Textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Provide a detailed description of what happened..."
                    className="min-h-[150px] rounded-xl shadow-sm focus:border-rose-500 resize-none"
                  />
                </div>
                
                <div className="space-y-2 md:col-span-1">
                  <label className="text-sm font-semibold text-gray-700">SOP Reference (Optional)</label>
                  <Input
                    type="text"
                    value={formData.sopReference}
                    onChange={(e) => setFormData({ ...formData, sopReference: e.target.value })}
                    placeholder="e.g. Code of Conduct Sec 4"
                    className="h-11 rounded-xl shadow-sm focus:border-rose-500"
                  />
                  <p className="text-[10px] text-gray-400 font-medium">Used for Warning/Termination letters</p>
                </div>

                <div className="space-y-2 md:col-span-1">
                  <label className="text-sm font-semibold text-gray-700">Explanation Days (Optional)</label>
                  <Input
                    type="number"
                    value={formData.explanationDays}
                    onChange={(e) => setFormData({ ...formData, explanationDays: e.target.value })}
                    placeholder="3"
                    className="h-11 rounded-xl shadow-sm focus:border-rose-500"
                    min="1"
                  />
                  <p className="text-[10px] text-gray-400 font-medium">Working days for employee to reply</p>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-gray-100 flex items-center justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                className="h-11 px-6 rounded-xl font-semibold shadow-sm"
                onClick={() => router.back()}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="h-11 px-8 rounded-xl font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
                disabled={loading}
              >
                {loading ? <span className="animate-spin mr-2">⟳</span> : <Send className="h-4 w-4 mr-2" />}
                Submit Request
              </Button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
