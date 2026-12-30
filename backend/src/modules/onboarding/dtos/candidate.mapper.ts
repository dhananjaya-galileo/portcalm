import { Prisma } from "../../../../prisma/generated/prisma/client";
import {
  CreateCandidateDto,
  UpdateCandidateDto,
  VisaImmigrationDto,
} from "./candidate.dto";

type ExistingVisaImmigrationRow = {
  id: string;
  passportNumber: string;
  relationWithCandidate?: string | null;
};

export class CandidateMapper {
  /**
   * Generates a unique employee ID
   * Format: EMP-YYYYMMDD-XXXX (where XXXX is random)
   */
  private static generateEmployeeId(): string {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const random = Math.floor(Math.random() * 10000)
      .toString()
      .padStart(4, "0");
    return `EMP-${year}${month}${day}-${random}`;
  }

  /**
   * Safely converts date strings/Date objects to Date
   */
  private static toDate(date: Date | string | undefined): Date | undefined {
    if (!date) return undefined;
    return date instanceof Date ? date : new Date(date);
  }

  /**
   * Resolves each incoming visa & immigration entry to the saved row it edits
   * (by id, then passport number, then an unambiguous relation), or undefined
   * when it is a new entry.
   */
  private static matchVisaImmigrationRows(
    incoming: VisaImmigrationDto[],
    existing: ExistingVisaImmigrationRow[],
  ): (string | undefined)[] {
    const matched: (string | undefined)[] = incoming.map(() => undefined);
    const unused = new Map(existing.map((row) => [row.id, row]));

    const claim = (index: number, row?: ExistingVisaImmigrationRow) => {
      if (!row || matched[index] || !unused.has(row.id)) return;
      matched[index] = row.id;
      unused.delete(row.id);
    };

    incoming.forEach((vi, index) => {
      if (vi.id) claim(index, unused.get(vi.id));
    });

    incoming.forEach((vi, index) => {
      claim(
        index,
        [...unused.values()].find(
          (row) => row.passportNumber === vi.passportNumber,
        ),
      );
    });

    incoming.forEach((vi, index) => {
      if (matched[index] || !vi.relationWithCandidate) return;
      const sameRelation = (other: {
        relationWithCandidate?: string | null;
      }) => other.relationWithCandidate === vi.relationWithCandidate;
      const candidates = [...unused.values()].filter(sameRelation);
      const pending = incoming.filter(
        (other, i) => !matched[i] && sameRelation(other),
      );
      if (candidates.length === 1 && pending.length === 1) {
        claim(index, candidates[0]);
      }
    });

    return matched;
  }

  /** Embassy relation for a new visa row (PP-1373). */
  private static embassyForCreate(vi: VisaImmigrationDto) {
    return vi.embassyId ? { embassy: { connect: { id: vi.embassyId } } } : {};
  }

  /**
   * Embassy relation for an in-place update. Unlike the other columns an omitted value is
   * left alone, so a form that does not carry the embassy cannot wipe it; null clears it.
   */
  private static embassyForUpdate(vi: VisaImmigrationDto) {
    if (vi.embassyId === undefined) return {};
    return vi.embassyId
      ? { embassy: { connect: { id: vi.embassyId } } }
      : { embassy: { disconnect: true } };
  }

  private static toVisaImmigrationFields(vi: VisaImmigrationDto) {
    return {
      relationWithCandidate: vi.relationWithCandidate,
      passportNumber: vi.passportNumber,
      departureCountry: vi.departureCountry,
      employmentVisaReferences:
        (vi.employmentVisaReferences as unknown as Prisma.InputJsonValue) ??
        undefined,
      gender: vi.gender,
      dateOfBirth: this.toDate(vi.dateOfBirth),
      passportPlaceIssued: vi.passportPlaceIssued,
      passportDateIssued: new Date(vi.passportDateIssued),
      passportDateExpiry: new Date(vi.passportDateExpiry),
      passportNationality: vi.passportNationality,
      passportFullName: vi.passportFullName,
      passportComments: vi.passportComments || "",
      naturalizationDate: this.toDate(vi.naturalizationDate),
      naturalizationPlace: vi.naturalizationPlace,
      formerNationality: vi.formerNationality,
      applicantHeight: vi.applicantHeight,
      identificationMarks: vi.identificationMarks,
      landingEndorsementType: vi.landingEndorsementType,
      landingEndorsementIssuedDate: this.toDate(
        vi.landingEndorsementIssuedDate,
      ),
      landingEndorsementReissuedDate: this.toDate(
        vi.landingEndorsementReissuedDate,
      ),
      entryVisaIssuedDate: this.toDate(vi.entryVisaIssuedDate),
      entryVisaReissuedDate: this.toDate(vi.entryVisaReissuedDate),
      poeaClearanceDate: this.toDate(vi.poeaClearanceDate),
      arrivalDateToSriLanka: this.toDate(vi.arrivalDateToSriLanka),
      healthCheckAppointment: this.toDate(vi.healthCheckAppointment),
      healthCheckResultStatus: vi.healthCheckResultStatus,
      residenceVisaApplicationType: vi.residenceVisaApplicationType,
      residenceVisaIssuedDate: this.toDate(vi.residenceVisaIssuedDate),
      residenceVisaValidityPeriod: vi.residenceVisaValidityPeriod,
      residenceVisaExpiryDate: this.toDate(vi.residenceVisaExpiryDate),
      residenceVisaNumber: vi.residenceVisaNumber,
    };
  }

  private static toPreviousPassportRows(vi: VisaImmigrationDto) {
    return (vi.previousPassports ?? []).map((pp) => ({
      passportNumber: pp.passportNumber,
      dateIssued: new Date(pp.dateIssued),
      dateExpiry: new Date(pp.dateExpiry),
      placeIssued: pp.placeIssued,
    }));
  }

