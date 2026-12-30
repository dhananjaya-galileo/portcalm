"use client";

import { format } from "date-fns";
import {
  Briefcase,
  FileText,
  Building2,
  HeartPulse,
  Landmark,
  Stamp,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatHealthCheckAppointmentTimesDisplay } from "@/lib/healthCheckAppointmentTime";

export interface BatchDetailsData {
  leBatch?: {
    batchNo?: string;
    batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
    purpose?: "ONBOARDING" | "RESTAMPING" | "LE_REAPPLY";
    status?: "OPEN" | "CLOSED";
    batchDate?: string;
  } | null;
  leCoverLetter?: { uploaded?: boolean } | null;
  pcecCoverLetter?: { uploaded?: boolean; isApproved?: boolean } | null;
  invitationLetter?: { uploaded?: boolean; isApproved?: boolean } | null;
  pcecBatch?: {
    requestNo?: string;
    batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
    purpose?: "ONBOARDING" | "RENEWAL" | "RESTAMPING";
    status?: "OPEN" | "APPROVED";
    createdAt?: string;
  } | null;
  dieBatch?: {
    pcecRefNo?: string;
    batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
    status?: "OPEN" | "CLOSED";
    createdAt?: string;
  } | null;
  hcuBatch?: {
    batchNo?: string;
    batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
    purpose?: "ONBOARDING" | "RENEWAL";
    status?: "OPEN" | "CLOSED";
    batchDate?: string;
  } | null;
  hcuBooking?: {
    scheduledDate?: string | null;
    scheduledTimeSlots?: string | null;
    confirmedSlot?: string | null;
    visaTeamConfirmed?: boolean;
    slotNotAvailable?: boolean;
    bookingDocumentUploaded?: boolean;
    resultStatus?: "PENDING" | "COMPLETED" | "APPROVED" | "REJECTED" | null;
  } | null;
  rvBatch?: {
    batchNo?: string;
    batchType?: "EMPLOYEE" | "DEPENDANT";
    purpose?: "ONBOARDING" | "RENEWAL";
    status?: "OPEN" | "CLOSED";
    batchDate?: string;
  } | null;
  rvRequestBatch?: {
    requestNo?: string;
    batchType?: "EMPLOYEE" | "DEPENDANT";
    purpose?: "ONBOARDING" | "RENEWAL";
    status?: "OPEN" | "APPROVED" | "CLOSED";
    createdAt?: string;
  } | null;
}

function safe(val: unknown): string {
  if (val === null || val === undefined || val === "") return "-";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  return String(val);
}

