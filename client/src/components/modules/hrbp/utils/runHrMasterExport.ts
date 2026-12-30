import { downloadBlob } from "@/utils/downloadBlob";
import {
  exportHrbpCandidatesMasterExcel,
  exportHrbpEmployeesMasterExcel,
  exportHrbpHeadCandidatesMasterExcel,
  exportHrbpHeadEmployeesMasterExcel,
  exportHrbpJoinedMasterExcel,
  type HrMasterCandidateExportParams,
  type HrMasterEmployeeExportParams,
  type HrMasterJoinedExportParams,
} from "./hrMasterExportApi";

type ExportScope = "hrbp" | "hrbp-head";

export async function runHrMasterEmployeeExport(
  scope: ExportScope,
  params?: HrMasterEmployeeExportParams,
  fallbackFilename?: string,
) {
  const blob =
    scope === "hrbp-head"
      ? await exportHrbpHeadEmployeesMasterExcel(params)
      : await exportHrbpEmployeesMasterExcel(params);
  downloadBlob(
    blob,
    fallbackFilename ??
      `${scope === "hrbp-head" ? "hrbp_head" : "hrbp"}_employees_${new Date().toISOString().slice(0, 10)}.xlsx`,
  );
}

export async function runHrMasterJoinedExport(
  params?: HrMasterJoinedExportParams,
  fallbackFilename?: string,
) {
  const blob = await exportHrbpJoinedMasterExcel(params);
  downloadBlob(
    blob,
    fallbackFilename ??
      `division_marked_joined_${new Date().toISOString().slice(0, 10)}.xlsx`,
  );
}

export async function runHrMasterCandidateExport(
  scope: ExportScope,
  params?: HrMasterCandidateExportParams,
  fallbackFilename?: string,
) {
  const blob =
    scope === "hrbp-head"
      ? await exportHrbpHeadCandidatesMasterExcel(params)
      : await exportHrbpCandidatesMasterExcel(params);
  const prefix = params?.filenamePrefix ?? `${scope}_candidates`;
  downloadBlob(
    blob,
    fallbackFilename ?? `${prefix}_${new Date().toISOString().slice(0, 10)}.xlsx`,
  );
}
