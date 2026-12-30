"use client";

import { useEffect, useRef, useState } from "react";
import {
  getApprovalFlow,
  getBillingReportVersion,
  listBillingReports,
  listBillingReportVersions,
  type BillingApprovalFlowType,
  type BillingReport,
  type BillingReportVersionDetail,
  type BillingReportVersionSummary,
} from "@/api/super-admin";
import { getEffectiveApprovalRoles } from "./BillingApprovalSection";

const VERSIONED_CATEGORIES = ["HRM", "ONB", "LEP", "RVP"];

// Loads a report's saved versions and the selected one's rows. `data` stays null for a report
// from before versioning with nothing saved yet — the pages then keep showing live data.
export function useBillingReportVersion(report: BillingReport | null | undefined, userRole?: string) {
  const reportId = report && VERSIONED_CATEGORIES.includes(report.billingCategory) ? report.id : null;
  const currentVersion = report?.currentVersion ?? null;
  const updatedAt = report?.updatedAt;
  const category = report?.billingCategory;

  // Results are kept with the key they were loaded for, so another report's never show.
  const [loadedVersions, setLoadedVersions] = useState<{ reportId: string; versions: BillingReportVersionSummary[] } | null>(null);
  const [picked, setPicked] = useState<{ reportId: string | null; currentVersion: number | null; version: number } | null>(null);
  const [loadedData, setLoadedData] = useState<{ key: string; data: BillingReportVersionDetail | null } | null>(null);
  const [firstStep, setFirstStep] = useState<{ category: string; roles: string[] } | null>(null);

  // A pick lasts until the report's current version changes, which goes back to the current one
  const selectedVersion =
    picked && picked.reportId === reportId && picked.currentVersion === currentVersion ? picked.version : currentVersion;
  const dataKey = `${reportId}:${selectedVersion}`;

  useEffect(() => {
    if (!reportId) return;
    let stale = false;
    listBillingReportVersions(reportId)
      .then((res) => { if (!stale) setLoadedVersions({ reportId, versions: res.versions }); })
      .catch(() => { if (!stale) setLoadedVersions({ reportId, versions: [] }); });
    return () => { stale = true; };
  }, [reportId, currentVersion, updatedAt]);

  useEffect(() => {
    if (!reportId || selectedVersion === null) return;
    let stale = false;
    getBillingReportVersion(reportId, selectedVersion)
      .then((data) => { if (!stale) setLoadedData({ key: dataKey, data }); })
      .catch(() => { if (!stale) setLoadedData({ key: dataKey, data: null }); });
    return () => { stale = true; };
  }, [reportId, selectedVersion, dataKey, updatedAt]);

  useEffect(() => {
    if (!reportId || !category) return;
    let stale = false;
    getApprovalFlow(category as BillingApprovalFlowType)
      .then((steps) => { if (!stale) setFirstStep({ category, roles: steps[0]?.allowedRoles ?? [] }); })
      .catch(() => {});
    return () => { stale = true; };
  }, [reportId, category]);

  const firstStepRoles = firstStep && firstStep.category === category ? firstStep.roles : [];
  const isFirstStepUser =
    userRole === "SUPER_ADMIN" || (!!userRole && !!category && getEffectiveApprovalRoles(userRole, category).some((r) => firstStepRoles.includes(r)));

  return {
    isFirstStepUser,
    versions: loadedVersions && loadedVersions.reportId === reportId ? loadedVersions.versions : [],
    selectedVersion,
    setSelectedVersion: (version: number) => setPicked({ reportId, currentVersion, version }),
    data: loadedData && loadedData.key === dataKey ? loadedData.data : null,
  };
}

export type BillingReportVersionState = ReturnType<typeof useBillingReportVersion>;

// Rows for the Excel/PDF exports, numbered after the Local/Expat filter
export function versionExportRows(data: BillingReportVersionDetail, employeeCategory: "" | "LOCAL" | "EXPAT" = "") {
  const expatOrLocal = employeeCategory === "EXPAT" ? "Expat" : employeeCategory === "LOCAL" ? "Local" : null;
  const rows = data.employeeRows
    .filter((r) => !expatOrLocal || r.expatOrLocal === expatOrLocal)
    .map((r, idx) => ({ ...r, no: idx + 1 }));
  return { rows, dependentRows: data.dependentRows };
}

export function matchesBillingReport(
  report: BillingReport,
  selection: { divisionCode: string; subdivisionCode: string; billingCategory: string },
) {
  return (
    report.divisionCode === selection.divisionCode &&
    (report.subdivisionCode ?? "") === selection.subdivisionCode &&
    report.billingCategory === selection.billingCategory
  );
}

/**
 * Resolves the BillingReport for the active selection from the current page of `reports`,
 * or fetches it on demand when the report is on another page.
 */
export function useMatchedBillingReport(
  periodId: string | undefined,
  reports: BillingReport[],
  selection: { divisionCode: string; subdivisionCode: string; billingCategory: string },
) {
  const [fetchedReport, setFetchedReport] = useState<BillingReport | null>(null);
  const requestSeq = useRef(0);

  const selectedReport =
    reports.find((r) => matchesBillingReport(r, selection)) ??
    (fetchedReport && matchesBillingReport(fetchedReport, selection) ? fetchedReport : undefined);

  const ensureReport = async (override?: Partial<typeof selection>) => {
    const target = {
      divisionCode: override?.divisionCode ?? selection.divisionCode,
      subdivisionCode: override?.subdivisionCode ?? selection.subdivisionCode,
      billingCategory: override?.billingCategory ?? selection.billingCategory,
    };
    if (!periodId || !target.divisionCode || !target.billingCategory) return undefined;

    const existing =
      reports.find((r) => matchesBillingReport(r, target)) ??
      (fetchedReport && matchesBillingReport(fetchedReport, target) ? fetchedReport : undefined);
    if (existing) return existing;

    const seq = ++requestSeq.current;
    try {
      const res = await listBillingReports({
        billingPeriodId: periodId,
        divisionCode: target.divisionCode,
        subdivisionCode: target.subdivisionCode,
        billingCategory: target.billingCategory,
        limit: 1,
        page: 1,
      });
      const match = res.data[0] ?? null;
      if (seq === requestSeq.current) setFetchedReport(match);
      return match ?? undefined;
    } catch {
      return undefined;
    }
  };

  const syncFetchedReport = (updated: BillingReport) => {
    setFetchedReport((prev) => (prev?.id === updated.id ? updated : prev));
  };

  return { selectedReport, ensureReport, syncFetchedReport };
}