export default function BatchDetailsTabs({ data }: { data?: BatchDetailsData | null }) {
  return (
              <Tabs defaultValue="le-batch" className="w-full">
                <TabsList className="grid w-full grid-cols-3 sm:grid-cols-6 h-auto bg-gray-100 p-1 rounded-xl gap-1">
                  <TabsTrigger
                    value="le-batch"
                    className="rounded-lg py-2 gap-1.5 font-semibold text-gray-600 data-[state=active]:bg-white data-[state=active]:text-blue-600 data-[state=active]:shadow-sm"
                  >
                    <Briefcase className="h-4 w-4" />
                    LE Batch
                  </TabsTrigger>
                  <TabsTrigger
                    value="pcec-batch"
                    className="rounded-lg py-2 gap-1.5 font-semibold text-gray-600 data-[state=active]:bg-white data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm"
                  >
                    <FileText className="h-4 w-4" />
                    PCEC Batch
                  </TabsTrigger>
                  <TabsTrigger
                    value="die-batch"
                    className="rounded-lg py-2 gap-1.5 font-semibold text-gray-600 data-[state=active]:bg-white data-[state=active]:text-teal-600 data-[state=active]:shadow-sm"
                  >
                    <Building2 className="h-4 w-4" />
                    DIE Batch
                  </TabsTrigger>
                  <TabsTrigger
                    value="hcu-batch"
                    className="rounded-lg py-2 gap-1.5 font-semibold text-gray-600 data-[state=active]:bg-white data-[state=active]:text-amber-600 data-[state=active]:shadow-sm"
                  >
                    <HeartPulse className="h-4 w-4" />
                    HCU Batch
                  </TabsTrigger>
                  <TabsTrigger
                    value="rv-batch"
                    className="rounded-lg py-2 gap-1.5 font-semibold text-gray-600 data-[state=active]:bg-white data-[state=active]:text-purple-600 data-[state=active]:shadow-sm"
                  >
                    <Landmark className="h-4 w-4" />
                    RV Batch
                  </TabsTrigger>
                  <TabsTrigger
                    value="rv-request-batch"
                    className="rounded-lg py-2 gap-1.5 font-semibold text-gray-600 data-[state=active]:bg-white data-[state=active]:text-fuchsia-600 data-[state=active]:shadow-sm"
                  >
                    <Stamp className="h-4 w-4" />
                    RV Request
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="le-batch" className="mt-4">
                  <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-blue-50/70 to-white p-4">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
                          <Briefcase className="h-5 w-5 text-blue-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">
                            LE Batch Assignment
                          </p>
                          <p className="text-xs text-gray-500">
                            Latest batch this candidate is assigned to
                          </p>
                        </div>
                      </div>
                      {data?.leBatch?.status && (
                        <Badge
                          className={
                            data.leBatch.status === "OPEN"
                              ? "bg-green-50 text-green-700 border-green-200"
                              : "bg-gray-100 text-gray-600 border-gray-200"
                          }
                        >
                          {data.leBatch.status === "OPEN" ? "Open" : "Closed"}
                        </Badge>
                      )}
                    </div>

                    {data?.leBatch ? (
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Batch No
                          </span>
                          <p className="font-semibold text-gray-900 mt-0.5">
                            {safe(data.leBatch.batchNo)}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Batch Date
                          </span>
                          <p className="font-semibold text-gray-900 mt-0.5 flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-gray-400" />
                            {data.leBatch.batchDate
                              ? format(new Date(data.leBatch.batchDate), "PPP")
                              : "-"}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Type
                          </span>
                          <div className="mt-1">
                            <Badge
                              className={
                                data.leBatch.batchType === "EMPLOYEE"
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : "bg-blue-50 text-blue-700 border-blue-200"
                              }
                            >
                              {data.leBatch.batchType === "EMPLOYEE"
                                ? "Employee"
                                : "Candidate"}
                            </Badge>
                          </div>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Purpose
                          </span>
                          <div className="mt-1">
                            <Badge
                              className={
                                data.leBatch.purpose === "RESTAMPING"
                                  ? "bg-violet-50 text-violet-700 border-violet-200"
                                  : data.leBatch.purpose === "LE_REAPPLY"
                                    ? "bg-orange-50 text-orange-700 border-orange-200"
                                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                              }
                            >
                              {data.leBatch.purpose === "RESTAMPING"
                                ? "Restamping"
                                : data.leBatch.purpose === "LE_REAPPLY"
                                  ? "LE Reapply"
                                  : "Onboarding"}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-gray-400 py-1">
                        <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                        <span>
                          Candidate is not currently assigned to any LE batch.
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-cyan-50/70 to-white p-4 mt-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-cyan-100 flex items-center justify-center flex-shrink-0">
                          <FileText className="h-5 w-5 text-cyan-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">
                            LE Cover Letter
                          </p>
                          <p className="text-xs text-gray-500">
                            Document upload status
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {data?.leCoverLetter?.uploaded ? (
                          <>
                            <CheckCircle2 className="h-4 w-4 text-green-600" />
                            <span className="font-semibold text-gray-900">
                              Uploaded
                            </span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-4 w-4 text-red-500" />
                            <span className="font-semibold text-gray-900">
                              Not Uploaded
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-violet-50/70 to-white p-4 mt-4">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-violet-100 flex items-center justify-center flex-shrink-0">
                          <FileText className="h-5 w-5 text-violet-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">
                            PCEC Cover Letter
                          </p>
                          <p className="text-xs text-gray-500">
                            Document status &amp; Division approval
                          </p>
                        </div>
                      </div>
                      <Badge
                        className={
                          !data?.pcecCoverLetter?.uploaded
                            ? "bg-gray-100 text-gray-600 border-gray-200"
                            : data?.pcecCoverLetter?.isApproved
                              ? "bg-green-50 text-green-700 border-green-200"
                              : "bg-blue-50 text-blue-700 border-blue-200"
                        }
                      >
                        {!data?.pcecCoverLetter?.uploaded
                          ? "Not Uploaded"
                          : data?.pcecCoverLetter?.isApproved
                            ? "Approved"
                            : "Pending Approval"}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <span className="text-[10px] uppercase tracking-wide text-gray-400">
                          Document Uploaded
                        </span>
                        <div className="mt-1 flex items-center gap-1.5">
                          {data?.pcecCoverLetter?.uploaded ? (
                            <>
                              <CheckCircle2 className="h-4 w-4 text-green-600" />
                              <span className="font-semibold text-gray-900">
                                Yes
                              </span>
                            </>
                          ) : (
                            <>
                              <XCircle className="h-4 w-4 text-red-500" />
                              <span className="font-semibold text-gray-900">
                                No
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wide text-gray-400">
                          Approved By Division
                        </span>
                        <div className="mt-1 flex items-center gap-1.5">
                          {data?.pcecCoverLetter?.isApproved ? (
                            <>
                              <CheckCircle2 className="h-4 w-4 text-green-600" />
                              <span className="font-semibold text-gray-900">
                                Yes
                              </span>
                            </>
                          ) : (
                            <>
                              <XCircle className="h-4 w-4 text-gray-400" />
                              <span className="font-semibold text-gray-900">
                                No
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-rose-50/70 to-white p-4 mt-4">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-rose-100 flex items-center justify-center flex-shrink-0">
                          <FileText className="h-5 w-5 text-rose-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">
                            Invitation Letter
                          </p>
                          <p className="text-xs text-gray-500">
                            Document status &amp; approval
                          </p>
                        </div>
                      </div>
                      <Badge
                        className={
                          !data?.invitationLetter?.uploaded
                            ? "bg-gray-100 text-gray-600 border-gray-200"
                            : data?.invitationLetter?.isApproved
                              ? "bg-green-50 text-green-700 border-green-200"
                              : "bg-blue-50 text-blue-700 border-blue-200"
                        }
                      >
                        {!data?.invitationLetter?.uploaded
                          ? "Not Uploaded"
                          : data?.invitationLetter?.isApproved
                            ? "Approved"
                            : "Pending Approval"}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <span className="text-[10px] uppercase tracking-wide text-gray-400">
                          Document Uploaded
                        </span>
                        <div className="mt-1 flex items-center gap-1.5">
                          {data?.invitationLetter?.uploaded ? (
                            <>
                              <CheckCircle2 className="h-4 w-4 text-green-600" />
                              <span className="font-semibold text-gray-900">
                                Yes
                              </span>
                            </>
                          ) : (
                            <>
                              <XCircle className="h-4 w-4 text-red-500" />
                              <span className="font-semibold text-gray-900">
                                No
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wide text-gray-400">
                          Approved By GM HR
                        </span>
                        <div className="mt-1 flex items-center gap-1.5">
                          {data?.invitationLetter?.isApproved ? (
                            <>
                              <CheckCircle2 className="h-4 w-4 text-green-600" />
                              <span className="font-semibold text-gray-900">
                                Yes
                              </span>
                            </>
                          ) : (
                            <>
                              <XCircle className="h-4 w-4 text-gray-400" />
                              <span className="font-semibold text-gray-900">
                                No
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="pcec-batch" className="mt-4">
                  <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-indigo-50/70 to-white p-4">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-indigo-100 flex items-center justify-center flex-shrink-0">
                          <FileText className="h-5 w-5 text-indigo-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">
                            PCEC Batch Assignment
                          </p>
                          <p className="text-xs text-gray-500">
                            Latest PCEC batch this candidate is assigned to
                          </p>
                        </div>
                      </div>
                      {data?.pcecBatch?.status && (
                        <Badge
                          className={
                            data.pcecBatch.status === "APPROVED"
                              ? "bg-blue-50 text-blue-700 border-blue-200"
                              : "bg-green-50 text-green-700 border-green-200"
                          }
                        >
                          {data.pcecBatch.status === "APPROVED"
                            ? "Approved"
                            : "Open"}
                        </Badge>
                      )}
                    </div>

                    {data?.pcecBatch ? (
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Request No
                          </span>
                          <p className="font-semibold text-gray-900 mt-0.5">
                            {safe(data.pcecBatch.requestNo)}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Created On
                          </span>
                          <p className="font-semibold text-gray-900 mt-0.5 flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-gray-400" />
                            {data.pcecBatch.createdAt
                              ? format(
                                  new Date(data.pcecBatch.createdAt),
                                  "PPP",
                                )
                              : "-"}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Type
                          </span>
                          <div className="mt-1">
                            <Badge
                              className={
                                data.pcecBatch.batchType === "EMPLOYEE"
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : "bg-blue-50 text-blue-700 border-blue-200"
                              }
                            >
                              {data.pcecBatch.batchType === "EMPLOYEE"
                                ? "Employee"
                                : "Candidate"}
                            </Badge>
                          </div>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Purpose
                          </span>
                          <div className="mt-1">
                            <Badge
                              className={
                                data.pcecBatch.purpose === "RESTAMPING"
                                  ? "bg-violet-50 text-violet-700 border-violet-200"
                                  : data.pcecBatch.purpose === "RENEWAL"
                                    ? "bg-orange-50 text-orange-700 border-orange-200"
                                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                              }
                            >
                              {data.pcecBatch.purpose === "RESTAMPING"
                                ? "Restamping"
                                : data.pcecBatch.purpose === "RENEWAL"
                                  ? "Renewal"
                                  : "Onboarding"}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-gray-400 py-1">
                        <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                        <span>
                          Candidate is not currently assigned to any PCEC batch.
                        </span>
                      </div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="die-batch" className="mt-4">
                  <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-teal-50/70 to-white p-4">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-teal-100 flex items-center justify-center flex-shrink-0">
                          <Building2 className="h-5 w-5 text-teal-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">
                            DIE Batch Assignment
                          </p>
                          <p className="text-xs text-gray-500">
                            Latest DIE batch this candidate is assigned to
                          </p>
                        </div>
                      </div>
                      {data?.dieBatch?.status && (
                        <Badge
                          className={
                            data.dieBatch.status === "OPEN"
                              ? "bg-green-50 text-green-700 border-green-200"
                              : "bg-gray-100 text-gray-600 border-gray-200"
                          }
                        >
                          {data.dieBatch.status === "OPEN" ? "Open" : "Closed"}
                        </Badge>
                      )}
                    </div>

                    {data?.dieBatch ? (
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            PCEC Ref No
                          </span>
                          <p className="font-semibold text-gray-900 mt-0.5">
                            {safe(data.dieBatch.pcecRefNo)}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Created On
                          </span>
                          <p className="font-semibold text-gray-900 mt-0.5 flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-gray-400" />
                            {data.dieBatch.createdAt
                              ? format(new Date(data.dieBatch.createdAt), "PPP")
                              : "-"}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Type
                          </span>
                          <div className="mt-1">
                            <Badge
                              className={
                                data.dieBatch.batchType === "EMPLOYEE"
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : "bg-blue-50 text-blue-700 border-blue-200"
                              }
                            >
                              {data.dieBatch.batchType === "EMPLOYEE"
                                ? "Employee"
                                : "Candidate"}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-gray-400 py-1">
                        <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                        <span>
                          Candidate is not currently assigned to any DIE batch.
                        </span>
                      </div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="hcu-batch" className="mt-4">
                  <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-amber-50/70 to-white p-4">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-amber-100 flex items-center justify-center flex-shrink-0">
                          <HeartPulse className="h-5 w-5 text-amber-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">
                            HCU Batch Assignment
                          </p>
                          <p className="text-xs text-gray-500">
                            Latest HCU batch this candidate is assigned to
                          </p>
                        </div>
                      </div>
                      {data?.hcuBatch?.status && (
                        <Badge
                          className={
                            data.hcuBatch.status === "OPEN"
                              ? "bg-green-50 text-green-700 border-green-200"
                              : "bg-gray-100 text-gray-600 border-gray-200"
                          }
                        >
                          {data.hcuBatch.status === "OPEN" ? "Open" : "Closed"}
                        </Badge>
                      )}
                    </div>

                    {data?.hcuBatch ? (
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Batch No
                          </span>
                          <p className="font-semibold text-gray-900 mt-0.5">
                            {safe(data.hcuBatch.batchNo)}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Batch Date
                          </span>
                          <p className="font-semibold text-gray-900 mt-0.5 flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-gray-400" />
                            {data.hcuBatch.batchDate
                              ? format(new Date(data.hcuBatch.batchDate), "PPP")
                              : "-"}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Type
                          </span>
                          <div className="mt-1">
                            <Badge
                              className={
                                data.hcuBatch.batchType === "EMPLOYEE"
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : "bg-blue-50 text-blue-700 border-blue-200"
                              }
                            >
                              {data.hcuBatch.batchType === "EMPLOYEE"
                                ? "Employee"
                                : "Candidate"}
                            </Badge>
                          </div>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Purpose
                          </span>
                          <div className="mt-1">
                            <Badge
                              className={
                                data.hcuBatch.purpose === "RENEWAL"
                                  ? "bg-orange-50 text-orange-700 border-orange-200"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
                              }
                            >
                              {data.hcuBatch.purpose === "RENEWAL"
                                ? "Renewal"
                                : "Onboarding"}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-gray-400 py-1">
                        <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                        <span>
                          Candidate is not currently assigned to any HCU batch.
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-sky-50/70 to-white p-4 mt-4">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-sky-100 flex items-center justify-center flex-shrink-0">
                          <Clock className="h-5 w-5 text-sky-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">
                            HCU Booking
                          </p>
                          <p className="text-xs text-gray-500">
                            Division schedule &amp; Visa team confirmation
                          </p>
                        </div>
                      </div>
                      <Badge
                        className={
                          data?.hcuBooking?.slotNotAvailable
                            ? "bg-red-50 text-red-700 border-red-200"
                            : data?.hcuBooking?.visaTeamConfirmed
                              ? "bg-green-50 text-green-700 border-green-200"
                              : data?.hcuBooking?.scheduledDate
                                ? "bg-blue-50 text-blue-700 border-blue-200"
                                : "bg-gray-100 text-gray-600 border-gray-200"
                        }
                      >
                        {data?.hcuBooking?.slotNotAvailable
                          ? "Slot Unavailable"
                          : data?.hcuBooking?.visaTeamConfirmed
                            ? "Confirmed"
                            : data?.hcuBooking?.scheduledDate
                              ? "Pending Confirmation"
                              : "Not Scheduled"}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <span className="text-[10px] uppercase tracking-wide text-gray-400">
                          Scheduled By Division
                        </span>
                        <p className="font-semibold text-gray-900 mt-0.5 flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-gray-400" />
                          {data?.hcuBooking?.scheduledDate
                            ? format(
                                new Date(data.hcuBooking.scheduledDate),
                                "PPP",
                              )
                            : "-"}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wide text-gray-400">
                          Proposed Time Slots
                        </span>
                        <p className="font-semibold text-gray-900 mt-0.5">
                          {formatHealthCheckAppointmentTimesDisplay(
                            data?.hcuBooking?.scheduledTimeSlots,
                          ) || "-"}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wide text-gray-400">
                          Visa Team Confirmed
                        </span>
                        <div className="mt-1 flex items-center gap-1.5">
                          {data?.hcuBooking?.visaTeamConfirmed ? (
                            <>
                              <CheckCircle2 className="h-4 w-4 text-green-600" />
                              <span className="font-semibold text-gray-900">
                                Yes
                              </span>
                            </>
                          ) : (
                            <>
                              <XCircle className="h-4 w-4 text-gray-400" />
                              <span className="font-semibold text-gray-900">
                                No
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wide text-gray-400">
                          Confirmed Slot
                        </span>
                        <p className="font-semibold text-gray-900 mt-0.5">
                          {safe(data?.hcuBooking?.confirmedSlot)}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wide text-gray-400">
                          Booking Document
                        </span>
                        <div className="mt-1 flex items-center gap-1.5">
                          {data?.hcuBooking?.bookingDocumentUploaded ? (
                            <>
                              <CheckCircle2 className="h-4 w-4 text-green-600" />
                              <span className="font-semibold text-gray-900">
                                Uploaded
                              </span>
                            </>
                          ) : (
                            <>
                              <XCircle className="h-4 w-4 text-red-500" />
                              <span className="font-semibold text-gray-900">
                                Not Uploaded
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wide text-gray-400">
                          Health Check Result
                        </span>
                        <div className="mt-1">
                          <Badge
                            className={
                              data?.hcuBooking?.resultStatus === "APPROVED"
                                ? "bg-green-50 text-green-700 border-green-200"
                                : data?.hcuBooking?.resultStatus ===
                                    "REJECTED"
                                  ? "bg-red-50 text-red-700 border-red-200"
                                  : data?.hcuBooking?.resultStatus ===
                                      "COMPLETED"
                                    ? "bg-blue-50 text-blue-700 border-blue-200"
                                    : "bg-gray-100 text-gray-600 border-gray-200"
                            }
                          >
                            {data?.hcuBooking?.resultStatus === "APPROVED"
                              ? "Approved"
                              : data?.hcuBooking?.resultStatus === "REJECTED"
                                ? "Rejected"
                                : data?.hcuBooking?.resultStatus ===
                                    "COMPLETED"
                                  ? "Completed"
                                  : "Pending"}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="rv-batch" className="mt-4">
                  <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-purple-50/70 to-white p-4">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-purple-100 flex items-center justify-center flex-shrink-0">
                          <Landmark className="h-5 w-5 text-purple-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">
                            RV Batch Assignment
                          </p>
                          <p className="text-xs text-gray-500">
                            Latest RV batch this candidate is assigned to
                          </p>
                        </div>
                      </div>
                      {data?.rvBatch?.status && (
                        <Badge
                          className={
                            data.rvBatch.status === "OPEN"
                              ? "bg-green-50 text-green-700 border-green-200"
                              : "bg-gray-100 text-gray-600 border-gray-200"
                          }
                        >
                          {data.rvBatch.status === "OPEN" ? "Open" : "Closed"}
                        </Badge>
                      )}
                    </div>

                    {data?.rvBatch ? (
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Batch No
                          </span>
                          <p className="font-semibold text-gray-900 mt-0.5">
                            {safe(data.rvBatch.batchNo)}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Batch Date
                          </span>
                          <p className="font-semibold text-gray-900 mt-0.5 flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-gray-400" />
                            {data.rvBatch.batchDate
                              ? format(new Date(data.rvBatch.batchDate), "PPP")
                              : "-"}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Type
                          </span>
                          <div className="mt-1">
                            <Badge className="bg-amber-50 text-amber-700 border-amber-200">
                              Employee
                            </Badge>
                          </div>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Purpose
                          </span>
                          <div className="mt-1">
                            <Badge
                              className={
                                data.rvBatch.purpose === "RENEWAL"
                                  ? "bg-orange-50 text-orange-700 border-orange-200"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
                              }
                            >
                              {data.rvBatch.purpose === "RENEWAL"
                                ? "Renewal"
                                : "Onboarding"}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-gray-400 py-1">
                        <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                        <span>
                          Candidate is not currently assigned to any RV batch.
                        </span>
                      </div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="rv-request-batch" className="mt-4">
                  <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-fuchsia-50/70 to-white p-4">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-fuchsia-100 flex items-center justify-center flex-shrink-0">
                          <Stamp className="h-5 w-5 text-fuchsia-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">
                            RV Request Batch
                          </p>
                          <p className="text-xs text-gray-500">
                            Latest RV request batch this candidate is
                            assigned to
                          </p>
                        </div>
                      </div>
                      {data?.rvRequestBatch?.status && (
                        <Badge
                          className={
                            data.rvRequestBatch.status === "APPROVED"
                              ? "bg-blue-50 text-blue-700 border-blue-200"
                              : data.rvRequestBatch.status === "CLOSED"
                                ? "bg-gray-100 text-gray-600 border-gray-200"
                                : "bg-green-50 text-green-700 border-green-200"
                          }
                        >
                          {data.rvRequestBatch.status === "APPROVED"
                            ? "Approved"
                            : data.rvRequestBatch.status === "CLOSED"
                              ? "Closed"
                              : "Open"}
                        </Badge>
                      )}
                    </div>

                    {data?.rvRequestBatch ? (
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Request No
                          </span>
                          <p className="font-semibold text-gray-900 mt-0.5">
                            {safe(data.rvRequestBatch.requestNo)}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Created On
                          </span>
                          <p className="font-semibold text-gray-900 mt-0.5 flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-gray-400" />
                            {data.rvRequestBatch.createdAt
                              ? format(
                                  new Date(data.rvRequestBatch.createdAt),
                                  "PPP",
                                )
                              : "-"}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Type
                          </span>
                          <div className="mt-1">
                            <Badge className="bg-amber-50 text-amber-700 border-amber-200">
                              Employee
                            </Badge>
                          </div>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wide text-gray-400">
                            Purpose
                          </span>
                          <div className="mt-1">
                            <Badge
                              className={
                                data.rvRequestBatch.purpose === "RENEWAL"
                                  ? "bg-orange-50 text-orange-700 border-orange-200"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
                              }
                            >
                              {data.rvRequestBatch.purpose === "RENEWAL"
                                ? "Renewal"
                                : "Onboarding"}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-gray-400 py-1">
                        <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                        <span>
                          Candidate is not currently assigned to any RV
                          request batch.
                        </span>
                      </div>
                    )}
                  </div>
                </TabsContent>
              </Tabs>
  );
}
