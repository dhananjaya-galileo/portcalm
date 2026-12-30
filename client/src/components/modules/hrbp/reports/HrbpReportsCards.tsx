"use client";

import { useMemo, useState } from "react";
import { format, subDays } from "date-fns";
import {
  FileText,
  LayoutGrid,
  FileSpreadsheet,
  Download,
  PlaneTakeoff,
  CheckCircle2,
  CalendarRange,
  Hourglass,
  RefreshCcw,
  ClipboardList,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import ReusableTable from "@/components/modules/hrbp/ui/ReusableTable";
import { HrStatCard } from "../HrStatCard";
import {
  exportGenericExcel,
  exportGenericPdf,
  type GenericReportRow,
  type DivisionEmployeeReportRow,
  type TotalEmployeeReportRow,
  type VisaStampedReportRow,
  type LandingEndorsementReportRow,
  type ApprovedEmployeeReportRow,
} from "./hrbpReportsExporters";

type ReportCardKey =
  | "total"
  | "division"
  | "visa"
  | "divisionVisa"
  | "landing"
  | "divisionLanding"
  | "approved"
  | "divisionApproved"
  | "monthVisa"
  | "landingExpired"
  | "monthLandingExpired"
  | "landingReissued"
  | "divisionLandingReissued"
  | "auditTurnaround";

type ApiResponse<T> = {
  success: boolean;
  message: string;
  data: T[];
};

export type HrbpReportsCardsProps = {
  fetchTotalEmployeesReport: () => Promise<ApiResponse<TotalEmployeeReportRow>>;
  fetchDivisionEmployeesReport: () => Promise<ApiResponse<DivisionEmployeeReportRow>>;
  fetchVisaStampedReport: (range: { from: string; to: string }) => Promise<
    ApiResponse<VisaStampedReportRow>
  >;
  fetchDivisionVisaStampedReport: (range: { from: string; to: string }) => Promise<
    ApiResponse<VisaStampedReportRow>
  >;
  fetchLandingEndorsementIssuedReport: () => Promise<ApiResponse<LandingEndorsementReportRow>>;
  fetchDivisionLandingEndorsementIssuedReport: () => Promise<ApiResponse<LandingEndorsementReportRow>>;
  fetchApprovedEmployeesReport: () => Promise<ApiResponse<ApprovedEmployeeReportRow>>;
  fetchDivisionApprovedEmployeesReport: () => Promise<ApiResponse<GenericReportRow>>;
  fetchMonthWiseVisaStampedReport: (month: string) => Promise<ApiResponse<GenericReportRow>>;
  fetchLandingEndorsementExpiredReport: (range: { from: string; to: string }) => Promise<ApiResponse<GenericReportRow>>;
  fetchMonthWiseLandingEndorsementExpiredReport: (month: string) => Promise<ApiResponse<GenericReportRow>>;
  fetchLandingEndorsementReissuedReport: (range: { from: string; to: string }) => Promise<ApiResponse<GenericReportRow>>;
  fetchDivisionLandingEndorsementReissuedReport: (range: { from: string; to: string }) => Promise<ApiResponse<GenericReportRow>>;
  fetchAuditTurnaroundReport: () => Promise<ApiResponse<GenericReportRow>>;
};

function formatCellDate(value: string | null) {
  if (!value) return "-";
  try {
    return format(new Date(value), "dd MMM yyyy");
  } catch {
    return "-";
  }
}

export default function HrbpReportsCards({
  fetchTotalEmployeesReport,
  fetchDivisionEmployeesReport,
  fetchVisaStampedReport,
  fetchDivisionVisaStampedReport,
  fetchLandingEndorsementIssuedReport,
  fetchDivisionLandingEndorsementIssuedReport,
  fetchApprovedEmployeesReport,
  fetchDivisionApprovedEmployeesReport,
  fetchMonthWiseVisaStampedReport,
  fetchLandingEndorsementExpiredReport,
  fetchMonthWiseLandingEndorsementExpiredReport,
  fetchLandingEndorsementReissuedReport,
  fetchDivisionLandingEndorsementReissuedReport,
  fetchAuditTurnaroundReport,
}: HrbpReportsCardsProps) {
  const visaRange = useMemo(() => {
    const to = new Date();
    const from = subDays(to, 30);
    return {
      from: format(from, "yyyy-MM-dd"),
      to: format(to, "yyyy-MM-dd"),
      fromLabel: format(from, "dd MMM yyyy"),
      toLabel: format(to, "dd MMM yyyy"),
    };
  }, []);
  const monthToken = format(new Date(), "yyyy-MM");

  const [selectedCard, setSelectedCard] = useState<ReportCardKey | null>(null);

  const [totalRows, setTotalRows] = useState<TotalEmployeeReportRow[] | null>(null);
  const [divisionRows, setDivisionRows] = useState<DivisionEmployeeReportRow[] | null>(null);
  const [visaRows, setVisaRows] = useState<VisaStampedReportRow[] | null>(null);
  const [divisionVisaRows, setDivisionVisaRows] = useState<VisaStampedReportRow[] | null>(null);
  const [landingRows, setLandingRows] = useState<LandingEndorsementReportRow[] | null>(null);
  const [divisionLandingRows, setDivisionLandingRows] = useState<LandingEndorsementReportRow[] | null>(null);
  const [approvedRows, setApprovedRows] = useState<ApprovedEmployeeReportRow[] | null>(null);
  const [divisionApprovedRows, setDivisionApprovedRows] = useState<GenericReportRow[] | null>(null);
  const [monthVisaRows, setMonthVisaRows] = useState<GenericReportRow[] | null>(null);
  const [landingExpiredRows, setLandingExpiredRows] = useState<GenericReportRow[] | null>(null);
  const [monthLandingExpiredRows, setMonthLandingExpiredRows] = useState<GenericReportRow[] | null>(null);
  const [landingReissuedRows, setLandingReissuedRows] = useState<GenericReportRow[] | null>(null);
  const [divisionLandingReissuedRows, setDivisionLandingReissuedRows] = useState<GenericReportRow[] | null>(null);
  const [auditRows, setAuditRows] = useState<GenericReportRow[] | null>(null);

  const [loadingCard, setLoadingCard] = useState<ReportCardKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  const displayedRows = useMemo(() => {
    if (!selectedCard) return null;
    if (selectedCard === "total") return totalRows ?? [];
    if (selectedCard === "division") return divisionRows ?? [];
    if (selectedCard === "visa") return visaRows ?? [];
    if (selectedCard === "divisionVisa") return divisionVisaRows ?? [];
    if (selectedCard === "landing") return landingRows ?? [];
    if (selectedCard === "divisionLanding") return divisionLandingRows ?? [];
    if (selectedCard === "approved") return approvedRows ?? [];
    if (selectedCard === "divisionApproved") return divisionApprovedRows ?? [];
    if (selectedCard === "monthVisa") return monthVisaRows ?? [];
    if (selectedCard === "landingExpired") return landingExpiredRows ?? [];
    if (selectedCard === "monthLandingExpired") return monthLandingExpiredRows ?? [];
    if (selectedCard === "landingReissued") return landingReissuedRows ?? [];
    if (selectedCard === "divisionLandingReissued") return divisionLandingReissuedRows ?? [];
    return auditRows ?? [];
  }, [selectedCard, totalRows, divisionRows, visaRows, divisionVisaRows, landingRows, divisionLandingRows, approvedRows, divisionApprovedRows, monthVisaRows, landingExpiredRows, monthLandingExpiredRows, landingReissuedRows, divisionLandingReissuedRows, auditRows]);

  const handleCardClick = async (key: ReportCardKey) => {
    setError(null);
    setSelectedCard(key);

    try {
      if (key === "total") {
        if (totalRows) return;
        setLoadingCard(key);
        const res = await fetchTotalEmployeesReport();
        setTotalRows(res.data ?? []);
      } else if (key === "division") {
        if (divisionRows) return;
        setLoadingCard(key);
        const res = await fetchDivisionEmployeesReport();
        setDivisionRows(res.data ?? []);
      } else if (key === "visa") {
        if (visaRows) return;
        setLoadingCard(key);
        const res = await fetchVisaStampedReport({ from: visaRange.from, to: visaRange.to });
        setVisaRows(res.data ?? []);
      } else if (key === "divisionVisa") {
        if (divisionVisaRows) return;
        setLoadingCard(key);
        const res = await fetchDivisionVisaStampedReport({
          from: visaRange.from,
          to: visaRange.to,
        });
        setDivisionVisaRows(res.data ?? []);
      } else if (key === "landing") {
        if (landingRows) return;
        setLoadingCard(key);
        const res = await fetchLandingEndorsementIssuedReport();
        setLandingRows(res.data ?? []);
      } else if (key === "divisionLanding") {
        if (divisionLandingRows) return;
        setLoadingCard(key);
        const res = await fetchDivisionLandingEndorsementIssuedReport();
        setDivisionLandingRows(res.data ?? []);
      } else if (key === "approved") {
        if (approvedRows) return;
        setLoadingCard(key);
        const res = await fetchApprovedEmployeesReport();
        setApprovedRows(res.data ?? []);
      } else if (key === "divisionApproved") {
        if (divisionApprovedRows) return;
        setLoadingCard(key);
        const res = await fetchDivisionApprovedEmployeesReport();
        setDivisionApprovedRows(res.data ?? []);
      } else if (key === "monthVisa") {
        if (monthVisaRows) return;
        setLoadingCard(key);
        const res = await fetchMonthWiseVisaStampedReport(monthToken);
        setMonthVisaRows(res.data ?? []);
      } else if (key === "landingExpired") {
        if (landingExpiredRows) return;
        setLoadingCard(key);
        const res = await fetchLandingEndorsementExpiredReport({ from: visaRange.from, to: visaRange.to });
        setLandingExpiredRows(res.data ?? []);
      } else if (key === "monthLandingExpired") {
        if (monthLandingExpiredRows) return;
        setLoadingCard(key);
        const res = await fetchMonthWiseLandingEndorsementExpiredReport(monthToken);
        setMonthLandingExpiredRows(res.data ?? []);
      } else if (key === "landingReissued") {
        if (landingReissuedRows) return;
        setLoadingCard(key);
        const res = await fetchLandingEndorsementReissuedReport({ from: visaRange.from, to: visaRange.to });
        setLandingReissuedRows(res.data ?? []);
      } else if (key === "divisionLandingReissued") {
        if (divisionLandingReissuedRows) return;
        setLoadingCard(key);
        const res = await fetchDivisionLandingEndorsementReissuedReport({ from: visaRange.from, to: visaRange.to });
        setDivisionLandingReissuedRows(res.data ?? []);
      } else if (key === "auditTurnaround") {
        if (auditRows) return;
        setLoadingCard(key);
        const res = await fetchAuditTurnaroundReport();
        setAuditRows(res.data ?? []);
      }
    } catch (e: any) {
      setError(e?.message ?? "Failed to load report data");
    } finally {
      setLoadingCard((prev) => (prev === key ? null : prev));
    }
  };

  const canExport = Boolean(selectedCard) && Boolean(displayedRows && displayedRows.length);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900">Reports</h1>
        <div className="text-sm text-gray-600">
          Visa default range: <span className="font-medium">{visaRange.fromLabel}</span> -{" "}
          <span className="font-medium">{visaRange.toLabel}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <HrStatCard
          title="Total Employee Report"
          description="All employees in your scope"
          value={totalRows ? String(totalRows.length) : "—"}
          icon={FileText}
          clickable
          highlight={selectedCard === "total"}
          onClick={() => handleCardClick("total")}
        />

        <HrStatCard
          title="Division-wise Employee Report"
          description="All employees grouped by division"
          value={divisionRows ? String(divisionRows.length) : "—"}
          icon={LayoutGrid}
          clickable
          highlight={selectedCard === "division"}
          onClick={() => handleCardClick("division")}
        />

        <HrStatCard
          title="Total Visa Stamped Report"
          description="Visa stamped in last 30 days"
          value={visaRows ? String(visaRows.length) : "—"}
          icon={FileSpreadsheet}
          clickable
          highlight={selectedCard === "visa"}
          onClick={() => handleCardClick("visa")}
        />
        <HrStatCard
          title="Division Wise Visa Stamped Report"
          description="Visa stamped by division"
          value={divisionVisaRows ? String(divisionVisaRows.length) : "—"}
          icon={LayoutGrid}
          clickable
          highlight={selectedCard === "divisionVisa"}
          onClick={() => handleCardClick("divisionVisa")}
        />
        <HrStatCard
          title="Total Landing Endorsement Issued Report"
          description="Employees with issued landing endorsement"
          value={landingRows ? String(landingRows.length) : "—"}
          icon={PlaneTakeoff}
          clickable
          highlight={selectedCard === "landing"}
          onClick={() => handleCardClick("landing")}
        />
        <HrStatCard
          title="Division Wise Landing Endorsement Issued Report"
          description="Landing endorsement issued by division"
          value={divisionLandingRows ? String(divisionLandingRows.length) : "—"}
          icon={LayoutGrid}
          clickable
          highlight={selectedCard === "divisionLanding"}
          onClick={() => handleCardClick("divisionLanding")}
        />
        <HrStatCard
          title="Total Approved Employee List"
          description="Approved by visa approver"
          value={approvedRows ? String(approvedRows.length) : "—"}
          icon={CheckCircle2}
          clickable
          highlight={selectedCard === "approved"}
          onClick={() => handleCardClick("approved")}
        />
        <HrStatCard
          title="Division Wise Approved Employee List"
          description="Approved list by division"
          value={divisionApprovedRows ? String(divisionApprovedRows.length) : "—"}
          icon={LayoutGrid}
          clickable
          highlight={selectedCard === "divisionApproved"}
          onClick={() => handleCardClick("divisionApproved")}
        />
        <HrStatCard
          title="Month Wise Visa Stamped Report"
          description={`Visa stamped in ${monthToken}`}
          value={monthVisaRows ? String(monthVisaRows.length) : "—"}
          icon={CalendarRange}
          clickable
          highlight={selectedCard === "monthVisa"}
          onClick={() => handleCardClick("monthVisa")}
        />
        <HrStatCard
          title="Total Landing Endorsement Expired Report"
          description="Expiry = issued date + 30 days"
          value={landingExpiredRows ? String(landingExpiredRows.length) : "—"}
          icon={Hourglass}
          clickable
          highlight={selectedCard === "landingExpired"}
          onClick={() => handleCardClick("landingExpired")}
        />
        <HrStatCard
          title="Month Wise Landing Endorsement Expired Report"
          description={`Expired in ${monthToken}`}
          value={monthLandingExpiredRows ? String(monthLandingExpiredRows.length) : "—"}
          icon={CalendarRange}
          clickable
          highlight={selectedCard === "monthLandingExpired"}
          onClick={() => handleCardClick("monthLandingExpired")}
        />
        <HrStatCard
          title="Landing Endorsement Re-issued Report"
          description="Re-issued endorsement list"
          value={landingReissuedRows ? String(landingReissuedRows.length) : "—"}
          icon={RefreshCcw}
          clickable
          highlight={selectedCard === "landingReissued"}
          onClick={() => handleCardClick("landingReissued")}
        />
        <HrStatCard
          title="Division Wise Landing Endorsement Re-issued"
          description="Re-issued list by division"
          value={divisionLandingReissuedRows ? String(divisionLandingReissuedRows.length) : "—"}
          icon={LayoutGrid}
          clickable
          highlight={selectedCard === "divisionLandingReissued"}
          onClick={() => handleCardClick("divisionLandingReissued")}
        />
        <HrStatCard
          title="Audit Log Turnaround Time Report"
          description="Submission to completion turnaround"
          value={auditRows ? String(auditRows.length) : "—"}
          icon={ClipboardList}
          clickable
          highlight={selectedCard === "auditTurnaround"}
          onClick={() => handleCardClick("auditTurnaround")}
        />
      </div>

      {error && (
        <Card>
          <CardContent className="p-4 text-red-600 text-sm">{error}</CardContent>
        </Card>
      )}

      {selectedCard && (
        <Card>
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="text-sm text-gray-600">
                Showing:{" "}
                <span className="font-medium">
                  {selectedCard === "total"
                    ? "Total Employee Report"
                    : selectedCard === "division"
                      ? "Division-wise Employee Report"
                      : selectedCard === "visa"
                        ? "Total Visa Stamped Report"
                        : selectedCard === "divisionVisa"
                          ? "Division Wise Visa Stamped Report"
                          : selectedCard === "landing"
                            ? "Total Landing Endorsement Issued Report"
                            : selectedCard === "divisionLanding"
                              ? "Division Wise Landing Endorsement Issued Report"
                              : selectedCard === "approved"
                                ? "Total Approved Employee List"
                                : selectedCard === "divisionApproved"
                                  ? "Division Wise Approved Employee List"
                                  : selectedCard === "monthVisa"
                                    ? "Month Wise Visa Stamped Report"
                                    : selectedCard === "landingExpired"
                                      ? "Total Landing Endorsement Expired Report"
                                      : selectedCard === "monthLandingExpired"
                                        ? "Month Wise Landing Endorsement Expired Report"
                                        : selectedCard === "landingReissued"
                                          ? "Landing Endorsement Re-issued Report"
                                          : selectedCard === "divisionLandingReissued"
                                            ? "Division Wise Landing Endorsement Re-issued Report"
                                            : "Audit Log Turnaround Time Report"}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!canExport || loadingCard === selectedCard}
                  onClick={() => {
                    if (!displayedRows) return;
                    exportGenericExcel(displayedRows as GenericReportRow[], `${selectedCard}_report.xlsx`);
                  }}
                >
                  <Download className="h-4 w-4 mr-2" />
                  Download Excel
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={!canExport || loadingCard === selectedCard}
                  onClick={() => {
                    if (!displayedRows) return;
                    exportGenericPdf(
                      displayedRows as GenericReportRow[],
                      selectedCard,
                      `${selectedCard}_report.pdf`,
                    );
                  }}
                >
                  <Download className="h-4 w-4 mr-2" />
                  Download PDF
                </Button>
              </div>
            </div>

            <ReusableTable
              loading={loadingCard === selectedCard}
              data={displayedRows ?? []}
              keyExtractor={(item: any) => `${item.itemNo}-${item.employeeNo ?? ""}-${item.division ?? ""}`}
              striped
              columns={
                selectedCard === "total"
                  ? ([
                      {
                        key: "itemNo",
                        header: "Item No",
                        render: (row: TotalEmployeeReportRow) => row.itemNo,
                      },
                      {
                        key: "employeeNo",
                        header: "EMP No",
                        render: (row: TotalEmployeeReportRow) => row.employeeNo ?? "-",
                      },
                      {
                        key: "fullName",
                        header: "Full Name of Employee",
                        render: (row: TotalEmployeeReportRow) => row.fullName,
                      },
                      {
                        key: "employmentStatus",
                        header: "Status of Employee",
                        render: (row: TotalEmployeeReportRow) => row.employmentStatus,
                      },
                      {
                        key: "groupDateOfJoin",
                        header: "Date of Join (Group)",
                        render: (row: TotalEmployeeReportRow) =>
                          formatCellDate(row.groupDateOfJoin),
                      },
                      {
                        key: "designation",
                        header: "Designation",
                        render: (row: TotalEmployeeReportRow) => row.designation ?? "-",
                      },
                      {
                        key: "employmentLevel",
                        header: "Employment Level",
                        render: (row: TotalEmployeeReportRow) =>
                          row.employmentLevel ?? "-",
                      },
                    ] as any)
                  : selectedCard === "division"
                    ? ([
                        {
                          key: "division",
                          header: "Division",
                          render: (row: DivisionEmployeeReportRow) => row.division,
                        },
                        {
                          key: "itemNo",
                          header: "Item No",
                          render: (row: DivisionEmployeeReportRow) => row.itemNo,
                        },
                        {
                          key: "employeeNo",
                          header: "EMP No",
                          render: (row: DivisionEmployeeReportRow) => row.employeeNo ?? "-",
                        },
                        {
                          key: "fullName",
                          header: "Full Name of Employee",
                          render: (row: DivisionEmployeeReportRow) => row.fullName,
                        },
                        {
                          key: "employmentStatus",
                          header: "Status of Employee",
                          render: (row: DivisionEmployeeReportRow) => row.employmentStatus,
                        },
                        {
                          key: "groupDateOfJoin",
                          header: "Date of Join (Group)",
                          render: (row: DivisionEmployeeReportRow) =>
                            formatCellDate(row.groupDateOfJoin),
                        },
                        {
                          key: "designation",
                          header: "Designation",
                          render: (row: DivisionEmployeeReportRow) => row.designation ?? "-",
                        },
                      ] as any)
                    : selectedCard === "visa"
                      ? ([
                        {
                          key: "employeeNo",
                          header: "EMP No",
                          render: (row: VisaStampedReportRow) => row.employeeNo ?? "-",
                        },
                        {
                          key: "fullName",
                          header: "Full Name of Employee",
                          render: (row: VisaStampedReportRow) => row.fullName,
                        },
                        {
                          key: "visaStampedDate",
                          header: "Visa Stamped Date",
                          render: (row: VisaStampedReportRow) =>
                            formatCellDate(row.visaStampedDate),
                        },
                      ] as any)
                      : selectedCard === "divisionVisa"
                        ? ([
                            { key: "division", header: "Division", render: (row: VisaStampedReportRow) => row.division ?? "-" },
                            { key: "employeeNo", header: "EMP No", render: (row: VisaStampedReportRow) => row.employeeNo ?? "-" },
                            { key: "fullName", header: "Full Name of Employee", render: (row: VisaStampedReportRow) => row.fullName },
                            { key: "visaStampedDate", header: "Visa Stamped Date", render: (row: VisaStampedReportRow) => formatCellDate(row.visaStampedDate) },
                            { key: "employeeType", header: "Expatriate/Local", render: (row: VisaStampedReportRow) => row.employeeType ?? "-" },
                          ] as any)
                        : selectedCard === "landing"
                          ? ([
                              { key: "employeeNo", header: "EMP No", render: (row: LandingEndorsementReportRow) => row.employeeNo ?? "-" },
                              { key: "fullName", header: "Full Name of Employee", render: (row: LandingEndorsementReportRow) => row.fullName },
                              { key: "landingDate", header: "Landing Endorsement Issued Date", render: (row: LandingEndorsementReportRow) => formatCellDate(row.landingEndorsementIssuedDate) },
                              { key: "employmentStatus", header: "Status of Employee", render: (row: LandingEndorsementReportRow) => row.employmentStatus ?? "-" },
                            ] as any)
                          : selectedCard === "divisionLanding"
                            ? ([
                                { key: "division", header: "Division", render: (row: LandingEndorsementReportRow) => row.division ?? "-" },
                                { key: "employeeNo", header: "EMP No", render: (row: LandingEndorsementReportRow) => row.employeeNo ?? "-" },
                                { key: "fullName", header: "Full Name of Employee", render: (row: LandingEndorsementReportRow) => row.fullName },
                                { key: "landingDate", header: "Landing Endorsement Issued Date", render: (row: LandingEndorsementReportRow) => formatCellDate(row.landingEndorsementIssuedDate) },
                              ] as any)
                            : selectedCard === "approved"
                              ? ([
                                { key: "employeeNo", header: "EMP No", render: (row: ApprovedEmployeeReportRow) => row.employeeNo ?? "-" },
                                { key: "fullName", header: "Full Name of Employee", render: (row: ApprovedEmployeeReportRow) => row.fullName },
                                { key: "confirmedOrProbation", header: "Confirmed or Probation", render: (row: ApprovedEmployeeReportRow) => row.confirmedOrProbation },
                                { key: "statusOfEmployee", header: "Status of Employee", render: (row: ApprovedEmployeeReportRow) => row.statusOfEmployee },
                                { key: "approvedDate", header: "Approved Date", render: (row: ApprovedEmployeeReportRow) => formatCellDate(row.approvedDate) },
                              ] as any)
                              : Object.keys((displayedRows?.[0] as any) || {}).map((key) => ({
                                  key,
                                  header: key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase()),
                                  render: (row: any) => key.toLowerCase().includes("date")
                                    ? formatCellDate(row[key])
                                    : row[key]?.toString?.() ?? "-",
                                })) as any
              }
              emptyMessage="Click a card to load report data"
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