  private static toPreviousResidenceVisaRows(vi: VisaImmigrationDto) {
    return (vi.previousResidenceVisas ?? []).map((prv) => ({
      visaNumber: prv.visaNumber,
      issuedDate: new Date(prv.issuedDate),
      expiryDate: new Date(prv.expiryDate),
    }));
  }

  private static toVisaImmigrationCreateData(
    vi: VisaImmigrationDto,
  ): Prisma.CandidateVisaImmigrationCreateWithoutCandidateInput {
    const previousPassports = this.toPreviousPassportRows(vi);
    const previousResidenceVisas = this.toPreviousResidenceVisaRows(vi);

    return {
      ...this.toVisaImmigrationFields(vi),
      ...this.embassyForCreate(vi),
      previousPassports: previousPassports.length
        ? { create: previousPassports }
        : undefined,
      previousResidenceVisas: previousResidenceVisas.length
        ? { create: previousResidenceVisas }
        : undefined,
    };
  }

  /**
   * In-place equivalent of recreating the row: a field the form no longer
   * sends is cleared, while columns the form never carries are left alone.
   */
  private static toVisaImmigrationUpdateData(
    vi: VisaImmigrationDto,
  ): Prisma.CandidateVisaImmigrationUpdateWithoutCandidateInput {
    const { employmentVisaReferences, ...fields } =
      this.toVisaImmigrationFields(vi);
    const cleared = Object.fromEntries(
      Object.entries(fields).map(([key, value]) => [key, value ?? null]),
    );

    return {
      ...cleared,
      ...this.embassyForUpdate(vi),
      employmentVisaReferences: employmentVisaReferences ?? Prisma.DbNull,
      previousPassports: {
        deleteMany: {},
        create: this.toPreviousPassportRows(vi),
      },
      previousResidenceVisas: {
        deleteMany: {},
        create: this.toPreviousResidenceVisaRows(vi),
      },
    };
  }

