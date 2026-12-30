import { CreateEmployeeSchema } from "./employeeMasterData.dto";
import { z } from "zod";
import { Prisma } from "../../../../prisma/generated/prisma/client";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

type CreateEmployeeRawInput = z.input<typeof CreateEmployeeSchema>;

/** Converts a Date to "YYYY-MM-DD" string for Zod DateSchema validation */
const toDateStr = (d: Date): string => d.toISOString().split("T")[0];
const toDateStrOpt = (d: Date | null | undefined): string | undefined =>
  d ? toDateStr(d) : undefined;

/**
 * Maps a candidate (with included relations) to CreateEmployeeRawInput.
 * Expects the candidate to be fetched with all relations via candidateRepo.findById().
 */
export function mapCandidateToEmployeeInput(candidate: {
  id: string;
  employeeId: string | null;
  employeeNo: string | null;
  hrNo: string | null;
  positionAppliedFor: string;
  howDidYouHear: string | null;
  fullName: string;
  nameWithInitials: string;
  calledName: string;
  dateOfBirth: Date;
  placeOfBirth: string;
  gender: string;
  maritalStatus: string;
  religion: string | null;
  nationality: string;
  nicOrPassport: string;
  isPassport: boolean;
  tinNumber: string | null;
  contactNumber: string;
  email: string;
  permanentAddress: string;
  residentialAddress: string;
  countryOfResidence: string;
  province: string | null;
  isExpat: boolean;
  entryType: string | null;
  divisionCode: string;
  subdivisionCode: string | null;
  departmentId: string;
  designationId: string;
  grade: string;
  employmentType: string;
  commencementDate: Date;
  joiningDate: Date | null;
  contractEndDate: Date;
  probationPeriod: string;
  shiftTime: string;
  workLocation: string;
  workEmail: string | null;
  basicSalary: string;
  epfEtfDeduction: string | null;
  otherAllowance: string | null;
  currencyType: string;
  bankName: string | null;
  bankAccountNumber: string | null;
  accountHolderName: string | null;
  bankBranch: string | null;
  bankCode: string | null;
  branchCode: string | null;
  swiftCode: string | null;
  currentCompanyName: string | null;
  currentHeadOrSupervisor: string | null;
  currentEmploymentPeriod: string | null;
  currentTelephoneNumber: string | null;
  currentPositionHeld: string | null;
  currentSalaryDrawn: string | null;
  currentReasonOfLeaving: string | null;
  physicalDisability: string;
  majorIllnesses: string;
  onBoardingReviewerConfirmed: boolean;
  inductionCompleted: boolean;
  inductionDate: Date | null;
  inductionBooked: boolean;
  inductionBookedDate: Date | null;
  inductionBookingNotes: string | null;
  requestNumber: string | null;
  isLeVisaIssued: boolean | null;
  isEntryVisaIssued: boolean | null;
  isRvIssued: boolean | null;
  hasPoeaApproval: boolean | null;
  pcecReferenceNumber: string | null;
  isPcecCleared: boolean | null;
  isPassportHandOvered: boolean | null;
  isPassportCollected: boolean | null;
  isHcuCleared: boolean | null;
  hcuAppointmentConfirm: boolean | null;
  hcuSlotNotAvailable: boolean | null;
  flightNumber: string | null;
  departureDateTime: Date | null;
  arrivalDateTime: Date | null;
  departureLocation: string | null;
  arrivalLocation: string | null;
  pcbDateOfAppointment: Date | null;
  pcbPosition: string | null;
  pcbDivision: string | null;
  policeClearanceCertificate: boolean | null;
  nicOrPassportDoc: boolean | null;
  airMailNumber: string | null;
  visaImmigration: {
    id: string;
    relationWithCandidate: string | null;
    departureCountry: string | null;
    embassyId?: string | null;
    employmentVisaReferences?: Prisma.JsonValue;
    gender: string | null;
    dateOfBirth: Date | null;
    passportNumber: string;
    passportPlaceIssued: string;
    passportDateIssued: Date;
    passportDateExpiry: Date;
    passportNationality: string;
    passportFullName: string;
    passportComments: string | null;
    naturalizationDate: Date | null;
    naturalizationPlace: string | null;
    formerNationality: string | null;
    applicantHeight: number | null;
    identificationMarks: string | null;
    landingEndorsementType: string | null;
    landingEndorsementIssuedDate: Date | null;
    landingEndorsementReissuedDate: Date | null;
    entryVisaIssuedDate: Date | null;
    entryVisaReissuedDate: Date | null;
    poeaClearanceDate: Date | null;
    arrivalDateToSriLanka: Date | null;
    healthCheckAppointment: Date | null;
    healthCheckResultStatus: string | null;
    healthCheckPassedDate: Date | null;
    hcuSlotNotAvailable: boolean | null;
    flightNumber: string | null;
    departureDateTime: Date | null;
    arrivalDateTime: Date | null;
    departureLocation: string | null;
    arrivalLocation: string | null;
    airMailNumber: string | null;
    residenceVisaApplicationType: string | null;
    residenceVisaIssuedDate: Date | null;
    residenceVisaValidityPeriod: string | null;
    residenceVisaExpiryDate: Date | null;
    residenceVisaNumber: string | null;
    previousPassports: {
      passportNumber: string;
      dateIssued: Date;
      dateExpiry: Date;
      placeIssued: string;
    }[];
    previousResidenceVisas: {
      visaNumber: string;
      issuedDate: Date;
      expiryDate: Date;
      residenceVisaApplicationType?: string | null;
      residenceVisaValidityPeriod?: string | null;
    }[];
    requestNumber: string | null;
    isLeVisaIssued: boolean | null;
    isEntryVisaIssued: boolean | null;
    isRvIssued: boolean | null;
    hasPoeaApproval: boolean | null;
    pcecReferenceNumber: string | null;
    isPcecCleared: boolean | null;
    isPassportHandOvered: boolean | null;
    isPassportCollected: boolean | null;
    isHcuCleared: boolean | null;
    hcuAppointmentConfirm: boolean | null;
  }[];
  emergencyContacts: {
    emergencyContactName: string | null;
    emergencyRelationship: string | null;
    emergencyAddress: string | null;
    emergencyEmail: string | null;
    emergencyOfficeNo: string | null;
    emergencyMobileNo: string | null;
  }[];
  languageSkills: {
    language: string;
    speak: string | null;
    speakLevel: string | null;
    read: string | null;
    readLevel: string | null;
    write: string | null;
    writeLevel: string | null;
  }[];
  computerSkills: {
    skillName: string;
    proficiency: string;
  }[];
  previousEmployments: {
    companyName: string;
    employmentPeriod: string;
    reasonOfLeaving: string | null;
  }[];
  educations: {
    educationType: string;
    institution: string;
    yearFrom: Date;
    yearTo: Date | null;
  }[];
  personalReferences: {
    name: string;
    designation: string;
    contactNo: string;
    emailAddress: string | null;
    isFormerEmployer: boolean;
  }[];
  allowances: {
    allowanceType: string;
    amount: string;
    currencyType: string;
  }[];
  variablePays: {
    variableType: string;
    amount: string;
    currencyType: string;
  }[];
  documents: {
    documentType: string;
    fileName: string;
    fileKey: string;
    fileSize: number | null;
    mimeType: string | null;
    notes: string | null;
  }[];
}): CreateEmployeeRawInput {
  return {
    candidateId: candidate.id,

    // Employee/HR Identifiers
    employeeId: candidate.employeeId ?? undefined,
    employeeNo: candidate.employeeNo ?? undefined,
    hrNo: candidate.hrNo ?? undefined,

    // Position & Application Info
    positionAppliedFor: candidate.positionAppliedFor,
    howDidYouHear: candidate.howDidYouHear ?? undefined,
    employmentStatus: "PROBATION",

    // Personal Information
    fullName: candidate.fullName,
    nameWithInitials: candidate.nameWithInitials,
    calledName: candidate.calledName,
    dateOfBirth: toDateStr(candidate.dateOfBirth),
    placeOfBirth: candidate.placeOfBirth,
    gender: candidate.gender as CreateEmployeeRawInput["gender"],
    maritalStatus:
      candidate.maritalStatus as CreateEmployeeRawInput["maritalStatus"],
    religion:
      (candidate.religion as CreateEmployeeRawInput["religion"]) ?? undefined,
    nationality: candidate.nationality,

    // Identification
    nicOrPassport: candidate.nicOrPassport,
    isPassport: candidate.isPassport,
    tinNumber: candidate.tinNumber,

    // Contact Information
    contactNumber: candidate.contactNumber,
    email: candidate.email,
    permanentAddress: candidate.permanentAddress,
    residentialAddress: candidate.residentialAddress,
    countryOfResidence: candidate.countryOfResidence,
    province: candidate.province ?? undefined,

    // Residency
    isExpat: candidate.isExpat,
    entryType:
      (candidate.entryType as CreateEmployeeRawInput["entryType"]) ?? undefined,
    activeCarder: true,

    // Employment Details
    divisionCode: candidate.divisionCode,
    subdivisionCode: candidate.subdivisionCode ?? undefined,
    departmentId: candidate.departmentId,
    designationId: candidate.designationId,
    grade: candidate.grade,
    employmentType:
      candidate.employmentType as CreateEmployeeRawInput["employmentType"],
    commencementDate: toDateStr(candidate.commencementDate),
    joiningDate: toDateStrOpt(candidate.joiningDate),
    contractEndDate: toDateStr(candidate.contractEndDate),
    probationPeriod: candidate.probationPeriod,
    shiftTime: candidate.shiftTime,
    workLocation: candidate.workLocation,
    workEmail: candidate.workEmail ?? undefined,

    // Compensation & Payroll
    basicSalary: candidate.basicSalary,
    epfEtfDeduction: candidate.epfEtfDeduction ?? undefined,
    otherAllowance: candidate.otherAllowance ?? undefined,
    currencyType: candidate.currencyType,

    // Bank Details
    bankName: candidate.bankName ?? undefined,
    bankAccountNumber: candidate.bankAccountNumber ?? undefined,
    accountHolderName: candidate.accountHolderName ?? undefined,
    bankBranch: candidate.bankBranch ?? undefined,
    bankCode: candidate.bankCode ?? undefined,
    branchCode: candidate.branchCode ?? undefined,
    swiftCode: candidate.swiftCode ?? undefined,

    // Current Employment
    currentCompanyName: candidate.currentCompanyName ?? undefined,
    currentHeadOrSupervisor: candidate.currentHeadOrSupervisor ?? undefined,
    currentEmploymentPeriod: candidate.currentEmploymentPeriod ?? undefined,
    currentTelephoneNumber: candidate.currentTelephoneNumber ?? undefined,
    currentPositionHeld: candidate.currentPositionHeld ?? undefined,
    currentSalaryDrawn: candidate.currentSalaryDrawn ?? undefined,
    currentReasonOfLeaving: candidate.currentReasonOfLeaving ?? undefined,

    // Health Information
    physicalDisability: candidate.physicalDisability,
    majorIllnesses: candidate.majorIllnesses,

    onBoardingReviewerConfirmed: candidate.onBoardingReviewerConfirmed ?? false,
    inductionCompleted: candidate.inductionCompleted ?? false,
    inductionDate: candidate.inductionDate ? toDateStrOpt(candidate.inductionDate) : undefined,
    inductionBooked: candidate.inductionBooked ?? false,
    inductionBookedDate: candidate.inductionBookedDate ? toDateStrOpt(candidate.inductionBookedDate) : undefined,
    inductionBookingNotes: candidate.inductionBookingNotes ?? undefined,

    // Visa Status Flags
    requestNumber: candidate.requestNumber ?? undefined,
    isLeVisaIssued: candidate.isLeVisaIssued ?? false,
    isEntryVisaIssued: candidate.isEntryVisaIssued ?? false,
    isRvIssued: candidate.isRvIssued ?? false,
    hasPoeaApproval: candidate.hasPoeaApproval ?? false,
    pcecReferenceNumber: candidate.pcecReferenceNumber ?? undefined,
    isPcecCleared: candidate.isPcecCleared ?? false,
    isPassportHandOvered: candidate.isPassportHandOvered ?? false,
    isPassportCollected: candidate.isPassportCollected ?? false,
    isHcuCleared: candidate.isHcuCleared ?? false,
    hcuAppointmentConfirm: candidate.hcuAppointmentConfirm ?? false,
    hcuSlotNotAvailable: candidate.hcuSlotNotAvailable ?? false,

    // Flight Details
    flightNumber: candidate.flightNumber ?? undefined,
    departureDateTime: candidate.departureDateTime
      ? toDateStr(candidate.departureDateTime)
      : undefined,
    arrivalDateTime: candidate.arrivalDateTime
      ? toDateStr(candidate.arrivalDateTime)
      : undefined,
    departureLocation: candidate.departureLocation ?? undefined,
    arrivalLocation: candidate.arrivalLocation ?? undefined,

    // Previous PCB Employment
    pcbDateOfAppointment: toDateStrOpt(candidate.pcbDateOfAppointment),
    pcbPosition: candidate.pcbPosition ?? undefined,
    pcbDivision: candidate.pcbDivision ?? undefined,

    // Document Flags
    policeClearanceCertificate:
      candidate.policeClearanceCertificate ?? undefined,
    nicOrPassportDoc: candidate.nicOrPassportDoc ?? undefined,

    airMailNumber: candidate.airMailNumber ?? undefined,

    // Relations
    visaImmigration:
      candidate.visaImmigration.length > 0
        ? candidate.visaImmigration.map((v) => {
            const missing = (
              [
                !v.relationWithCandidate && "relationWithCandidate",
                !v.departureCountry && "departureCountry",
                !v.gender && "gender",
                !v.dateOfBirth && "dateOfBirth",
              ] as (string | false)[]
            ).filter(Boolean);
            if (missing.length > 0) {
              throw new ErrorHandler(
                `Visa immigration record (passport: ${v.passportNumber}) is missing required fields: ${missing.join(", ")}`,
               400);
            }
            return {
              id: v.id,
              relationWithCandidate: v.relationWithCandidate as
                | "SELF"
                | "SPOUSE"
                | "CHILDREN"
                | "DEPENDENT",
              departureCountry: v.departureCountry as string,
              embassyId: v.embassyId ?? undefined,
              employmentVisaReferences:
                (v.employmentVisaReferences as unknown as {
                  countryOfEmployment: string;
                  visaReferenceNumber: string;
                }[]) ?? undefined,
              gender: v.gender as "MALE" | "FEMALE" | "OTHER",
              dateOfBirth: toDateStr(v.dateOfBirth as Date),
              passportNumber: v.passportNumber,
              passportPlaceIssued: v.passportPlaceIssued,
              passportDateIssued: toDateStr(v.passportDateIssued),
              passportDateExpiry: toDateStr(v.passportDateExpiry),
              passportNationality: v.passportNationality,
              passportFullName: v.passportFullName,
              passportComments: v.passportComments || undefined,
              naturalizationDate: toDateStrOpt(v.naturalizationDate),
              naturalizationPlace: v.naturalizationPlace ?? undefined,
              formerNationality: v.formerNationality ?? undefined,
              applicantHeight: v.applicantHeight ?? undefined,
              identificationMarks: v.identificationMarks ?? undefined,
              landingEndorsementType:
                (v.landingEndorsementType as "FIRST_ISSUANCE" | "REAPPLY") ??
                undefined,
              landingEndorsementIssuedDate: toDateStrOpt(
                v.landingEndorsementIssuedDate,
              ),
              landingEndorsementReissuedDate: toDateStrOpt(
                v.landingEndorsementReissuedDate,
              ),
              entryVisaIssuedDate: toDateStrOpt(v.entryVisaIssuedDate),
              entryVisaReissuedDate: toDateStrOpt(v.entryVisaReissuedDate),
              poeaClearanceDate: toDateStrOpt(v.poeaClearanceDate),
              arrivalDateToSriLanka: toDateStrOpt(v.arrivalDateToSriLanka),
              healthCheckAppointment: toDateStrOpt(v.healthCheckAppointment),
              healthCheckResultStatus:
                (v.healthCheckResultStatus as
                  | "PENDING"
                  | "COMPLETED"
                  | "APPROVED"
                  | "REJECTED") ?? undefined,
              healthCheckPassedDate: toDateStrOpt(v.healthCheckPassedDate),
              hcuSlotNotAvailable: v.hcuSlotNotAvailable ?? undefined,
              flightNumber: v.flightNumber ?? undefined,
              departureDateTime: toDateStrOpt(v.departureDateTime),
              arrivalDateTime: toDateStrOpt(v.arrivalDateTime),
              departureLocation: v.departureLocation ?? undefined,
              arrivalLocation: v.arrivalLocation ?? undefined,
              airMailNumber: v.airMailNumber ?? undefined,
              residenceVisaApplicationType:
                (v.residenceVisaApplicationType as
                  | "FIRST_ISSUANCE"
                  | "EXTENSION") ?? undefined,
              residenceVisaIssuedDate: toDateStrOpt(v.residenceVisaIssuedDate),
              residenceVisaValidityPeriod:
                v.residenceVisaValidityPeriod || undefined,
              residenceVisaExpiryDate: toDateStrOpt(v.residenceVisaExpiryDate),
              residenceVisaNumber: v.residenceVisaNumber ?? undefined,
              requestNumber: v.requestNumber ?? undefined,
              isLeVisaIssued: v.isLeVisaIssued ?? undefined,
              isEntryVisaIssued: v.isEntryVisaIssued ?? undefined,
              isRvIssued: v.isRvIssued ?? undefined,
              hasPoeaApproval: v.hasPoeaApproval ?? undefined,
              pcecReferenceNumber: v.pcecReferenceNumber ?? undefined,
              isPcecCleared: v.isPcecCleared ?? undefined,
              isPassportHandOvered: v.isPassportHandOvered ?? undefined,
              isPassportCollected: v.isPassportCollected ?? undefined,
              isHcuCleared: v.isHcuCleared ?? undefined,
              hcuAppointmentConfirm: v.hcuAppointmentConfirm ?? undefined,
              previousPassports: v.previousPassports.map((pp) => ({
                passportNumber: pp.passportNumber,
                dateIssued: toDateStr(pp.dateIssued),
                dateExpiry: toDateStr(pp.dateExpiry),
                placeIssued: pp.placeIssued,
              })),
              previousResidenceVisas: v.previousResidenceVisas.map((rv) => ({
                visaNumber: rv.visaNumber,
                issuedDate: toDateStr(rv.issuedDate),
                expiryDate: toDateStr(rv.expiryDate),
                residenceVisaApplicationType:
                  (rv.residenceVisaApplicationType as
                    | "FIRST_ISSUANCE"
                    | "EXTENSION"
                    | null) ?? undefined,
                residenceVisaValidityPeriod: rv.residenceVisaValidityPeriod || undefined,
              })),
            };
          })
        : undefined,

    emergencyContacts:
      candidate.emergencyContacts.length > 0
        ? candidate.emergencyContacts.map((ec) => ({
            emergencyContactName: ec.emergencyContactName ?? undefined,
            emergencyRelationship: ec.emergencyRelationship ?? undefined,
            emergencyAddress: ec.emergencyAddress ?? undefined,
            emergencyEmail: ec.emergencyEmail ?? undefined,
            emergencyOfficeNo: ec.emergencyOfficeNo ?? undefined,
            emergencyMobileNo: ec.emergencyMobileNo ?? undefined,
          }))
        : undefined,

    languageSkills:
      candidate.languageSkills.length > 0
        ? candidate.languageSkills.map((ls) => ({
            language: ls.language,
            speak: (ls.speak as "VERY_GOOD" | "GOOD" | "FAIR") ?? undefined,
            speakLevel:
              (ls.speakLevel as
                | "EXCELLENT"
                | "GOOD"
                | "FAIR"
                | "POOR"
                | "NONE") ?? undefined,
            read: (ls.read as "VERY_GOOD" | "GOOD" | "FAIR") ?? undefined,
            readLevel:
              (ls.readLevel as
                | "EXCELLENT"
                | "GOOD"
                | "FAIR"
                | "POOR"
                | "NONE") ?? undefined,
            write: (ls.write as "VERY_GOOD" | "GOOD" | "FAIR") ?? undefined,
            writeLevel:
              (ls.writeLevel as
                | "EXCELLENT"
                | "GOOD"
                | "FAIR"
                | "POOR"
                | "NONE") ?? undefined,
          }))
        : undefined,

    computerSkills:
      candidate.computerSkills.length > 0
        ? candidate.computerSkills.map((cs) => ({
            skillName: cs.skillName,
            proficiency: cs.proficiency as "VERY_GOOD" | "GOOD" | "FAIR",
          }))
        : undefined,

    previousEmployments:
      candidate.previousEmployments.length > 0
        ? candidate.previousEmployments.map((pe) => ({
            companyName: pe.companyName,
            employmentPeriod: pe.employmentPeriod,
            reasonOfLeaving: pe.reasonOfLeaving ?? undefined,
          }))
        : undefined,

    educations:
      candidate.educations.length > 0
        ? candidate.educations.map((ed) => ({
            educationType: ed.educationType as
              | "PRIMARY"
              | "SECONDARY"
              | "ADVANCED_LEVEL"
              | "ADVANCE_LEVEL"
              | "HIGHER_EDUCATION"
              | "HIGHER"
              | "PROFESSIONAL",
            institution: ed.institution,
            yearFrom: toDateStr(ed.yearFrom),
            yearTo: toDateStrOpt(ed.yearTo),
          }))
        : undefined,

    personalReferences:
      candidate.personalReferences.length > 0
        ? candidate.personalReferences.map((pr) => ({
            name: pr.name,
            designation: pr.designation,
            contactNo: pr.contactNo,
            emailAddress: pr.emailAddress ?? undefined,
            isFormerEmployer: pr.isFormerEmployer,
          }))
        : undefined,

    allowances:
      candidate.allowances.length > 0
        ? candidate.allowances.map((a) => ({
            allowanceType: a.allowanceType,
            amount: a.amount,
            currencyType: a.currencyType ?? undefined,
          }))
        : undefined,

    variablePays:
      candidate.variablePays.length > 0
        ? candidate.variablePays.map((vp) => ({
            variableType: vp.variableType as
              | "INCENTIVE"
              | "ATTENDANCE"
              | "CS_BONUS"
              | "POSITION_BONUS",
            amount: vp.amount,
            currencyType: vp.currencyType ?? undefined,
          }))
        : undefined,

    documents:
      candidate.documents.length > 0
        ? candidate.documents.map((doc) => ({
            documentType: doc.documentType,
            fileName: doc.fileName,
            fileKey: doc.fileKey,
            fileSize: doc.fileSize ?? undefined,
            mimeType: doc.mimeType ?? undefined,
            notes: doc.notes ?? undefined,
          }))
        : undefined,
  };
}
