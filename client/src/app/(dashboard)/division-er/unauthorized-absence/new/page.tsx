"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, Send, Check, ChevronsUpDown, Search, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { createUnauthorizedAbsenceCase } from "@/api/hris/unauthorized-absence";
import { getEmployeeMasterDataList } from "@/api/employee";
import { useAuthMe } from "@/hooks/useAuthMe";
import toast from "react-hot-toast";

export default function NewDivisionErUnauthorizedAbsencePage() {
  const router = useRouter();
  const { data: userData, loading: userLoading } = useAuthMe();
  const [loading, setLoading] = useState(false);
  const [fetchingEmployees, setFetchingEmployees] = useState(false);
  const [employees, setEmployees] = useState<any[]>([]);
  const [openCombobox, setOpenCombobox] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredEmployees = employees.filter(
    (emp) =>
      (emp.fullName || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (emp.employeeNo || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const [formData, setFormData] = useState({
    employeeId: "",
    absenceStartDate: "",
  });

  useEffect(() => {
    const fetchEmployees = async () => {
      if (userLoading || !userData?.data) return;
      setFetchingEmployees(true);
      try {
        const divisionCode = userData.data.divisionCode || userData.data.getDivisionDetails?.[0]?.divisionCode;
        const res = await getEmployeeMasterDataList({
          divisionCode: divisionCode,
          limit: 1000,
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
    if (!formData.employeeId || !formData.absenceStartDate) {
      toast.error("Please fill all required fields.");
      return;
    }

    setLoading(true);
    try {
      const res = await createUnauthorizedAbsenceCase(formData);
      if (res?.success) {
        toast.success("Unauthorized absence case opened.");
        router.push("/division-er/unauthorized-absence");
      } else {
        toast.error(res?.message || "Failed to open case.");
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
          <h1 className="text-2xl font-semibold tracking-tight">Open Unauthorized Absence Case</h1>
          <p className="text-sm text-slate-500 mt-1 font-medium italic">
            You will be required to attempt to contact the employee within 24 hours and record the outcome.
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-[2.5rem] shadow-sm p-6 md:p-10 max-w-3xl mx-auto overflow-hidden relative">
        <div className="absolute top-0 right-0 w-72 h-72 bg-blue-50/50 rounded-full blur-3xl -mr-36 -mt-36"></div>

        <form className="space-y-8 relative z-10" onSubmit={handleSubmit}>
          <div className="space-y-6">
            <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
              <div className="bg-blue-100 p-2 rounded-xl">
                <AlertTriangle className="h-6 w-6 text-blue-600" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Case Particulars</h2>
                <p className="text-xs text-slate-500 font-medium">Select the employee and the date the unauthorized absence began.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6">
              <div className="space-y-2.5">
                <label className="text-sm font-bold text-slate-700 ml-1">Employee <span className="text-rose-500">*</span></label>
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
                                  <span className="text-[10px] font-bold text-rose-600 uppercase tracking-tight bg-rose-50 px-1 rounded">Inactive</span>
                                )}
                              </div>
                              <span className={`text-[10px] font-bold mt-0.5 tracking-wider ${formData.employeeId === emp.id ? "text-blue-500/80" : "text-slate-400"}`}>
                                {emp.employeeNo} • {emp.designation?.title || "Staff"}
                              </span>
                            </div>
                            {formData.employeeId === emp.id && <Check className="ml-auto h-4 w-4 text-blue-600" />}
                          </div>
                        ))
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-2.5">
                <label className="text-sm font-bold text-slate-700 ml-1">Absence Start Date <span className="text-rose-500">*</span></label>
                <Input
                  type="date"
                  value={formData.absenceStartDate}
                  onChange={(e) => setFormData({ ...formData, absenceStartDate: e.target.value })}
                  className="h-12 rounded-2xl shadow-sm border-slate-200 focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/10 font-medium px-4"
                  max={new Date().toISOString().split("T")[0]}
                />
                <p className="text-[11px] text-slate-400 font-medium mt-1 ml-1 flex items-center gap-1.5 italic">
                  <AlertTriangle className="h-3 w-3" />
                  The first day the employee was unauthorized-absent, per offline attendance records.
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
              Open Case
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