  /**
   * Maps CreateCandidateDto to Prisma.CandidateCreateInput
   */
  static toCreateInput(dto: CreateCandidateDto): Prisma.CandidateCreateInput {
    return {
      // ============================================
      // IDENTIFIERS
      // ============================================
      employeeId: dto.employeeId,
      employeeNo: dto.employeeNo || null, // Generated after approval/joining
      hrNo: dto.hrNo || null, // Generated by HR

      // ============================================
      // POSITION & APPLICATION INFO
      // ============================================
      positionAppliedFor: dto.positionAppliedFor,
      howDidYouHear: dto.howDidYouHear,

      // ============================================
      // PERSONAL INFORMATION
      // ============================================
      fullName: dto.fullName,
      nameWithInitials: dto.nameWithInitials,
      calledName: dto.calledName,

      dateOfBirth: new Date(dto.dateOfBirth),
      placeOfBirth: dto.placeOfBirth,

      gender: dto.gender,
      maritalStatus: dto.maritalStatus,
      religion: dto.religion,
      otherReligion: dto.otherReligion,
      nationality: dto.nationality,

      // ============================================
      // IDENTIFICATION
      // ============================================
      nicOrPassport: dto.nicOrPassport,
      isPassport: dto.isPassport ?? (dto.nicPassportSelection === "passport"),
      tinNumber: dto.tinNumber,

      // ============================================
      // CONTACT INFORMATION
      // ============================================
      contactNumber: dto.contactNumber,
      email: dto.email,
      permanentAddress: dto.permanentAddress,
      residentialAddress: dto.residentialAddress,
      countryOfResidence: dto.countryOfResidence,
      province: dto.province,

      poeaClearanceDate: this.toDate(dto.poeaClearanceDate),

      // ============================================
      // RESIDENCY
      // ============================================
      isExpat: dto.isExpat ?? false,
      entryType: dto.entryType,

      // ============================================
      // EMPLOYMENT DETAILS
      // ============================================
      divisionCode: dto.divisionCode,
      subdivisionCode: dto.subdivisionCode,
      department: { connect: { id: dto.departmentId } },
      designation: { connect: { id: dto.designationId } },
      grade: dto.grade,
      employmentType: dto.employmentType,
      commencementDate: new Date(dto.commencementDate),
      contractEndDate: new Date(dto.contractEndDate),
      probationPeriod: dto.probationPeriod,
      shiftTime: dto.shiftTime,
      workLocation: dto.workLocation,
      workEmail: dto.workEmail || null,

      // ============================================
      // COMPENSATION & PAYROLL
      // ============================================
      basicSalary: dto.basicSalary,
      // allowance: dto.allowance,
      allowances: dto.allowances?.length
        ? {
            create: dto.allowances.map(
              (a: {
                allowanceType: string;
                amount: string;
                currencyType?: string;
              }) => ({
                allowanceType: a.allowanceType,
                amount: a.amount,
                currencyType: a.currencyType || "USD",
              }),
            ),
          }
        : undefined,
      epfEtfDeduction: dto.epfEtfDeduction,
      otherAllowance: dto.otherAllowance,
      currencyType: dto.currencyType || "USD",

      // ============================================
      // BANK DETAILS
      // ============================================
      bankName: dto.bankName,
      // Handle both DTO field names
      bankAccountNumber: dto.bankAccountNumber || dto.salaryBankAccount,
      accountHolderName: dto.accountHolderName || dto.bankAccountHolderName,
      bankBranch: dto.bankBranch,
      bankCode: dto.bankCode || "",
      branchCode: dto.branchCode,
      swiftCode: dto.swiftCode,

      // ============================================
      // CURRENT EMPLOYMENT (for applicants)
      // ============================================
      currentCompanyName: dto.currentCompanyName,
      currentHeadOrSupervisor: dto.currentHeadOrSupervisor,
      currentEmploymentPeriod: dto.currentEmploymentPeriod,
      currentTelephoneNumber: dto.currentTelephoneNumber,
      currentPositionHeld: dto.currentPositionHeld,
      currentSalaryDrawn: dto.currentSalaryDrawn,
      currentReasonOfLeaving: dto.currentReasonOfLeaving,

      // ============================================
      // HEALTH INFORMATION
      // ============================================
      physicalDisability: dto.physicalDisability,
      majorIllnesses: dto.majorIllnesses,

      // ============================================
      // PREVIOUS PCB EMPLOYMENT
      // ============================================
      pcbDateOfAppointment: this.toDate(dto.pcbDateOfAppointment),
      pcbPosition: dto.pcbPosition,
      pcbDivision: dto.pcbDivision,

      // ============================================
      // DOCUMENT FLAGS
      // ============================================
      policeClearanceCertificate: dto.policeClearanceCertificate ?? false,
      nicOrPassportDoc: dto.nicOrPassportDoc ?? false,

      // ============================================
      // JOIN STATUS FLAGS
      // ============================================
      divisionErMarkJoined: false,
      onBoardingReviewerConfirmed: false,

      // ============================================
      // RELATIONS
      // ============================================

      // Visa & Immigration
      visaImmigration: dto.visaImmigration?.length
        ? {
            create: dto.visaImmigration.map((vi) => ({
              // Relation info
              relationWithCandidate: vi.relationWithCandidate,
              departureCountry: vi.departureCountry,
              ...this.embassyForCreate(vi),
              employmentVisaReferences:
                (vi.employmentVisaReferences as unknown as Prisma.InputJsonValue) ??
                undefined,

              gender: vi.gender,
              dateOfBirth: this.toDate(vi.dateOfBirth),

              // Passport Details
              passportNumber: vi.passportNumber,
              passportPlaceIssued: vi.passportPlaceIssued,
              passportDateIssued: new Date(vi.passportDateIssued),
              passportDateExpiry: new Date(vi.passportDateExpiry),
              passportNationality: vi.passportNationality,
              passportFullName: vi.passportFullName,
              passportComments: vi.passportComments || "",

              // Naturalization
              naturalizationDate: this.toDate(vi.naturalizationDate),
              naturalizationPlace: vi.naturalizationPlace,
              formerNationality: vi.formerNationality,

              // Physical Details
              applicantHeight: vi.applicantHeight,
              identificationMarks: vi.identificationMarks,

              // Landing Endorsement
              landingEndorsementType: vi.landingEndorsementType,
              landingEndorsementIssuedDate: this.toDate(
                vi.landingEndorsementIssuedDate,
              ),
              landingEndorsementReissuedDate: this.toDate(
                vi.landingEndorsementReissuedDate,
              ),

              // Entry Visa
              entryVisaIssuedDate: this.toDate(vi.entryVisaIssuedDate),
              entryVisaReissuedDate: this.toDate(vi.entryVisaReissuedDate),

              // POEA
              poeaClearanceDate: this.toDate(vi.poeaClearanceDate),
              arrivalDateToSriLanka: this.toDate(vi.arrivalDateToSriLanka),

              // Health Check
              healthCheckAppointment: this.toDate(vi.healthCheckAppointment),
              healthCheckResultStatus: vi.healthCheckResultStatus,

              // Residence Visa
              residenceVisaApplicationType: vi.residenceVisaApplicationType,
              residenceVisaIssuedDate: this.toDate(vi.residenceVisaIssuedDate),
              residenceVisaValidityPeriod: vi.residenceVisaValidityPeriod,
              residenceVisaExpiryDate: this.toDate(vi.residenceVisaExpiryDate),
              residenceVisaNumber: vi.residenceVisaNumber,

              // Previous Passports
              previousPassports: vi.previousPassports?.length
                ? {
                    create: vi.previousPassports.map((pp) => ({
                      passportNumber: pp.passportNumber,
                      dateIssued: new Date(pp.dateIssued),
                      dateExpiry: new Date(pp.dateExpiry),
                      placeIssued: pp.placeIssued,
                    })),
                  }
                : undefined,

              // Previous Residence Visas
              previousResidenceVisas: vi.previousResidenceVisas?.length
                ? {
                    create: vi.previousResidenceVisas.map((prv) => ({
                      visaNumber: prv.visaNumber,
                      issuedDate: new Date(prv.issuedDate),
                      expiryDate: new Date(prv.expiryDate),
                    })),
                  }
                : undefined,
            })),
          }
        : undefined,

      // Emergency Contacts
      emergencyContacts: dto.emergencyContacts?.length
        ? {
            create: dto.emergencyContacts.map((c) => ({
              // Handle both old and new field naming
              emergencyContactName:
                c.emergencyContactName || c.contactPersonName,
              emergencyRelationship: c.emergencyRelationship || c.relationship,
              emergencyAddress: c.emergencyAddress || c.address,
              emergencyEmail: c.emergencyEmail || c.emailAddress,
              emergencyOfficeNo: c.emergencyOfficeNo || c.officeNumber,
              emergencyMobileNo: c.emergencyMobileNo || c.mobileNumber,
            })),
          }
        : undefined,

      // Language Skills
      languageSkills: dto.languageSkills?.length
        ? {
            create: dto.languageSkills.map((s) => ({
              language: s.language,
              speak: s.speak,
              speakLevel: s.speakLevel,
              read: s.read,
              readLevel: s.readLevel,
              write: s.write,
              writeLevel: s.writeLevel,
            })),
          }
        : undefined,

      // Computer Skills
      computerSkills: dto.computerSkills?.length
        ? {
            create: dto.computerSkills.map((s) => ({
              skillName: s.skillName,
              proficiency: s.proficiency,
            })),
          }
        : undefined,

      // Previous Employments
      previousEmployments: dto.previousEmployments?.length
        ? {
            create: dto.previousEmployments.map((p) => ({
              companyName: p.companyName,
              employmentPeriod: p.employmentPeriod,
              reasonOfLeaving: p.reasonOfLeaving,
            })),
          }
        : undefined,

      // Education
      educations: dto.educations?.length
        ? {
            create: dto.educations.map((e) => ({
              educationType: e.educationType,
              institution: e.institution,
              yearFrom: new Date(e.yearFrom),
              yearTo: this.toDate(e.yearTo),
            })),
          }
        : undefined,

      // Personal References
      personalReferences: dto.personalReferences?.length
        ? {
            create: dto.personalReferences.map((r) => ({
              name: r.name,
              designation: r.designation,
              contactNo: r.contactNo,
              emailAddress: r.emailAddress,
              isFormerEmployer: r.isFormerEmployer ?? false,
            })),
          }
        : undefined,

      // Documents
      documents: dto.documents?.length
        ? {
            create: dto.documents.map((d) => ({
              documentType: d.documentType,
              fileName: d.fileName,
              fileKey: d.fileKey,
              fileSize: d.fileSize,
              mimeType: d.mimeType,
              notes: d.notes,
            })),
          }
        : undefined,

      // Variable Pays
      variablePays: dto.variablePays?.length
        ? {
            create: dto.variablePays.map((vp) => ({
              variableType: vp.variableType,
              amount: vp.amount,
              currencyType: vp.currencyType || "USD",
            })),
          }
        : undefined,
    };
  }

