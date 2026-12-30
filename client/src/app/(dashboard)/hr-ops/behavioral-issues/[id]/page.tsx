"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { HrGuard } from "@/components/modules/hrbp/HrGuard";
import { Role } from "@/constants/roles";
import { AlertTriangle, ArrowLeft, Send, FileText, Loader2, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getBehavioralIssueById, recordBehavioralInvestigation, finalizeBehavioralOutcome } from "@/api/hris/behavioral-issue";
import toast from "react-hot-toast";

/** Inclusive calendar days between suspension start and end (e.g. May 29–Jun 4 = 7). */
function calculateSuspensionDurationDays(start: string, end: string): string {
  if (!start || !end) return "";
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return "";
  const days = Math.floor((e.getTime() - s.getTime()) / 86_400_000) + 1;
  return String(days);
}

export default function HrOpsBehavioralIssueDetailPage() {
  const router = useRouter();
  const params = useParams();
  const issueId = params.id as string;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Form states for investigation
  const [investigationNotes, setInvestigationNotes] = useState("");

  // Form states for finalize
  const [outcome, setOutcome] = useState("");
  const [pipDuration, setPipDuration] = useState("30");
  const [suspensionStartDate, setSuspensionStartDate] = useState("");
  const [suspensionEndDate, setSuspensionEndDate] = useState("");
  const [lastWorkingDate, setLastWorkingDate] = useState("");
  const [cessationReason, setCessationReason] = useState("");
  const [customReason, setCustomReason] = useState("");

  // New suspension fields:
  const [suspensionPayStatus, setSuspensionPayStatus] = useState("without");
  const [preliminaryInvestigationDate, setPreliminaryInvestigationDate] = useState("");
  const [investigationSubject, setInvestigationSubject] = useState("");
  const [statementDate, setStatementDate] = useState("");
  const [incidentDates, setIncidentDates] = useState("");
  const [misconductDescription, setMisconductDescription] = useState("");
  const [suspensionEffectiveStatus, setSuspensionEffectiveStatus] = useState("effective immediately");
  const [suspensionEffectiveDate, setSuspensionEffectiveDate] = useState("");
  const [handoverRecipient, setHandoverRecipient] = useState("Division Er");

  const suspensionDuration = useMemo(
    () => calculateSuspensionDurationDays(suspensionStartDate, suspensionEndDate),
    [suspensionStartDate, suspensionEndDate],
  );

  useEffect(() => {
    if (!issueId) return;
    async function fetchIssue() {
      try {
        const res = await getBehavioralIssueById(issueId);
        if (res?.success) {
          setData(res.data);
          setInvestigationNotes(res.data.investigationNotes || "");
          setOutcome(res.data.outcomeType || "");

          // Prepopulate fields from database record to make it easier for HR Ops
          if (res.data.incidentDate) {
            const dateStr = new Date(res.data.incidentDate).toISOString().split("T")[0];
            setPreliminaryInvestigationDate(dateStr);
            setStatementDate(dateStr);
            setIncidentDates(dateStr);
          }
          if (res.data.description) {
            setInvestigationSubject(res.data.issueType?.replace(/_/g, " ") || "Misconduct Inquiry");
            setMisconductDescription(res.data.description);
          }
          if (res.data.suspensionStartDate) {
            setSuspensionStartDate(new Date(res.data.suspensionStartDate).toISOString().split("T")[0]);
          }
          if (res.data.suspensionEndDate) {
            setSuspensionEndDate(new Date(res.data.suspensionEndDate).toISOString().split("T")[0]);
          }
          if (res.data.suspensionPayStatus) {
            setSuspensionPayStatus(res.data.suspensionPayStatus);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    fetchIssue();
  }, [issueId]);

  const handleRecordInvestigation = async () => {
    if (!investigationNotes.trim()) {
      toast.error("Please enter investigation notes.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await recordBehavioralInvestigation(issueId, investigationNotes);
      if (res?.success) {
        toast.success("Investigation recorded.");
        setData({ ...data, isInvestigated: true, status: "OUTCOME_PENDING", investigationNotes });
      } else {
        toast.error(res?.message || "Failed to record.");
      }
    } catch (e: any) {
      toast.error(e.message || "An error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  const isPoorAttendanceWarning = outcome === "FIRST_WARNING" && data?.issueType === "PUNCTUALITY";

  const handleFinalize = async () => {
    if (!outcome) {
      toast.error("Please select an outcome type.");
      return;
    }
    if (outcome === "SUSPENSION") {
      if (!suspensionStartDate || !suspensionEndDate) {
        toast.error("Please select both start and end dates for suspension.");
        return;
      }
      if (new Date(suspensionEndDate) < new Date(suspensionStartDate)) {
        toast.error("Suspension end date cannot be before start date.");
        return;
      }
      if (!suspensionDuration) {
        toast.error("Could not calculate suspension duration from the selected dates.");
        return;
      }
      if (!preliminaryInvestigationDate || !investigationSubject || !statementDate || !incidentDates || !misconductDescription || !handoverRecipient) {
        toast.error("Please fill in all the suspension letter placeholders.");
        return;
      }
    }

    if (["TERMINATION", "DETAILED_TERMINATION", "CESSATION_OF_EMPLOYMENT"].includes(outcome)) {
      if (!lastWorkingDate || !cessationReason || (cessationReason === "OTHER" && !customReason.trim())) {
        toast.error("Please provide both the last working date and a specific reason for termination/cessation.");
        return;
      }
    }

    if (isPoorAttendanceWarning && !incidentDates.trim()) {
      toast.error("Please enter the absence / late dates to list in the warning letter.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await finalizeBehavioralOutcome(issueId, {
        outcome,
        pipDuration: outcome === "PIP" ? Number(pipDuration) : undefined,
        suspensionStartDate: outcome === "SUSPENSION" ? suspensionStartDate : undefined,
        suspensionEndDate: outcome === "SUSPENSION" ? suspensionEndDate : undefined,
        lastWorkingDate: ["TERMINATION", "DETAILED_TERMINATION", "CESSATION_OF_EMPLOYMENT"].includes(outcome) ? lastWorkingDate : undefined,
        cessationReason: outcome === "CESSATION_OF_EMPLOYMENT" || outcome === "TERMINATION" || outcome === "DETAILED_TERMINATION"
          ? (cessationReason === "OTHER" ? customReason : cessationReason)
          : undefined,
        // Custom suspension fields:
        suspensionDuration: outcome === "SUSPENSION" ? suspensionDuration : undefined,
        suspensionPayStatus: outcome === "SUSPENSION" ? suspensionPayStatus : undefined,
        preliminaryInvestigationDate: outcome === "SUSPENSION" ? preliminaryInvestigationDate : undefined,
        investigationSubject: outcome === "SUSPENSION" ? investigationSubject : undefined,
        statementDate: outcome === "SUSPENSION" ? statementDate : undefined,
        incidentDates: outcome === "SUSPENSION" || isPoorAttendanceWarning ? incidentDates : undefined,
        misconductDescription: outcome === "SUSPENSION" ? misconductDescription : undefined,
        suspensionEffectiveStatus: outcome === "SUSPENSION" ? suspensionEffectiveStatus : undefined,
        suspensionEffectiveDate: outcome === "SUSPENSION" ? (suspensionEffectiveStatus === "effective immediately" ? undefined : suspensionEffectiveDate) : undefined,
        handoverRecipient: outcome === "SUSPENSION" ? handoverRecipient : undefined,
      });
      if (res?.success) {
        toast.success("Outcome finalized successfully.");
        router.back();
      } else {
        toast.error(res?.message || "Failed to finalize.");
      }
    } catch (e: any) {
      toast.error(e.message || "An error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-8 flex justify-center items-center">
        <div className="animate-pulse bg-white p-6 rounded-2xl w-full max-w-3xl h-96"></div>
      </div>
    );
  }

  if (!data) return <div className="p-8">Record not found.</div>;

  return (
    <HrGuard allowedRoles={[Role.HR_OPS, Role.HR_MANAGER]}>
      <div className="min-h-screen bg-gray-50 p-4 md:p-8 space-y-6">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
            className="hover:bg-white rounded-full bg-white shadow-sm h-10 w-10 text-gray-500 hover:text-gray-900"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Behavioral Issue Details</h1>
            <p className="text-sm text-gray-500 mt-1 font-medium bg-emerald-100/50 text-emerald-800 px-2 py-0.5 rounded inline-block">
              Status: {data.status === "PENDING_INITIAL_APPROVAL" ? "PENDING DIVISION HEAD APPROVAL" : data.status.replace(/_/g, " ")}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl">
          {/* LEFT: Details */}
          <div className="md:col-span-2 space-y-6">
            <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-4">
              <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <FileText className="h-5 w-5 text-indigo-500" />
                Issue Information
              </h2>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-gray-500">Employee</p>
                  <p className="font-semibold text-gray-900">{data.employee?.fullName}</p>
                </div>
                <div>
                  <p className="text-gray-500">Initiator</p>
                  <p className="font-semibold text-gray-900">{data.initiator?.fullName} ({data.initiatorRole})</p>
                </div>
                <div>
                  <p className="text-gray-500">Issue Type</p>
                  <p className="font-semibold text-gray-900">{data.issueType.replace(/_/g, " ")}</p>
                </div>
                <div>
                  <p className="text-gray-500">Incident Date</p>
                  <p className="font-semibold text-gray-900">{new Date(data.incidentDate).toLocaleDateString()}</p>
                </div>
              </div>
              <div className="pt-2 border-t border-gray-100">
                <p className="text-gray-500 text-sm mb-1">Description</p>
                <p className="font-medium text-gray-800 bg-gray-50 p-3 rounded-xl text-sm leading-relaxed whitespace-pre-wrap">
                  {data.description}
                </p>
              </div>
            </div>

            {/* Middle: Investigation (Only if approved by HRBP) */}
            {data.status !== "PENDING_INITIAL_APPROVAL" && data.status !== "PENDING_HRBP_REVIEW" && data.status !== "REJECTED" && (
              <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-4">
                <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-amber-500" />
                  HR Investigation Process
                </h2>
                <div className="space-y-3">
                  <label className="text-sm font-semibold text-gray-700">Investigation Findings & Notes</label>
                  <Textarea
                    value={investigationNotes}
                    onChange={(e) => setInvestigationNotes(e.target.value)}
                    disabled={data.status === "COMPLETED" || data.status === "OUTCOME_PENDING" || data.isInvestigated}
                    placeholder="Enter discussion details and findings..."
                    className="min-h-[120px] rounded-xl shadow-sm focus:border-amber-500 resize-none"
                  />
                  {!(data.status === "COMPLETED" || data.status === "OUTCOME_PENDING" || data.isInvestigated) && (
                    <Button
                      onClick={handleRecordInvestigation}
                      disabled={submitting}
                      className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl h-10 px-6 font-semibold shadow-sm"
                    >
                      {submitting ? "Saving..." : "Record Investigation"}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Outcome/Action Panel */}
          <div className="space-y-6">
            <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-6 space-y-6 sticky top-6">
              <h3 className="font-semibold text-gray-900">Final Outcome Action</h3>
              {data.status === "OUTCOME_PENDING" ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Select Action Protocol</label>
                    <Select value={outcome} onValueChange={setOutcome}>
                      <SelectTrigger className="h-10 rounded-xl shadow-sm focus:ring-rose-500">
                        <SelectValue placeholder="Select outcome..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="FIRST_WARNING">
                          {data.issueType === "PUNCTUALITY" ? "1st Warning Letter (Poor Attendance)" : "1st Warning Letter"}
                        </SelectItem>
                        <SelectItem value="PIP">Initiate PIP</SelectItem>
                        <SelectItem value="SUSPENSION">Suspension</SelectItem>
                        <SelectItem value="TERMINATION">Termination</SelectItem>
                        <SelectItem value="DETAILED_TERMINATION">Detailed Termination Letter</SelectItem>
                        <SelectItem value="CESSATION_OF_EMPLOYMENT">Cessation of Contract</SelectItem>
                      </SelectContent>
                    </Select>
                    {isPoorAttendanceWarning && (
                      <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
                        <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Absence / Late Date(s)</label>
                        <Input
                          type="text"
                          placeholder="e.g. 2026-01-12, 2026-01-15"
                          value={incidentDates}
                          onChange={(e) => setIncidentDates(e.target.value)}
                          className="h-10 rounded-xl text-sm"
                        />
                        <p className="text-[11px] text-gray-500">Separate each date with a comma. Each date is listed on its own line in the letter.</p>
                      </div>
                    )}
                    {outcome === "PIP" && (
                      <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
                        <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">PIP Duration (Days)</label>
                        <Select value={pipDuration} onValueChange={setPipDuration}>
                          <SelectTrigger className="h-10 rounded-xl shadow-sm border-blue-200">
                            <SelectValue placeholder="Select days..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="15">15 Days</SelectItem>
                            <SelectItem value="30">30 Days</SelectItem>
                            <SelectItem value="60">60 Days</SelectItem>
                            <SelectItem value="90">90 Days</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    {outcome === "SUSPENSION" && (
                      <div className="space-y-3 pt-2 animate-in fade-in slide-in-from-top-2 text-left">
                        {/* Dates grid */}
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Suspension Start</label>
                            <Input
                              type="date"
                              min={new Date().toISOString().split("T")[0]}
                              value={suspensionStartDate}
                              onChange={(e) => setSuspensionStartDate(e.target.value)}
                              className="h-10 rounded-xl border-amber-200 focus:ring-amber-500 text-sm"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Suspension End</label>
                            <Input
                              type="date"
                              min={suspensionStartDate || new Date().toISOString().split("T")[0]}
                              value={suspensionEndDate}
                              onChange={(e) => setSuspensionEndDate(e.target.value)}
                              className="h-10 rounded-xl border-amber-200 focus:ring-amber-500 text-sm"
                            />
                          </div>
                        </div>

                        {suspensionDuration && (
                          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
                            Suspension period: <span className="font-semibold">{suspensionDuration} day{suspensionDuration === "1" ? "" : "s"}</span>{" "}
                            <span className="text-amber-600">(auto-calculated from dates)</span>
                          </p>
                        )}

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Pay Status</label>
                          <Select value={suspensionPayStatus} onValueChange={setSuspensionPayStatus}>
                            <SelectTrigger className="h-10 rounded-xl text-sm">
                              <SelectValue placeholder="Pay status..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="with">With Pay</SelectItem>
                              <SelectItem value="without">Without Pay</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        {/* Preliminary Investigation info */}
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Prelim. Investigation Date</label>
                            <Input
                              type="date"
                              value={preliminaryInvestigationDate}
                              onChange={(e) => setPreliminaryInvestigationDate(e.target.value)}
                              className="h-10 rounded-xl text-sm"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Investigation Subject</label>
                            <Input
                              type="text"
                              value={investigationSubject}
                              onChange={(e) => setInvestigationSubject(e.target.value)}
                              className="h-10 rounded-xl text-sm"
                            />
                          </div>
                        </div>

                        {/* Statement Date & Incident Dates */}
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Statement Date</label>
                            <Input
                              type="date"
                              value={statementDate}
                              onChange={(e) => setStatementDate(e.target.value)}
                              className="h-10 rounded-xl text-sm"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Incident Date(s)</label>
                            <Input
                              type="text"
                              placeholder="e.g. 2026-05-20"
                              value={incidentDates}
                              onChange={(e) => setIncidentDates(e.target.value)}
                              className="h-10 rounded-xl text-sm"
                            />
                          </div>
                        </div>

                        {/* Misconduct description */}
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Alleged Misconduct Description</label>
                          <Textarea
                            value={misconductDescription}
                            onChange={(e) => setMisconductDescription(e.target.value)}
                            className="min-h-[60px] rounded-xl text-sm resize-none"
                          />
                        </div>

                        {/* Effective status & Handover recipient */}
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Effective Status</label>
                            <Select value={suspensionEffectiveStatus} onValueChange={setSuspensionEffectiveStatus}>
                              <SelectTrigger className="h-10 rounded-xl text-sm">
                                <SelectValue placeholder="Effective..." />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="effective immediately">Immediately</SelectItem>
                                <SelectItem value="with effect from">With effect from date</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Handover Recipient</label>
                            <Input
                              type="text"
                              value={handoverRecipient}
                              onChange={(e) => setHandoverRecipient(e.target.value)}
                              className="h-10 rounded-xl text-sm"
                            />
                          </div>
                        </div>

                        {suspensionEffectiveStatus === "with effect from" && (
                          <div className="space-y-1 animate-in fade-in slide-in-from-top-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Suspension Effective Date</label>
                            <Input
                              type="date"
                              value={suspensionEffectiveDate}
                              onChange={(e) => setSuspensionEffectiveDate(e.target.value)}
                              className="h-10 rounded-xl text-sm"
                            />
                          </div>
                        )}
                      </div>
                    )}
                    {["TERMINATION", "DETAILED_TERMINATION", "CESSATION_OF_EMPLOYMENT"].includes(outcome) && (
                      <div className="space-y-3 pt-2 animate-in fade-in slide-in-from-top-2">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Last Working Date</label>
                          <Input
                            type="date"
                            min={new Date().toISOString().split("T")[0]}
                            value={lastWorkingDate}
                            onChange={(e) => setLastWorkingDate(e.target.value)}
                            className="h-10 rounded-xl border-rose-200 focus:ring-rose-500 text-sm"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Reason for Termination/Cessation</label>
                          <Select value={cessationReason} onValueChange={setCessationReason}>
                            <SelectTrigger className="h-10 rounded-xl border-rose-200 focus:ring-rose-500 text-sm">
                              <SelectValue placeholder="Select reason..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="completion of your contract period">Completion of contract period</SelectItem>
                              <SelectItem value="performance review">Performance review</SelectItem>
                              <SelectItem value="resignation submission">Resignation submission</SelectItem>
                              <SelectItem value="business restructuring">Business restructuring</SelectItem>
                              <SelectItem value="repeated behavioral violations">Repeated behavioral violations</SelectItem>
                              <SelectItem value="serious misconduct">Serious misconduct</SelectItem>
                              <SelectItem value="breach of employment contract">Breach of employment contract</SelectItem>
                              <SelectItem value="OTHER">Other (Specify below)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        {cessationReason === "OTHER" && (
                          <div className="space-y-1 animate-in fade-in slide-in-from-top-1">
                            <Input
                              placeholder="Type custom reason here..."
                              className="h-10 rounded-xl border-rose-200 focus:ring-rose-500 text-sm"
                              onChange={(e) => {
                                // We'll handle this by updating a temporary state and then using it in handleFinalize
                                // But since cessationReason is used directly, we might need a separate state for the text.
                                setCustomReason(e.target.value);
                              }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <Button
                    onClick={handleFinalize}
                    disabled={submitting}
                    className={`w-full text-white rounded-xl h-12 font-bold shadow-sm transition-all ${outcome === "PIP" ? "bg-blue-600 hover:bg-blue-700" : "bg-rose-600 hover:bg-rose-700"
                      }`}
                  >
                    {submitting ? (
                      <Loader2 className="animate-spin h-5 w-5" />
                    ) : (
                      <>
                        <Send className="h-4 w-4 mr-2" />
                        {outcome === "PIP" ? "Finalize & Initiate PIP" : "Finalize & Generate Docs"}
                      </>
                    )}
                  </Button>
                </div>
              ) : data.status === "COMPLETED" ? (
                <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-xl text-center">
                  <CheckCircle className="h-8 w-8 text-emerald-500 mx-auto mb-2" />
                  <p className="font-semibold text-emerald-800 text-sm">Action Finalized</p>
                  <p className="text-emerald-600 text-xs mt-1">Outcome: {data.outcomeType?.replace(/_/g, " ")}</p>
                </div>
              ) : (
                <div className="bg-gray-50 border border-gray-100 p-4 rounded-xl text-center">
                  <p className="text-gray-500 text-sm font-medium">Investigation must be recorded before finalizing.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </HrGuard>
  );
}
