"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, Send, Check, ChevronsUpDown, Search, Loader2 } from "lucide-react";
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
import { getEmployeeMasterDataList } from "@/api/employee";
import { useAuthMe } from "@/hooks/useAuthMe";
import toast from "react-hot-toast";

export default function NewDivisionHeadBehavioralIssuePage() {
  const router = useRouter();
  const { data: userData, loading: userLoading } = useAuthMe();
  const [loading, setLoading] = useState(false);
  const [fetchingEmployees, setFetchingEmployees] = useState(false);
  const [employees, setEmployees] = useState<any[]>([]);
  const [openCombobox, setOpenCombobox] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredEmployees = employees.filter(emp => 
    (emp.fullName || "").toLowerCase().includes(searchQuery.toLowerCase()) || 
    (emp.employeeNo || "").toLowerCase().includes(searchQuery.toLowerCase())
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
    const fetchEmployees = async () => {
      if (userLoading || !userData?.data) return;

      setFetchingEmployees(true);
      try {
        // Division Head can see anyone in their subdivisions
        const subDivs = userData.data.getDivisionDetails?.map((d: any) => d.subDivisionCode) || [];
        
        // If there are multiple subdivisions, we might need to fetch multiple times or have a backend that accepts array
        // For now, let's fetch for each or fetch all if no specific subdivision
        // Actually, getEmployeeMasterDataList takes a single subdivisionCode. 
        // If they head a whole division, we can use divisionCode.
        
        const divisionCode = userData.data.getDivisionDetails?.[0]?.divisionCode;
        
        const res = await getEmployeeMasterDataList({ 
          divisionCode: divisionCode,
          limit: 1000, // Fetch many for searching
          // activeCarder: true // Removed to fetch both active and inactive
        });

        if (res?.success) {
          setEmployees(res.data.employees);
        }
      } catch (err) {
        console.error("Failed to fetch employees", err);
      } finally {
        setFetchingEmployees(false);
      }
    };
    fetchEmployees();
  }, [userData, userLoading]);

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
        toast.success("Behavioral issue raised successfully.");
        router.push("/division-head/behavioral-issues");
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
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
      <div className="flex items-center gap-4 text-slate-800">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => router.back()}
          className="hover:bg-white rounded-full bg-white shadow-sm h-10 w-10 text-slate-500 hover:text-slate-900 border border-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Raise Behavioral Request</h1>
          <p className="text-sm text-slate-500 mt-1 font-medium italic">
            As a Division Head, you can initiate formal reviews for any employee within your division.
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-[2.5rem] shadow-sm p-6 md:p-10 max-w-4xl mx-auto overflow-hidden relative">
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-50/50 rounded-full blur-3xl -mr-32 -mt-32"></div>
        
        <form className="space-y-8 relative z-10" onSubmit={handleSubmit}>
          <div className="space-y-6">
            <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
              <div className="bg-amber-100 p-2 rounded-xl">
                <AlertTriangle className="h-6 w-6 text-amber-600" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Issue Classification</h2>
                <p className="text-xs text-slate-500 font-medium">Select the employee and specify the nature of the behavioral concern.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2.5">
                <label className="text-sm font-bold text-slate-700 ml-1">Target Employee <span className="text-rose-500">*</span></label>
                <Popover open={openCombobox} onOpenChange={setOpenCombobox}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      aria-expanded={openCombobox}
                      className="w-full h-12 justify-between rounded-2xl shadow-sm border-slate-200 hover:bg-slate-50 focus:ring-2 focus:ring-blue-500/20 font-semibold text-left px-4"
                      disabled={userLoading || fetchingEmployees}
                    >
                      <span className="truncate">
                        {formData.employeeId
                          ? (() => {
                              const selected = employees.find((s: any) => s.id === formData.employeeId);
                              return selected ? `${selected.fullName} (${selected.employeeNo})` : "Select employee...";
                            })()
                          : fetchingEmployees || userLoading
                          ? "Loading employees..."
                          : "Select employee..."}
                      </span>
                      {fetchingEmployees ? <Loader2 className="h-4 w-4 animate-spin opacity-50" /> : <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-2xl shadow-xl border-slate-100" align="start">
                    <div className="flex items-center border-b px-3 bg-slate-50/50">
                      <Search className="mr-2 h-4 w-4 shrink-0 opacity-50 text-slate-500" />
                      <input
                        className="flex h-12 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-slate-500 font-medium"
                        placeholder="Search by name or employee ID..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                    </div>
                    <div className="max-h-[300px] overflow-y-auto p-2 custom-scrollbar">
                      {filteredEmployees.length === 0 ? (
                        <p className="py-10 text-center text-sm text-slate-400 font-medium italic">No employees found in your division.</p>
                      ) : (
                        filteredEmployees.map((emp: any) => (
                          <div
                            key={emp.id}
                            className={`relative flex w-full cursor-pointer select-none items-center rounded-xl py-3 px-4 text-sm outline-none transition-all duration-200 mb-1 ${
                              formData.employeeId === emp.id 
                                ? "bg-blue-50 text-blue-700 font-bold" 
                                : emp.activeCarder === false 
                                ? "opacity-60 cursor-not-allowed bg-slate-50/50" 
                                : "text-slate-700 hover:bg-slate-100"
                            }`}
                            onClick={() => {
                              if (emp.activeCarder === false) {
                                toast.error("This employee is inactive and cannot be selected.");
                                return;
                              }
                              setFormData({ ...formData, employeeId: emp.id });
                              setOpenCombobox(false);
                              setSearchQuery("");
                            }}
                          >
                            <div className="flex flex-col flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-sm">{emp.fullName}</span>
                                {emp.activeCarder === false && (
                                  <div className="flex items-center gap-1.5">
                                    <span className="relative flex h-2 w-2">
                                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                      <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                                    </span>
                                    <span className="text-[10px] font-bold text-rose-600 uppercase tracking-tight bg-rose-50 px-1 rounded">Inactive</span>
                                  </div>
                                )}
                              </div>
                              <span className={`text-[10px] font-bold mt-0.5 tracking-wider ${formData.employeeId === emp.id ? "text-blue-500/80" : "text-slate-400"}`}>
                                {emp.employeeNo} • {emp.designation?.title || "Staff"}
                              </span>
                            </div>
                            {formData.employeeId === emp.id && (
                              <Check className="ml-auto h-4 w-4 text-blue-600" />
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-2.5">
                <label className="text-sm font-bold text-slate-700 ml-1">Issue Type <span className="text-rose-500">*</span></label>
                <Select value={formData.issueType} onValueChange={(val) => setFormData({ ...formData, issueType: val })}>
                  <SelectTrigger className="h-12 rounded-2xl shadow-sm border-slate-200 focus:ring-2 focus:ring-blue-500/20 font-semibold">
                    <SelectValue placeholder="Select classification..." />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-lg border-slate-100">
                    <SelectItem value="DISCIPLINARY" className="font-medium">Disciplinary Issue</SelectItem>
                    <SelectItem value="PERFORMANCE" className="font-medium">Performance Gap</SelectItem>
                    <SelectItem value="SOP_VIOLATION" className="font-medium">SOP Violation</SelectItem>
                    <SelectItem value="WORK_QUALITY" className="font-medium">Poor Work Quality</SelectItem>
                    <SelectItem value="PUNCTUALITY" className="font-medium">Lateness / Punctuality</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2.5 md:col-span-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Date of Incident <span className="text-rose-500">*</span></label>
                <div className="relative">
                  <Input
                    type="date"
                    value={formData.incidentDate}
                    onChange={(e) => setFormData({ ...formData, incidentDate: e.target.value })}
                    className="h-12 rounded-2xl shadow-sm border-slate-200 focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/10 font-medium px-4"
                    max={new Date().toISOString().split("T")[0]}
                  />
                </div>
              </div>

              <div className="space-y-2.5 md:col-span-2">
                <div className="flex items-center justify-between ml-1">
                  <label className="text-sm font-bold text-slate-700">Detailed Description <span className="text-rose-500">*</span></label>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Formal Statement</span>
                </div>
                <Textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Provide a comprehensive description of the incident or behavioral concern..."
                  className="min-h-[180px] rounded-[1.5rem] shadow-sm border-slate-200 focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/10 resize-none p-5 text-sm font-medium leading-relaxed"
                />
              </div>

              <div className="space-y-2.5 md:col-span-1">
                <label className="text-sm font-bold text-slate-700 ml-1">SOP Reference <span className="text-slate-400 font-normal">(Optional)</span></label>
                <Input
                  type="text"
                  value={formData.sopReference || ""}
                  onChange={(e) => setFormData({ ...formData, sopReference: e.target.value })}
                  placeholder="e.g. Code of Conduct Sec 4"
                  className="h-12 rounded-2xl shadow-sm border-slate-200 focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/10 font-medium px-4"
                />
              </div>

              <div className="space-y-2.5 md:col-span-1">
                <label className="text-sm font-bold text-slate-700 ml-1">Explanation Days <span className="text-slate-400 font-normal">(Optional)</span></label>
                <Input
                  type="number"
                  value={formData.explanationDays || ""}
                  onChange={(e) => setFormData({ ...formData, explanationDays: e.target.value })}
                  placeholder="e.g. 3"
                  className="h-12 rounded-2xl shadow-sm border-slate-200 focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/10 font-medium px-4"
                  min="1"
                />
              </div>

              <div className="md:col-span-2">
                <p className="text-[11px] text-slate-400 font-medium mt-1 ml-1 flex items-center gap-1.5 italic">
                  <AlertTriangle className="h-3 w-3" />
                  Your comments will be shared with the employee's supervisor for their feedback.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-8 border-t border-slate-100 flex items-center justify-end gap-4">
            <Button
              type="button"
              variant="outline"
              className="h-12 px-8 rounded-2xl font-bold border-slate-200 hover:bg-slate-50 transition-all active:scale-95"
              onClick={() => router.back()}
              disabled={loading}
            >
              Discard
            </Button>
            <Button
              type="submit"
              className="h-12 px-10 rounded-2xl font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-200 transition-all active:scale-95 disabled:opacity-70"
              disabled={loading}
            >
              {loading ? <Loader2 className="h-5 w-5 animate-spin mr-2" /> : <Send className="h-4 w-4 mr-2" />}
              Submit to Supervisor
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