  /**
   * Full-replace update for rejoin — every field is written to DB.
   * Provided value → saved. Missing / null / "" → cleared to null (optional fields only).
   * Acts like a create but on the existing candidate record.
   *
   * n()  — nullable fields in schema (String?) → can be set to null
   * req  — required fields in schema (String)  → must have a value, null not allowed by Prisma
   */
  static toFullReplaceInput(dto: UpdateCandidateDto): Prisma.CandidateUpdateInput {
    // Optional DB fields: missing/null/"" → null
    const n = <T>(v: T | undefined | null | string): T | null =>
      v === undefined || v === null || v === "" ? null : (v as T);

    const update: Prisma.CandidateUpdateInput = {
      // IDENTIFIERS — reset to null on rejoin (reassigned after new cycle completes)
      employeeId: null,
      employeeNo: null,
      hrNo: n(dto.hrNo),

      // POSITION & APPLICATION INFO
      positionAppliedFor: dto.positionAppliedFor as string,   // required
      howDidYouHear: n(dto.howDidYouHear),                    // optional

      // PERSONAL INFORMATION
      fullName: dto.fullName as string,                       // required
      nameWithInitials: dto.nameWithInitials as string,       // required
      calledName: dto.calledName as string,                   // required
      dateOfBirth: new Date(dto.dateOfBirth as string),       // required
      placeOfBirth: dto.placeOfBirth as string,               // required
      gender: dto.gender as any,                              // required
      maritalStatus: dto.maritalStatus as any,                // required
      religion: n(dto.religion),                              // optional
      otherReligion: n(dto.otherReligion),                    // optional
      nationality: dto.nationality as string,                 // required

      // IDENTIFICATION
      nicOrPassport: dto.nicOrPassport as string,             // required
      isPassport: dto.isPassport ?? (dto.nicPassportSelection === "passport"),  // required
      tinNumber: n(dto.tinNumber),                            // optional

      // CONTACT INFORMATION
      contactNumber: dto.contactNumber as string,             // required
      email: dto.email as string,                             // required
      permanentAddress: dto.permanentAddress as string,       // required
      residentialAddress: dto.residentialAddress as string,   // required
      countryOfResidence: dto.countryOfResidence as string,   // required
      province: n(dto.province),                              // optional

      // RESIDENCY
      isExpat: dto.isExpat ?? false,                          // required
      entryType: n(dto.entryType),                            // optional

      // EMPLOYMENT DETAILS
      divisionCode: dto.divisionCode as string,               // required
      subdivisionCode: n(dto.subdivisionCode),                // optional
      ...(dto.departmentId ? { department: { connect: { id: dto.departmentId } } } : {}),
      ...(dto.designationId ? { designation: { connect: { id: dto.designationId } } } : {}),
      grade: dto.grade as string,                             // required
      employmentType: dto.employmentType as any,              // required
      commencementDate: new Date(dto.commencementDate as string),  // required
      contractEndDate: new Date(dto.contractEndDate as string),    // required
      probationPeriod: dto.probationPeriod as string,         // required
      shiftTime: dto.shiftTime as string,                     // required
      workLocation: dto.workLocation as string,               // required
      workEmail: n(dto.workEmail),                            // optional

      // COMPENSATION & PAYROLL
      basicSalary: dto.basicSalary as string,                 // required
      allowances: dto.allowances?.length
        ? { deleteMany: {}, create: dto.allowances.map((a) => ({ allowanceType: a.allowanceType, amount: a.amount, currencyType: a.currencyType || "USD" })) }
        : { deleteMany: {} },
      epfEtfDeduction: n(dto.epfEtfDeduction),               // optional
      otherAllowance: n(dto.otherAllowance),                  // optional
      currencyType: dto.currencyType || "USD",                // required (has default)

      // BANK DETAILS — all optional in schema
      bankName: n(dto.bankName),
      bankAccountNumber: n(dto.bankAccountNumber ?? dto.salaryBankAccount),
      accountHolderName: n(dto.accountHolderName ?? dto.bankAccountHolderName),
      bankBranch: n(dto.bankBranch),
      bankCode: n(dto.bankCode),
      branchCode: n(dto.branchCode),
      swiftCode: n(dto.swiftCode),

      // CURRENT EMPLOYMENT — all optional in schema
      currentCompanyName: n(dto.currentCompanyName),
      currentHeadOrSupervisor: n(dto.currentHeadOrSupervisor),
      currentEmploymentPeriod: n(dto.currentEmploymentPeriod),
      currentTelephoneNumber: n(dto.currentTelephoneNumber),
      currentPositionHeld: n(dto.currentPositionHeld),
      currentSalaryDrawn: n(dto.currentSalaryDrawn),
      currentReasonOfLeaving: n(dto.currentReasonOfLeaving),

      // HEALTH INFORMATION
      physicalDisability: dto.physicalDisability as string,   // required
      majorIllnesses: dto.majorIllnesses as string,           // required

      // PREVIOUS PCB EMPLOYMENT — all optional in schema
      pcbDateOfAppointment: dto.pcbDateOfAppointment ? new Date(dto.pcbDateOfAppointment) : null,
      pcbPosition: n(dto.pcbPosition),
      pcbDivision: n(dto.pcbDivision),

      // DOCUMENT FLAGS — optional in schema
      policeClearanceCertificate: dto.policeClearanceCertificate ?? null,
      nicOrPassportDoc: dto.nicOrPassportDoc ?? null,

      // ONBOARDING STATUS FLAGS — reset to defaults for fresh rejoin cycle
      divisionErMarkJoined: false,
      onBoardingReviewerConfirmed: false,
      activeCarder: false,
      requestNumber: null,
      isLeVisaIssued: false,
      isEntryVisaIssued: false,
      isRvIssued: false,
      hasPoeaApproval: false,
      pcecReferenceNumber: null,
      isPcecCleared: false,
      isPassportHandOvered: false,
      isPassportCollected: false,
      isHcuCleared: false,
      hcuAppointmentConfirm: false,
      hcuSlotNotAvailable: false,

      // INDUCTION — reset for fresh rejoin cycle
      inductionCompleted: false,
      inductionDate: null,
      inductionBooked: false,
      inductionBookedDate: null,
      inductionBookingNotes: null,

      // OTHER DATES — reset for fresh rejoin cycle
      joiningDate: null,
      leReapplyDate: null,
      poeaClearanceDate: null,

      // FLIGHT DETAILS — reset for fresh rejoin cycle
      flightNumber: null,
      departureDateTime: null,
      arrivalDateTime: null,
      departureLocation: null,
      arrivalLocation: null,
      airMailNumber: null,

      // RELATIONS — full replace
      visaImmigration: dto.visaImmigration?.length
        ? { deleteMany: {}, create: dto.visaImmigration.map((vi) => ({
            relationWithCandidate: vi.relationWithCandidate, passportNumber: vi.passportNumber,
            departureCountry: vi.departureCountry, gender: vi.gender,
            ...this.embassyForCreate(vi),
            employmentVisaReferences: (vi.employmentVisaReferences as unknown as Prisma.InputJsonValue) ?? undefined,
            dateOfBirth: this.toDate(vi.dateOfBirth),
            passportPlaceIssued: vi.passportPlaceIssued,
            passportDateIssued: new Date(vi.passportDateIssued),
            passportDateExpiry: new Date(vi.passportDateExpiry),
            passportNationality: vi.passportNationality, passportFullName: vi.passportFullName,
            passportComments: vi.passportComments || "",
            naturalizationDate: this.toDate(vi.naturalizationDate),
            naturalizationPlace: vi.naturalizationPlace, formerNationality: vi.formerNationality,
            applicantHeight: vi.applicantHeight, identificationMarks: vi.identificationMarks,
            landingEndorsementType: vi.landingEndorsementType,
            landingEndorsementIssuedDate: this.toDate(vi.landingEndorsementIssuedDate),
            landingEndorsementReissuedDate: this.toDate(vi.landingEndorsementReissuedDate),
            entryVisaIssuedDate: this.toDate(vi.entryVisaIssuedDate),
            entryVisaReissuedDate: this.toDate(vi.entryVisaReissuedDate),
            poeaClearanceDate: this.toDate(vi.poeaClearanceDate),
            arrivalDateToSriLanka: this.toDate(vi.arrivalDateToSriLanka),
            healthCheckAppointment: this.toDate(vi.healthCheckAppointment),
            healthCheckResultStatus: vi.healthCheckResultStatus,
            residenceVisaApplicationType: vi.residenceVisaApplicationType,
            residenceVisaIssuedDate: this.toDate(vi.residenceVisaIssuedDate),
            residenceVisaValidityPeriod: vi.residenceVisaValidityPeriod,
            residenceVisaExpiryDate: this.toDate(vi.residenceVisaExpiryDate),
            residenceVisaNumber: vi.residenceVisaNumber,
            previousPassports: vi.previousPassports?.length ? { create: vi.previousPassports.map((pp) => ({ passportNumber: pp.passportNumber, dateIssued: new Date(pp.dateIssued), dateExpiry: new Date(pp.dateExpiry), placeIssued: pp.placeIssued })) } : undefined,
            previousResidenceVisas: vi.previousResidenceVisas?.length ? { create: vi.previousResidenceVisas.map((prv) => ({ visaNumber: prv.visaNumber, issuedDate: new Date(prv.issuedDate), expiryDate: new Date(prv.expiryDate) })) } : undefined,
          })) }
        : { deleteMany: {} },

      emergencyContacts: dto.emergencyContacts?.length
        ? { deleteMany: {}, create: dto.emergencyContacts.map((c) => ({ emergencyContactName: c.emergencyContactName || c.contactPersonName, emergencyRelationship: c.emergencyRelationship || c.relationship, emergencyAddress: c.emergencyAddress || c.address, emergencyEmail: c.emergencyEmail || c.emailAddress, emergencyOfficeNo: c.emergencyOfficeNo || c.officeNumber, emergencyMobileNo: c.emergencyMobileNo || c.mobileNumber })) }
        : { deleteMany: {} },

      languageSkills: dto.languageSkills?.length
        ? { deleteMany: {}, create: dto.languageSkills.map((s) => ({ language: s.language, speak: s.speak, speakLevel: s.speakLevel, read: s.read, readLevel: s.readLevel, write: s.write, writeLevel: s.writeLevel })) }
        : { deleteMany: {} },

      computerSkills: dto.computerSkills?.length
        ? { deleteMany: {}, create: dto.computerSkills.map((s) => ({ skillName: s.skillName, proficiency: s.proficiency })) }
        : { deleteMany: {} },

      previousEmployments: dto.previousEmployments?.length
        ? { deleteMany: {}, create: dto.previousEmployments.map((p) => ({ companyName: p.companyName, employmentPeriod: p.employmentPeriod, reasonOfLeaving: p.reasonOfLeaving })) }
        : { deleteMany: {} },

      educations: dto.educations?.length
        ? { deleteMany: {}, create: dto.educations.map((e) => ({ educationType: e.educationType, institution: e.institution, yearFrom: new Date(e.yearFrom), yearTo: this.toDate(e.yearTo) })) }
        : { deleteMany: {} },

      personalReferences: dto.personalReferences?.length
        ? { deleteMany: {}, create: dto.personalReferences.map((r) => ({ name: r.name, designation: r.designation, contactNo: r.contactNo, emailAddress: r.emailAddress, isFormerEmployer: r.isFormerEmployer ?? false })) }
        : { deleteMany: {} },

      variablePays: dto.variablePays?.length
        ? { deleteMany: {}, create: dto.variablePays.map((vp) => ({ variableType: vp.variableType, amount: vp.amount, currencyType: vp.currencyType || "USD" })) }
        : { deleteMany: {} },
    };

    return update;
  }

