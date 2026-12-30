"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { 
  ClipboardClock, 
  Loader2, 
  User, 
  Calendar, 
  Target, 
  FileText,
  AlertCircle,
  ChevronLeft
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { getSubordinateById, createPipFromReview } from "@/api/hris";
import toast from "react-hot-toast";

function HrOpsCreatePipContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  
  const employeeId = searchParams.get("employeeId");
  const source = searchParams.get("source");
  const sourceId = searchParams.get("sourceId");
  const initialDuration = searchParams.get("duration");

  const [employee, setEmployee] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [duration, setDuration] = useState(initialDuration ? parseInt(initialDuration) : 30);
  const [reason, setReason] = useState(source === "behavioral" ? "Performance Improvement Plan (Behavioral)" : "");
  const [performanceGaps, setPerformanceGaps] = useState("");
  const [objectives, setObjectives] = useState("");
  const [goals, setGoals] = useState("");
  const [successCriteria, setSuccessCriteria] = useState("");
  const [supportingResources, setSupportingResources] = useState("");

  useEffect(() => {
    if (!employeeId) {
      toast.error("Employee ID is missing");
      setLoading(false);
      return;
    }

    const fetchEmployee = async () => {
      try {
        const res = await getSubordinateById(employeeId);
        if (res?.success) {
          setEmployee(res.data);
        }
      } catch (err) {
        console.error("Failed to fetch employee:", err);
        toast.error("Failed to load employee details");
      } finally {
        setLoading(false);
      }
    };

    fetchEmployee();
  }, [employeeId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId) return;

    setSubmitting(true);
    try {
      // We use the reviewId endpoint but the backend PIP controller is generic
      // If we don't have a reviewId, we pass null or use a generic create endpoint if available
      // Based on our investigation, the /:reviewId endpoint handles both
      
      const payload = {
        employeeId,
        durationDays: duration,
        reason: reason.trim(),
        performanceGaps: performanceGaps.trim(),
        objectives: objectives.trim(),
        goals: goals.trim(),
        successCriteria: successCriteria.trim(),
        supportingResources: supportingResources.trim(),
        behavioralIssueId: source === "behavioral" ? sourceId : undefined,
      };

      const res = await createPipFromReview(source === "behavioral" ? "new" : "new", payload);

      if (res?.success || res?.id) {
        toast.success("PIP initiated successfully");
        router.push("/hr-ops/pips");
      } else {
        toast.error((res as any)?.message || "Failed to initiate PIP");
      }
    } catch (err: any) {
      toast.error(err?.message || "An error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  if (!employeeId) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-4">
        <AlertCircle className="h-12 w-12 text-slate-400" />
        <h2 className="text-xl font-bold text-slate-800">Missing Employee Information</h2>
        <Button variant="outline" onClick={() => router.back()}>Go Back</Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/50 p-6 font-inter">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center gap-4">
          <Button 
            variant="ghost" 
            size="icon" 
            className="rounded-full hover:bg-white shadow-sm"
            onClick={() => router.back()}
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Initiate New PIP</h1>
            <p className="text-sm text-slate-500">
              Create a performance improvement plan for {employee?.fullName || "Employee"}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <Card className="border-slate-200 shadow-sm overflow-hidden rounded-3xl">
            <CardHeader className="bg-white border-b border-slate-100 p-8">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-indigo-50 flex items-center justify-center border border-indigo-100">
                  <User className="h-7 w-7 text-indigo-600" />
                </div>
                <div>
                  <CardTitle className="text-lg">{employee?.fullName}</CardTitle>
                  <CardDescription className="flex items-center gap-2 mt-1">
                    <Badge variant="secondary" className="bg-slate-100 text-slate-600 font-bold text-[10px]">
                      {employee?.employeeNo || "N/A"}
                    </Badge>
                    <span className="text-slate-400">•</span>
                    <span className="text-slate-500 font-medium">{employee?.designation?.title}</span>
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            
            <CardContent className="p-8 space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label className="text-slate-700 font-bold text-xs uppercase tracking-wider">PIP Duration (Days)</Label>
                  <Input 
                    type="number" 
                    value={duration} 
                    onChange={(e) => setDuration(parseInt(e.target.value))}
                    className="h-12 bg-slate-50/50 border-slate-200 focus:bg-white transition-all rounded-xl font-bold"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-700 font-bold text-xs uppercase tracking-wider">Plan Reason</Label>
                  <Input 
                    value={reason} 
                    onChange={(e) => setReason(e.target.value)}
                    className="h-12 bg-slate-50/50 border-slate-200 focus:bg-white transition-all rounded-xl"
                    placeholder="e.g. Behavioral Improvement"
                    required
                  />
                </div>
              </div>

              <div className="space-y-6">
                <div className="space-y-2">
                  <Label className="text-slate-700 font-bold text-xs uppercase tracking-wider">Performance Gaps</Label>
                  <Textarea 
                    value={performanceGaps} 
                    onChange={(e) => setPerformanceGaps(e.target.value)}
                    className="min-h-[100px] bg-slate-50/50 border-slate-200 focus:bg-white transition-all rounded-2xl"
                    placeholder="Identify specific areas where performance needs to improve..."
                    required
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label className="text-slate-700 font-bold text-xs uppercase tracking-wider">Objectives</Label>
                    <Textarea 
                      value={objectives} 
                      onChange={(e) => setObjectives(e.target.value)}
                      className="min-h-[100px] bg-slate-50/50 border-slate-200 focus:bg-white transition-all rounded-2xl"
                      placeholder="What should be achieved during this period?"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-700 font-bold text-xs uppercase tracking-wider">Specific Goals</Label>
                    <Textarea 
                      value={goals} 
                      onChange={(e) => setGoals(e.target.value)}
                      className="min-h-[100px] bg-slate-50/50 border-slate-200 focus:bg-white transition-all rounded-2xl"
                      placeholder="List measurable goals to be met..."
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label className="text-slate-700 font-bold text-xs uppercase tracking-wider">Success Criteria</Label>
                    <Textarea 
                      value={successCriteria} 
                      onChange={(e) => setSuccessCriteria(e.target.value)}
                      className="min-h-[100px] bg-slate-50/50 border-slate-200 focus:bg-white transition-all rounded-2xl"
                      placeholder="How will success be measured?"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-slate-700 font-bold text-xs uppercase tracking-wider">Supporting Resources</Label>
                    <Textarea 
                      value={supportingResources} 
                      onChange={(e) => setSupportingResources(e.target.value)}
                      className="min-h-[100px] bg-slate-50/50 border-slate-200 focus:bg-white transition-all rounded-2xl"
                      placeholder="Training, mentorship, or tools provided..."
                    />
                  </div>
                </div>
              </div>
            </CardContent>
            
            <CardFooter className="bg-slate-50/80 border-t border-slate-100 p-8 flex justify-end gap-4">
              <Button 
                type="button" 
                variant="outline" 
                className="h-12 px-8 rounded-xl font-bold"
                onClick={() => router.back()}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                className="h-12 px-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-lg shadow-indigo-100 transition-all"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Initiating...
                  </>
                ) : (
                  <>
                    <Target className="h-4 w-4 mr-2" />
                    Initiate PIP Plan
                  </>
                )}
              </Button>
            </CardFooter>
          </Card>
        </form>
      </div>
    </div>
  );
}

export default function HrOpsCreatePipPage() {
  return (
    <Suspense fallback={null}>
      <HrOpsCreatePipContent />
    </Suspense>
  );
}
