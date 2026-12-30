import type { OnboardingCandidateData } from "@/components/common/onboarding-role/OnboardingCandidateDetailsView";

function toDisplayString(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const key = "title" in value ? "title" : "name" in value ? "name" : null;
    if (
      key &&
      key in value &&
      typeof (value as Record<string, unknown>)[key] === "string"
    ) {
      return (value as Record<string, unknown>)[key] as string;
    }
  }
  return "";
}

/** Map visa team head API response to OnboardingCandidateData for OnboardingCandidateDetailsView */
export function mapVisaToOnboardingData(
  candidate: Record<string, unknown>
): OnboardingCandidateData {
  const str = (v: unknown) =>
    (toDisplayString(v) || (typeof v === "string" ? v : null)) ?? undefined;
  const docs = Array.isArray(candidate.documents) ? candidate.documents : [];
  const timeline = Array.isArray(candidate.timeline) ? candidate.timeline : [];

  return {
    ...candidate,
    id: (candidate.id as string) ?? undefined,
    fullName:
      (candidate.fullName as string) ||
      (candidate.candidateName as string) ||
      undefined,
    nameWithInitials: str(candidate.nameWithInitials) ?? undefined,
    employeeId: (candidate.employeeId as string) ?? undefined,
    email: (candidate.email as string) ?? undefined,
    contactNumber: (candidate.contactNumber as string) ?? undefined,
    positionAppliedFor:
      str(candidate.positionAppliedFor) ||
      str(candidate.designation) ||
      undefined,
    designation:
      str(candidate.designation) ||
      str(candidate.positionAppliedFor) ||
      undefined,
    divisionCode: str(candidate.divisionCode) ?? undefined,
    subdivisionCode: str(candidate.subdivisionCode) ?? undefined,
    employmentType: str(candidate.employmentType) ?? undefined,
    nationality: str(candidate.nationality) ?? undefined,
    commencementDate: (candidate.commencementDate as string) ?? undefined,
    contractEndDate: (candidate.contractEndDate as string) ?? undefined,
    createdAt: (candidate.createdAt as string) ?? undefined,
    updatedAt: (candidate.updatedAt as string) ?? undefined,
    status: (candidate.status as string) ?? undefined,
    documents: docs,
    timeline: timeline,
    entryType: str(candidate.entryType) ?? undefined,
    isExpat: candidate.isExpat as boolean | undefined,
    nicOrPassport:
      str(candidate.nicOrPassport) ||
      (candidate.passportNo as string) ||
      undefined,
    visaType: str(candidate.visaType) ?? undefined,
    passportNo: (candidate.passportNo as string) ?? undefined,
    batchNo: (candidate.batchNo as string) ?? undefined,
    country: str(candidate.country) ?? undefined,
    visaApprovalDate: (candidate.visaApprovalDate as string) ?? undefined,
    visaExpiryDate: (candidate.visaExpiryDate as string) ?? undefined,
    gender: str(candidate.gender) ?? undefined,
    dateOfBirth: (candidate.dateOfBirth as string) ?? undefined,
    placeOfBirth: str(candidate.placeOfBirth) ?? undefined,
    maritalStatus: str(candidate.maritalStatus) ?? undefined,
    religion: str(candidate.religion) ?? undefined,
    tinNumber: str(candidate.tinNumber) ?? undefined,
    grade: str(candidate.grade) ?? undefined,
    workLocation: str(candidate.workLocation) ?? undefined,
    permanentAddress: str(candidate.permanentAddress) ?? undefined,
    residentialAddress: str(candidate.residentialAddress) ?? undefined,
    countryOfResidence: str(candidate.countryOfResidence) ?? undefined,
    province: str(candidate.province) ?? undefined,
    calledName: str(candidate.calledName) ?? undefined,
    probationPeriod: str(candidate.probationPeriod) ?? undefined,
    shiftTime: str(candidate.shiftTime) ?? undefined,
    bankName: (candidate.bankName as string) ?? undefined,
    bankAccountNumber: (candidate.bankAccountNumber as string) ?? undefined,
    accountHolderName: (candidate.accountHolderName as string) ?? undefined,
    bankBranch: (candidate.bankBranch as string) ?? undefined,
    branchCode: (candidate.branchCode as string) ?? undefined,
    swiftCode: (candidate.swiftCode as string) ?? undefined,
    basicSalary: (candidate.basicSalary as string) ?? undefined,
    allowance: (candidate.allowance as string) ?? undefined,
  };
}

/** Raw shape for ActionButtons */
export function toActionData(candidate: Record<string, unknown>) {
  return {
    id: (candidate.id as string) ?? "",
    fullName:
      (candidate.fullName as string) ||
      (candidate.candidateName as string) ||
      "N/A",
    name:
      (candidate.fullName as string) ||
      (candidate.candidateName as string) ||
      "N/A",
    designation:
      toDisplayString(candidate.designation) ||
      toDisplayString(candidate.positionAppliedFor) ||
      "N/A",
    nationality: toDisplayString(candidate.nationality) || "N/A",
    email: (candidate.email as string) || "N/A",
    contactNumber: (candidate.contactNumber as string) || "N/A",
    employeeId: (candidate.employeeId as string) || "N/A",
    employmentType: toDisplayString(candidate.employmentType) || "N/A",
    divisionCode: toDisplayString(candidate.divisionCode) || "N/A",
    subdivisionCode: toDisplayString(candidate.subdivisionCode) || "N/A",
    status: (candidate.status as string) || "PENDING",
    entryType: toDisplayString(candidate.entryType) || "N/A",
    commencementDate: (candidate.commencementDate as string) ?? null,
    createdAt: (candidate.createdAt as string) ?? null,
    updatedAt: (candidate.updatedAt as string) ?? null,
    isExpat: (candidate.isExpat as boolean) ?? false,
    visaType: toDisplayString(candidate.visaType) || "Visa",
    activeCarder: (candidate.activeCarder as boolean) ?? false,
    currentStep: (candidate.currentStep as any) ?? null,
  };
}

export function isActionableStatus(status: string | undefined): boolean {
  const s = (status ?? "").toUpperCase();
  return ["PENDING", "RETURNED", "UNDER_REVIEW", "IN_PROGRESS"].includes(s);
}