  /**
   * Maps UpdateCandidateDto to Prisma.CandidateUpdateInput
   */
  static toUpdateInput(
    dto: UpdateCandidateDto,
    existingVisaImmigration: ExistingVisaImmigrationRow[] = [],
  ): Prisma.CandidateUpdateInput {
    const update: Prisma.CandidateUpdateInput = {};

    // Helper function to set value only if defined
    const setIfDefined = <K extends keyof Prisma.CandidateUpdateInput>(
      key: K,
      value: any,
    ) => {
      if (value !== undefined) {
        update[key] = value as any;
      }
    };

    // ============================================
    // IDENTIFIERS (usually not updated via API)
    // ============================================
    setIfDefined("employeeNo", dto.employeeNo);
    setIfDefined("hrNo", dto.hrNo);

    // ============================================
    // POSITION & APPLICATION INFO
    // ============================================
    setIfDefined("positionAppliedFor", dto.positionAppliedFor);
    setIfDefined("howDidYouHear", dto.howDidYouHear);

    // ============================================
    // PERSONAL INFORMATION
    // ============================================
    setIfDefined("fullName", dto.fullName);
    setIfDefined("nameWithInitials", dto.nameWithInitials);
    setIfDefined("calledName", dto.calledName);

    if (dto.dateOfBirth) {
      update.dateOfBirth = new Date(dto.dateOfBirth);
    }

    setIfDefined("placeOfBirth", dto.placeOfBirth);
    setIfDefined("gender", dto.gender);
    setIfDefined("maritalStatus", dto.maritalStatus);
    setIfDefined("religion", dto.religion);
    setIfDefined("otherReligion", dto.otherReligion);
    setIfDefined("nationality", dto.nationality);

    // ============================================
    // IDENTIFICATION
    // ============================================
    if (dto.nicOrPassport) {
      update.nicOrPassport = dto.nicOrPassport;
      update.isPassport = dto.isPassport ?? (dto.nicPassportSelection === "passport");
    } else {
      setIfDefined("isPassport", dto.isPassport);
    }
    setIfDefined("tinNumber", dto.tinNumber);

    // ============================================
    // CONTACT INFORMATION
    // ============================================
    setIfDefined("contactNumber", dto.contactNumber);
    setIfDefined("email", dto.email);
    setIfDefined("permanentAddress", dto.permanentAddress);
    setIfDefined("residentialAddress", dto.residentialAddress);
    setIfDefined("countryOfResidence", dto.countryOfResidence);
    setIfDefined("province", dto.province);

    // ============================================
    // RESIDENCY
    // ============================================
    setIfDefined("isExpat", dto.isExpat);
    setIfDefined("entryType", dto.entryType);

    // ============================================
    // EMPLOYMENT DETAILS
    // ============================================
    setIfDefined("divisionCode", dto.divisionCode);
    setIfDefined("subdivisionCode", dto.subdivisionCode);
    // EMPLOYMENT DETAILS
    if (dto.departmentId) {
      update.department = { connect: { id: dto.departmentId } };
    }

    if (dto.designationId) {
      update.designation = { connect: { id: dto.designationId } };
    }

    setIfDefined("grade", dto.grade);
    setIfDefined("employmentType", dto.employmentType);

    if (dto.commencementDate) {
      update.commencementDate = new Date(dto.commencementDate);
    }
    if (dto.contractEndDate) {
      update.contractEndDate = new Date(dto.contractEndDate);
    }

    setIfDefined("probationPeriod", dto.probationPeriod);
    setIfDefined("shiftTime", dto.shiftTime);
    setIfDefined("workLocation", dto.workLocation);
    setIfDefined("workEmail", dto.workEmail);

    // ============================================
    // COMPENSATION & PAYROLL
    // ============================================
    setIfDefined("basicSalary", dto.basicSalary);
    // setIfDefined("allowance", dto.allowance);
    // Allowances - Full replace
    if (dto.allowances !== undefined) {
      update.allowances = {
        deleteMany: {},
        create: dto.allowances.map((a) => ({
          allowanceType: a.allowanceType,
          amount: a.amount,
          currencyType: a.currencyType || "USD",
        })),
      };
    }
    setIfDefined("epfEtfDeduction", dto.epfEtfDeduction);
    setIfDefined("otherAllowance", dto.otherAllowance);
    setIfDefined("currencyType", dto.currencyType);

    // ============================================
    // BANK DETAILS
    // ============================================
    setIfDefined("bankName", dto.bankName);

    // Handle both DTO field names
    if (dto.bankAccountNumber || dto.salaryBankAccount) {
      update.bankAccountNumber = dto.bankAccountNumber || dto.salaryBankAccount;
    }
    if (dto.accountHolderName || dto.bankAccountHolderName) {
      update.accountHolderName =
        dto.accountHolderName || dto.bankAccountHolderName;
    }

    setIfDefined("bankBranch", dto.bankBranch);
    setIfDefined("bankCode", dto.bankCode);
    setIfDefined("branchCode", dto.branchCode);
    setIfDefined("swiftCode", dto.swiftCode);

    // ============================================
    // CURRENT EMPLOYMENT
    // ============================================
    setIfDefined("currentCompanyName", dto.currentCompanyName);
    setIfDefined("currentHeadOrSupervisor", dto.currentHeadOrSupervisor);
    setIfDefined("currentEmploymentPeriod", dto.currentEmploymentPeriod);
    setIfDefined("currentTelephoneNumber", dto.currentTelephoneNumber);
    setIfDefined("currentPositionHeld", dto.currentPositionHeld);
    setIfDefined("currentSalaryDrawn", dto.currentSalaryDrawn);
    setIfDefined("currentReasonOfLeaving", dto.currentReasonOfLeaving);

    // ============================================
    // HEALTH INFORMATION
    // ============================================
    setIfDefined("physicalDisability", dto.physicalDisability);
    setIfDefined("majorIllnesses", dto.majorIllnesses);

    // ============================================
    // PREVIOUS PCB EMPLOYMENT
    // ============================================
    if (dto.pcbDateOfAppointment) {
      update.pcbDateOfAppointment = new Date(dto.pcbDateOfAppointment);
    }
    setIfDefined("pcbPosition", dto.pcbPosition);
    setIfDefined("pcbDivision", dto.pcbDivision);

    // ============================================
    // DOCUMENT FLAGS
    // ============================================
    setIfDefined("policeClearanceCertificate", dto.policeClearanceCertificate);
    setIfDefined("nicOrPassportDoc", dto.nicOrPassportDoc);

    if (dto.poeaClearanceDate) {
      update.poeaClearanceDate = new Date(dto.poeaClearanceDate as any);
    }
    if (dto.joiningDate) {
      update.joiningDate = new Date(dto.joiningDate as any);
    }

    // ============================================
    // RELATIONS - Replace Strategy
    // ============================================

    // Visa & Immigration - rows are updated in place so their ids survive:
    // dependant documents hang off the row id and are cascade-deleted with it.
    if (dto.visaImmigration !== undefined) {
      const matchedIds = this.matchVisaImmigrationRows(
        dto.visaImmigration,
        existingVisaImmigration,
      );
      const keptIds = matchedIds.filter((id): id is string => !!id);

      update.visaImmigration = {
        deleteMany: { id: { notIn: keptIds } },
        update: dto.visaImmigration.flatMap((vi, index) => {
          const id = matchedIds[index];
          return id
            ? [{ where: { id }, data: this.toVisaImmigrationUpdateData(vi) }]
            : [];
        }),
        create: dto.visaImmigration
          .filter((_, index) => !matchedIds[index])
          .map((vi) => this.toVisaImmigrationCreateData(vi)),
      };
    }

    // Emergency Contacts - Full replace
    if (dto.emergencyContacts !== undefined) {
      update.emergencyContacts = {
        deleteMany: {},
        create: dto.emergencyContacts.map((c) => ({
          emergencyContactName: c.emergencyContactName || c.contactPersonName,
          emergencyRelationship: c.emergencyRelationship || c.relationship,
          emergencyAddress: c.emergencyAddress || c.address,
          emergencyEmail: c.emergencyEmail || c.emailAddress,
          emergencyOfficeNo: c.emergencyOfficeNo || c.officeNumber,
          emergencyMobileNo: c.emergencyMobileNo || c.mobileNumber,
        })),
      };
    }

    // Language Skills - Full replace
    if (dto.languageSkills !== undefined) {
      update.languageSkills = {
        deleteMany: {},
        create: dto.languageSkills.map((s) => ({
          language: s.language,
          speak: s.speak,
          speakLevel: s.speakLevel,
          read: s.read,
          readLevel: s.readLevel,
          write: s.write,
          writeLevel: s.writeLevel,
        })),
      };
    }

    // Computer Skills - Full replace
    if (dto.computerSkills !== undefined) {
      update.computerSkills = {
        deleteMany: {},
        create: dto.computerSkills.map((s) => ({
          skillName: s.skillName,
          proficiency: s.proficiency,
        })),
      };
    }

    // Previous Employments - Full replace
    if (dto.previousEmployments !== undefined) {
      update.previousEmployments = {
        deleteMany: {},
        create: dto.previousEmployments.map((p) => ({
          companyName: p.companyName,
          employmentPeriod: p.employmentPeriod,
          reasonOfLeaving: p.reasonOfLeaving,
        })),
      };
    }

    // Education - Full replace
    if (dto.educations !== undefined) {
      update.educations = {
        deleteMany: {},
        create: dto.educations.map((e) => ({
          educationType: e.educationType,
          institution: e.institution,
          yearFrom: new Date(e.yearFrom),
          yearTo: this.toDate(e.yearTo),
        })),
      };
    }

    // Personal References - Full replace
    if (dto.personalReferences !== undefined) {
      update.personalReferences = {
        deleteMany: {},
        create: dto.personalReferences.map((r) => ({
          name: r.name,
          designation: r.designation,
          contactNo: r.contactNo,
          emailAddress: r.emailAddress,
          isFormerEmployer: r.isFormerEmployer ?? false,
        })),
      };
    }

    // Documents - Full replace
    if (dto.documents !== undefined) {
      update.documents = {
        deleteMany: {},
        create: dto.documents.map((d) => ({
          documentType: d.documentType,
          fileName: d.fileName,
          fileKey: d.fileKey,
          fileSize: d.fileSize,
          mimeType: d.mimeType,
          notes: d.notes,
        })),
      };
    }

    // Variable Pays - Full replace
    if (dto.variablePays !== undefined) {
      update.variablePays = {
        deleteMany: {},
        create: dto.variablePays.map((vp) => ({
          variableType: vp.variableType,
          amount: vp.amount,
          currencyType: vp.currencyType || "USD",
        })),
      };
    }

    return update;
  }

  /**
   * Maps Prisma Candidate to CandidateResponseDto
   * Handles nested relations properly
   */
  static toResponseDto(candidate: any): any {
    return {
      // Identifiers
      id: candidate.id,
      employeeId: candidate.employeeId,
      employeeNo: candidate.employeeNo,
      hrNo: candidate.hrNo,

      // Position & Application
      positionAppliedFor: candidate.positionAppliedFor,
      howDidYouHear: candidate.howDidYouHear,

      // Personal Information
      fullName: candidate.fullName,
      nameWithInitials: candidate.nameWithInitials,
      calledName: candidate.calledName,
      dateOfBirth: candidate.dateOfBirth,
      placeOfBirth: candidate.placeOfBirth,
      gender: candidate.gender,
      maritalStatus: candidate.maritalStatus,
      religion: candidate.religion,
      otherReligion: candidate.otherReligion,
      nationality: candidate.nationality,

      // Identification
      nicOrPassport: candidate.nicOrPassport,
      tinNumber: candidate.tinNumber,

      // Contact
      contactNumber: candidate.contactNumber,
      email: candidate.email,
      permanentAddress: candidate.permanentAddress,
      residentialAddress: candidate.residentialAddress,
      countryOfResidence: candidate.countryOfResidence,
      province: candidate.province,

      // Residency
      isExpat: candidate.isExpat,
      entryType: candidate.entryType,

      // Employment
      divisionCode: candidate.divisionCode,
      subdivisionCode: candidate.subdivisionCode,
      designation: candidate.designation,
      workEmail: candidate.workEmail,
      grade: candidate.grade,
      employmentType: candidate.employmentType,
      commencementDate: candidate.commencementDate,
      contractEndDate: candidate.contractEndDate,
      probationPeriod: candidate.probationPeriod,
      shiftTime: candidate.shiftTime,
      workLocation: candidate.workLocation,

      // Compensation
      basicSalary: candidate.basicSalary,
      // allowance: candidate.allowance,
      // Allowances
      allowances: candidate.allowances,
      epfEtfDeduction: candidate.epfEtfDeduction,
      otherAllowance: candidate.otherAllowance,
      currencyType: candidate.currencyType,

      // Bank Details (map back to DTO field names)
      bankName: candidate.bankName,
      salaryBankAccount: candidate.bankAccountNumber,
      bankAccountNumber: candidate.bankAccountNumber,
      bankAccountHolderName: candidate.accountHolderName,
      accountHolderName: candidate.accountHolderName,
      bankBranch: candidate.bankBranch,
      bankCode: candidate.bankCode,
      branchCode: candidate.branchCode,
      swiftCode: candidate.swiftCode,

      // Current Employment
      currentCompanyName: candidate.currentCompanyName,
      currentHeadOrSupervisor: candidate.currentHeadOrSupervisor,
      currentEmploymentPeriod: candidate.currentEmploymentPeriod,
      currentTelephoneNumber: candidate.currentTelephoneNumber,
      currentPositionHeld: candidate.currentPositionHeld,
      currentSalaryDrawn: candidate.currentSalaryDrawn,
      currentReasonOfLeaving: candidate.currentReasonOfLeaving,

      // Health
      physicalDisability: candidate.physicalDisability,
      majorIllnesses: candidate.majorIllnesses,

      // PCB
      pcbDateOfAppointment: candidate.pcbDateOfAppointment,
      pcbPosition: candidate.pcbPosition,
      pcbDivision: candidate.pcbDivision,

      // Flags
      policeClearanceCertificate: candidate.policeClearanceCertificate,
      nicOrPassportDoc: candidate.nicOrPassportDoc,

      // Dates
      poeaClearanceDate: candidate.poeaClearanceDate,
      joiningDate: candidate.joiningDate,
      leReapplyDate: candidate.leReapplyDate,

      // Induction
      inductionCompleted: candidate.inductionCompleted,
      inductionDate: candidate.inductionDate,
      inductionBooked: candidate.inductionBooked,
      inductionBookedDate: candidate.inductionBookedDate,
      inductionBookingNotes: candidate.inductionBookingNotes,

      // Status flags
      hcuSlotNotAvailable: candidate.hcuSlotNotAvailable,

      // Relations
      visaImmigration: candidate.visaImmigration,
      emergencyContacts: candidate.emergencyContacts,
      languageSkills: candidate.languageSkills,
      computerSkills: candidate.computerSkills,
      previousEmployments: candidate.previousEmployments,
      educations: candidate.educations,
      personalReferences: candidate.personalReferences,
      documents: candidate.documents,
      variablePays: candidate.variablePays,

      // Timestamps
      createdAt: candidate.createdAt,
      updatedAt: candidate.updatedAt,
    };
  }
}
