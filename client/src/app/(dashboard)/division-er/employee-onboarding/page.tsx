"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { isAddressComplete, normalizeAddressValue } from "@/utils/address";
import { toLocalDateString } from "@/utils/date-format";
import {
  EmployeeOnboardingForm,
  Document,
  RelationWithCandidate,
  EntryTypeEnum,
  HealthCheckStatus,
  ResidenceVisaApplicationType,
  CandidateOnboardingPayload,
  DocumentType,
} from "@/types/candidate-onboarding-form";
import {
  HealthInfoStep,
  OnboardingTimeline,
  ProgressBar,
  EmploymentInfoStep,
  CompensationInfoStep,
  PersonalInfoStep,
} from "@/components/modules/canididate-onboarding/index";

import DocumentUpload from "@/components/modules/canididate-onboarding/DocumentUpload";
import {
  ArrowRight,
  ArrowLeft,
  CheckCircle,
  User,
  Briefcase,
  DollarSign,
  Heart,
  FileText,
  Globe,
} from "lucide-react";
import ExpatVisaForm from "@/components/modules/canididate-onboarding/ExpatVisaForm";
import {
  candidateOnboarding,
  getBanksWithBranches,
} from "@/api/onboarding-division";
import type { Bank } from "@/types/bank";
import toast from "react-hot-toast";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { fetchAuthMe } from "@/api/auth";
import { useAuthStore } from "@/store/auth/auth.store";
import { validateStep } from "../../../../components/modules/canididate-onboarding/validations/required-fields";
import { checkCoolingPeriod, checkExistingRecord } from "@/api/division-er";
import { useOnboardingDraft } from "@/hooks/useOnboardingDraft";
import {
  DOCUMENT_TYPE_TO_FIELD,
  deleteOnboardingDraftDocument,
  fieldNameToDocumentType,
  getOnboardingDraftDocumentPreviewUrl,
  OnboardingDraftDocument,
  uploadOnboardingDraftDocument,
} from "@/api/onboarding-draft";

// Use the imported DocumentType

// Define RequiredDocument interface
interface RequiredDocument {
  type: DocumentType;
  label: string;
  description: string;
  required: boolean;
  relationWithCandidate?: RelationWithCandidate;
  memberName?: string;
}

// Define the VisaImmigrationItem interface that matches the API structure
interface VisaImmigrationItem {
  id?: string;
  candidateId?: string;
  passportNumber: string;
  passportPlaceIssued: string;
  passportDateIssued: string;
  passportDateExpiry: string;
  passportNationality: string;
  passportFullName: string;
  passportComments: string;
  naturalizationDate: string;
  naturalizationPlace: string;
  formerNationality: string;
  applicantHeight: number;
  identificationMarks: string;
  landingEndorsementType: string;
  landingEndorsementIssuedDate: string;
  landingEndorsementReissuedDate: string;
  entryVisaIssuedDate: string;
  entryVisaReissuedDate: string;
  poeaClearanceDate: string;
  arrivalDateToSriLanka: string;
  departureCountry: string;
  embassyId?: string | null;
  healthCheckAppointment: string;
  healthCheckResultStatus: string;
  residenceVisaApplicationType: string;
  residenceVisaIssuedDate: string;
  residenceVisaValidityPeriod: string;
  residenceVisaExpiryDate: string;
  residenceVisaNumber: string;
  previousPassports: any[];
  previousResidenceVisas: any[];
  employmentVisaReferences: any[];
  selectedAdditionalVisaType: string;
  relationWithCandidate: RelationWithCandidate;
  entryType?: string;
  fullName?: string;
}

// Define Step interface for timeline
interface Step {
  id: string;
  label: string;
  icon: React.ReactNode;
}

// Extend EmployeeOnboardingForm to include visaImmigration as an array
interface EmployeeOnboardingFormExtended extends EmployeeOnboardingForm {
  documents: Document[];
  visaImmigration: any[];
  employeeType: "Local" | "Expat";
  nicPassportSelection?: "nic" | "passport" | "";
  passportPhoto: File | null;
}

// Helper function to get relation display name
const getRelationDisplayName = (
  relationWithCandidate: RelationWithCandidate,
): string => {
  switch (relationWithCandidate) {
    case RelationWithCandidate.SELF:
      return "Self";
    case RelationWithCandidate.SPOUSE:
      return "Spouse";
    case RelationWithCandidate.CHILDREN:
      return "Children";
    case RelationWithCandidate.DEPENDENT:
      return "Dependent";
    default:
      return relationWithCandidate;
  }
};

// Profile photo validation function
const validateProfilePhoto = (
  file: File | null,
): { isValid: boolean; message: string } => {
  if (!file) {
    return { isValid: false, message: "Profile photo is required for Self" };
  }

  // Check file type
  const allowedTypes = ["image/jpeg", "image/jpg", "image/png"];
  if (!allowedTypes.includes(file.type)) {
    return {
      isValid: false,
      message: "Profile photo must be JPG or PNG format",
    };
  }

  // Check file size (max 5MB)
  if (file.size > 5 * 1024 * 1024) {
    return { isValid: false, message: "Profile photo must be less than 5MB" };
  }

  return { isValid: true, message: "" };
};

// Update the getRequiredDocuments function - ADD PROFILE PHOTO BACK
const getRequiredDocuments = (
  employeeType: string,
  relationWithCandidate?: RelationWithCandidate,
  nicPassportSelection?: string,
): RequiredDocument[] => {
  const isExpat = employeeType === "Expat";
  const docs: RequiredDocument[] = [];

  // EXPAT REQUIREMENTS
  if (isExpat) {
    // For SELF (Expat):
    if (relationWithCandidate === RelationWithCandidate.SELF) {
      docs.push(
        {
          type: "PROFILE_PHOTO",
          label: "Profile Photo",
          description: "Recent passport-sized photograph (JPG/PNG only)",
          required: true,
        },
        {
          type: "PASSPORT",
          label: "Passport Copy",
          description: "Valid passport copy with photo page (PDF only)",
          required: true,
        },
        {
          type: "PASSPORT_PAGES",
          label: "Passport Pages",
          description: "All pages of passport (PDF only)",
          required: true,
        },
        {
          type: "POLICE_CLEARANCE",
          label: "Attested Police Clearance",
          description: "Police clearance certificate (PDF only)",
          required: false,
        },
        {
          type: "OTHER_DOCUMENT",
          label: "Other Document",
          description: "Any additional supporting document (PDF only)",
          required: false,
        },
      );
    }

    // For SPOUSE (Expat):
    if (relationWithCandidate === RelationWithCandidate.SPOUSE) {
      docs.push(
        {
          type: "MARRIAGE_CERTIFICATE",
          label: "Marriage Certificate",
          description: "Marriage certificate (PDF only)",
          required: true,
        },
        {
          type: "PASSPORT_SPOUSE",
          label: "Spouse Passport Copy",
          description: "Valid passport copy with photo page (PDF only)",
          required: true,
        },
        {
          type: "PASSPORT_SPOUSE_PAGES",
          label: "Spouse Passport Pages",
          description: "All pages of spouse's passport (PDF only)",
          required: true,
        },
        {
          type: "POLICE_CLEARANCE_SPOUSE",
          label: "Attested Police Clearance (Spouse)",
          description: "Police clearance certificate for spouse (PDF only)",
          required: false,
        },
      );
    }

    // For CHILDREN (Expat):
    if (relationWithCandidate === RelationWithCandidate.CHILDREN) {
      docs.push(
        {
          type: "BIRTH_CERTIFICATE",
          label: "Birth Certificate",
          description: "Birth certificate (PDF only)",
          required: true,
        },
        {
          type: "PASSPORT_CHILD",
          label: "Child Passport Copy",
          description: "Valid passport copy with photo page (PDF only)",
          required: true,
        },
        {
          type: "PASSPORT_CHILD_PAGES",
          label: "Child Passport Pages",
          description: "All pages of child's passport (PDF only)",
          required: true,
        },
        {
          type: "POLICE_CLEARANCE_CHILD",
          label: "Attested Police Clearance (Child)",
          description: "Police clearance certificate for child (PDF only)",
          required: false,
        },
      );
    }

    // For DEPENDENT (Expat):
    if (relationWithCandidate === RelationWithCandidate.DEPENDENT) {
      docs.push(
        {
          type: "AFFIDAVIT",
          label: "Affidavit",
          description: "Affidavit certificate (PDF only)",
          required: true,
        },
        {
          type: "PASSPORT_DEPENDENT",
          label: "Dependent Passport Copy",
          description: "Valid passport copy with photo page (PDF only)",
          required: true,
        },
        {
          type: "PASSPORT_DEPENDENT_PAGES",
          label: "Dependent Passport Pages",
          description: "All pages of dependent's passport (PDF only)",
          required: true,
        },
        {
          type: "POLICE_CLEARANCE_DEPENDENT",
          label: "Attested Police Clearance (Dependent)",
          description: "Police clearance certificate for dependent (PDF only)",
          required: false,
        },
      );
    }
  } else {
    // LOCAL EMPLOYEE REQUIREMENTS
    if (relationWithCandidate === RelationWithCandidate.SELF) {
      // For Local: Profile photo (required), NIC/Passport (required), CV (required)
      const selectedDocType =
        nicPassportSelection === "nic" ? "NIC" : "PASSPORT";
      const docLabel =
        nicPassportSelection === "nic" ? "NIC Copy" : "Passport Copy";
      const docDescription =
        nicPassportSelection === "nic"
          ? "National Identity Card copy (PDF only)"
          : "Valid passport copy with photo page (PDF only)";

      docs.push(
        {
          type: "PROFILE_PHOTO",
          label: "Profile Photo",
          description: "Recent passport-sized photograph (JPG/PNG only)",
          required: true,
        },
        {
          type: selectedDocType,
          label: docLabel,
          description: docDescription,
          required: true,
        },
        {
          type: "CV",
          label: "CV",
          description: "Candidate Information (PDF only)",
          required: true,
        },
        // Police Clearance is uploaded by the local candidate after offer
        // letter acceptance, not by Division ER.
        {
          type: "OTHER_DOCUMENT",
          label: "Other Document",
          description: "Any additional supporting document (PDF only)",
          required: false,
        },
      );
    }

    // For SPOUSE (Local):
    if (relationWithCandidate === RelationWithCandidate.SPOUSE) {
      docs.push(
        {
          type: "MARRIAGE_CERTIFICATE",
          label: "Marriage Certificate",
          description: "Marriage certificate (PDF only)",
          required: true,
        },
        {
          type: "PASSPORT_SPOUSE",
          label: "Spouse Passport Copy",
          description: "Valid passport copy with photo page (PDF only)",
          required: true,
        },
      );
    }

    // For CHILDREN (Local):
    if (relationWithCandidate === RelationWithCandidate.CHILDREN) {
      docs.push(
        {
          type: "BIRTH_CERTIFICATE",
          label: "Birth Certificate",
          description: "Birth certificate (PDF only)",
          required: true,
        },
        {
          type: "PASSPORT_CHILD",
          label: "Child Passport Copy",
          description: "Valid passport copy with photo page (PDF only)",
          required: true,
        },
      );
    }

    // For DEPENDENT (Local):
    if (relationWithCandidate === RelationWithCandidate.DEPENDENT) {
      docs.push(
        {
          type: "AFFIDAVIT",
          label: "Affidavit",
          description: "Affidavit certificate (PDF only)",
          required: true,
        },
        {
          type: "PASSPORT_DEPENDENT",
          label: "Dependent Passport Copy",
          description: "Valid passport copy with photo page (PDF only)",
          required: true,
        },
      );
    }
  }

  return docs;
};

// Update getAllRequiredDocuments function
const getAllRequiredDocuments = (
  employeeType: string,
  visaImmigration: VisaImmigrationItem[],
  nicPassportSelection?: string,
): RequiredDocument[] => {
  const allDocs: RequiredDocument[] = [];

  if (!visaImmigration || visaImmigration.length === 0) {
    return getRequiredDocuments(
      employeeType,
      RelationWithCandidate.SELF,
      nicPassportSelection,
    );
  }

  visaImmigration.forEach((member) => {
    const memberDocs = getRequiredDocuments(
      employeeType,
      member.relationWithCandidate,
      nicPassportSelection,
    );
    allDocs.push(
      ...memberDocs.map((doc) => ({
        ...doc,
        relationWithCandidate: member.relationWithCandidate,
        memberName:
          member.passportFullName ||
          member.fullName ||
          getRelationDisplayName(member.relationWithCandidate),
      })),
    );
  });

  return allDocs;
};

export default function EmployeeOnboardingPage() {
  const [currentStep, setCurrentStep] = useState<string>("personal");
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  const [partiallyFilledSteps, setPartiallyFilledSteps] = useState<string[]>(
    [],
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentFamilyMemberIndex, setCurrentFamilyMemberIndex] =
    useState<number>(0);
  const router = useRouter();
  const pathname = usePathname();
  const isDivisionHead = pathname.includes("/division-head/");
  const successRedirect = isDivisionHead
    ? "/division-head/total"
    : "/division-er/candidates";
  const filesRef = useRef<Record<string, File>>({});
  const [banks, setBanks] = useState<Bank[]>([]);

  // TB & HIV certificate state
  const [tbCertFile, setTbCertFile] = useState<File | null>(null);
  const [hivCertFile, setHivCertFile] = useState<File | null>(null);
  const [tbHivAcknowledged, setTbHivAcknowledged] = useState(false);

  // Add profile photo state back
  const [profilePhotoFile, setProfilePhotoFile] = useState<File | null>(null);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(
    null,
  );
  const [profilePhotoOnDraft, setProfilePhotoOnDraft] = useState(false);
  const [profilePhotoDraftDocId, setProfilePhotoDraftDocId] = useState<
    string | null
  >(null);

  // NEW: Add state for police clearance waiver per family member
  const [policeClearanceWaived, setPoliceClearanceWaived] = useState<
    Record<string, boolean>
  >({});

  // Add state for not joined
  const [isCoolingPeriodBlocked, setIsCoolingPeriodBlocked] = useState(false);
  const [coolingPeriodRecord, setCoolingPeriodRecord] = useState<any>(null);
  const [isCheckingCoolingPeriod, setIsCheckingCoolingPeriod] = useState(false);

  // Rejoin state
  const [rejoinAlert, setRejoinAlert] = useState(false);
  const [rejoinEmployeeId, setRejoinEmployeeId] = useState<string | null>(null);
  const [pendingFormData, setPendingFormData] = useState<FormData | null>(null);
  const [serviceYearsInPrevious, setServiceYearsInPrevious] =
    useState<number>(2);
  // Rehire compliance restriction (< 12 months since resignation) — distinct
  // from the generic rejoin-confirmation alert above.
  const [rehireRestricted, setRehireRestricted] = useState(false);
  const [rehireMessage, setRehireMessage] = useState("");
  const [rehireEligibleFrom, setRehireEligibleFrom] = useState<string | null>(
    null,
  );

  /**
   * Client preference: when `false` (default), Filipino nationals departing
   * from the Philippines are NOT automatically forced into the POEA entry type.
   * Set to `true` only when the client explicitly requires POEA for all Filipinos.
   */
  const [requirePOEAForFilipinos, setRequirePOEAForFilipinos] =
    useState<boolean>(false);

  useEffect(() => {
    getBanksWithBranches()
      .then((res) => {
        if (res?.data && Array.isArray(res.data)) {
          setBanks(res.data);
        }
      })
      .catch(() => {
        // Optional: toast or leave empty so form falls back to text inputs
      });
  }, []);

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<EmployeeOnboardingFormExtended>({
    defaultValues: {
      gender: "",
      maritalStatus: "",
      employeeType: "Local",
      countryOfResidence: "Sri Lanka",
      nationality: "Sri Lankan",
      physicalDisability: "",
      majorIllnesses: "",
      physicalDisabilityDetails: "",
      majorIllnessesDetails: "",
      educations: [],
      languageSkills: [],
      computerSkills: [],
      documents: [],
      visaImmigration: [],
      nicPassportSelection: "nic",
      personalReferences: [],
      emergencyContacts: [],
      previousEmployments: [],
      passportPhoto: null,
    },
    mode: "onChange",
  });

  const formData = watch();

  const employeeType = watch("employeeType");
  const documents = watch("documents") || [];
  const educations = watch("educations") || [];
  const visaImmigration = watch("visaImmigration") || [];
  const nicPassportSelection = watch("nicPassportSelection");
  const nicOrPassport = watch("nicOrPassport");
  const fullName = watch("fullName");
  const email = watch("email");
  const phoneNumber = watch("phoneNumber");
  const isExpat = employeeType === "Expat";
  const setAuthFromMe = useAuthStore((s) => s.setAuthFromMe);

  const draftUiState = useMemo(
    () => ({
      policeClearanceWaived,
      currentFamilyMemberIndex,
      profilePhotoOnDraft,
    }),
    [policeClearanceWaived, currentFamilyMemberIndex, profilePhotoOnDraft],
  );

  const {
    draftId,
    lastSavedAt,
    saveStatus,
    pendingDraft,
    showResumePrompt,
    draftReady,
    resumeDraft,
    startFresh,
    clearDraftAfterSubmit,
  } = useOnboardingDraft({
    formData: formData as unknown as Record<string, unknown>,
    currentStep,
    completedSteps,
    partiallyFilledSteps,
    uiState: draftUiState,
    enabled: !isSubmitting,
  });

  const mapDraftDocumentsToForm = useCallback(
    (draftDocs: OnboardingDraftDocument[]): Document[] =>
      draftDocs.map((doc) => ({
        documentType: fieldNameToDocumentType(doc.fieldName) as DocumentType,
        fileName: doc.fileName,
        fileUrl: "",
        fileSize: doc.fileSize ?? 0,
        mimeType: doc.mimeType ?? "application/pdf",
        relationWithCandidate:
          doc.relationWithCandidate as RelationWithCandidate,
        memberName: doc.memberName,
        draftDocumentId: doc.id,
        savedOnServer: true,
      })),
    [],
  );

  const handleResumeDraft = useCallback(async () => {
    const draft = resumeDraft();
    if (!draft) return;

    const savedFormData = (draft.formData ??
      {}) as unknown as Partial<EmployeeOnboardingFormExtended>;
    reset({
      gender: "",
      maritalStatus: "",
      employeeType: "Local",
      physicalDisability: "",
      majorIllnesses: "",
      physicalDisabilityDetails: "",
      majorIllnessesDetails: "",
      educations: [],
      languageSkills: [],
      computerSkills: [],
      visaImmigration: [],
      nicPassportSelection: "nic",
      personalReferences: [],
      emergencyContacts: [],
      previousEmployments: [],
      passportPhoto: null,
      ...savedFormData,
      documents: mapDraftDocumentsToForm(draft.documents ?? []),
    });

    setCurrentStep(draft.currentStep || "personal");
    setCompletedSteps((draft.completedSteps as string[]) ?? []);
    setPartiallyFilledSteps((draft.partiallyFilledSteps as string[]) ?? []);

    const ui = (draft.uiState ?? {}) as {
      policeClearanceWaived?: Record<string, boolean>;
      currentFamilyMemberIndex?: number;
      profilePhotoOnDraft?: boolean;
    };
    if (ui.policeClearanceWaived) {
      setPoliceClearanceWaived(ui.policeClearanceWaived);
    }
    if (typeof ui.currentFamilyMemberIndex === "number") {
      setCurrentFamilyMemberIndex(ui.currentFamilyMemberIndex);
    }

    const profileDraftDoc = (draft.documents ?? []).find(
      (doc) => doc.fieldName === DOCUMENT_TYPE_TO_FIELD.PROFILE_PHOTO,
    );
    if (profileDraftDoc) {
      setProfilePhotoOnDraft(true);
      setProfilePhotoDraftDocId(profileDraftDoc.id);
      try {
        const preview = await getOnboardingDraftDocumentPreviewUrl(
          profileDraftDoc.id,
        );
        setProfilePhotoPreview(preview.url);
      } catch {
        setProfilePhotoPreview(null);
      }
    } else {
      setProfilePhotoOnDraft(false);
      setProfilePhotoDraftDocId(null);
      setProfilePhotoFile(null);
      setProfilePhotoPreview(null);
    }

    toast.success("Draft restored. You can continue where you left off.");
  }, [mapDraftDocumentsToForm, reset, resumeDraft]);

  const handleStartFresh = useCallback(async () => {
    await startFresh();
    reset();
    setCurrentStep("personal");
    setCompletedSteps([]);
    setPartiallyFilledSteps([]);
    setProfilePhotoFile(null);
    setProfilePhotoPreview(null);
    setProfilePhotoOnDraft(false);
    setPoliceClearanceWaived({});
    setCurrentFamilyMemberIndex(0);
    setTbCertFile(null);
    setHivCertFile(null);
    setTbHivAcknowledged(false);
    toast.success("Started a new onboarding form.");
  }, [startFresh, reset]);

  // Handle profile photo upload
  const handleProfilePhotoUpload = (file: File | null) => {
    if (file) {
      const validation = validateProfilePhoto(file);
      if (!validation.isValid) {
        toast.error(validation.message);
        return;
      }

      setProfilePhotoFile(file);
      setProfilePhotoOnDraft(false);
      setProfilePhotoDraftDocId(null);
      setValue("passportPhoto", file);

      const reader = new FileReader();
      reader.onload = (e) => {
        setProfilePhotoPreview(e.target?.result as string);
      };
      reader.readAsDataURL(file);

      if (draftReady) {
        void uploadOnboardingDraftDocument(file, {
          fieldName: DOCUMENT_TYPE_TO_FIELD.PROFILE_PHOTO,
          documentType: "PROFILE_PHOTO",
          relationWithCandidate: RelationWithCandidate.SELF,
        })
          .then((res) => {
            if (res?.success && res.data?.document?.id) {
              setProfilePhotoOnDraft(true);
              setProfilePhotoDraftDocId(res.data.document.id);
            }
          })
          .catch(() => {
            toast.error("Profile photo saved locally but draft upload failed.");
          });
      }

      toast.success("Profile photo uploaded successfully");
    } else {
      // If the photo was saved to the draft server, delete it there too
      if (profilePhotoOnDraft && profilePhotoDraftDocId) {
        void deleteOnboardingDraftDocument(profilePhotoDraftDocId).catch(
          () => { },
        );
      }
      setProfilePhotoFile(null);
      setProfilePhotoOnDraft(false);
      setProfilePhotoDraftDocId(null);
      setValue("passportPhoto", null);
      setProfilePhotoPreview(null);
    }
  };

  // Auto-fill visa information (passport section for SELF) from personal info
  useEffect(() => {
    if (!isExpat) return;
    const vis = watch("visaImmigration");
    if (!Array.isArray(vis) || vis.length === 0) return;
    const first = vis[0];
    if (first?.relationWithCandidate !== RelationWithCandidate.SELF) return;

    let updated = false;
    let nextFirst = { ...first };

    // Passport full name must match candidate full name (backend validation)
    if (fullName?.trim()) {
      const nameTrimmed = fullName.trim();
      if (nextFirst.passportFullName !== nameTrimmed) {
        nextFirst.passportFullName = nameTrimmed;
        updated = true;
      }
    }

    // Passport number from personal info when passport is selected
    if (
      nicPassportSelection === "passport" &&
      nicOrPassport?.trim() &&
      nextFirst.passportNumber !== nicOrPassport.trim()
    ) {
      nextFirst.passportNumber = nicOrPassport.trim();
      updated = true;
    }

    if (updated) {
      setValue(
        "visaImmigration",
        vis.map((item, i) => (i === 0 ? nextFirst : item)),
      );
    }
  }, [fullName, nicPassportSelection, nicOrPassport, isExpat, setValue]);

  // Check not joined in real-time when personal info changes
  useEffect(() => {
    const checkCoolingStatus = async () => {
      // Only check if we're on the personal step and have at least one identifier
      if (currentStep !== "personal") return;
      if (!email && !phoneNumber && !nicOrPassport) return;

      setIsCheckingCoolingPeriod(true);
      try {
        const result = await checkCoolingPeriod({
          email,
          phoneNumber,
          nicOrPassport,
        });

        if (result.data.isBlocked) {
          setIsCoolingPeriodBlocked(true);
          setCoolingPeriodRecord(result.data.record);
        } else {
          setIsCoolingPeriodBlocked(false);
          setCoolingPeriodRecord(null);
        }
      } catch (error) {
        // Handle error silently - don't show toast for real-time checks
        console.error("not joined check error:", error);
      } finally {
        setIsCheckingCoolingPeriod(false);
      }
    };

    const debounceTimer = setTimeout(checkCoolingStatus, 500);
    return () => clearTimeout(debounceTimer);
  }, [email, phoneNumber, nicOrPassport, currentStep]);

  const getCurrentFamilyMemberRelation = (): RelationWithCandidate => {
    if (
      visaImmigration &&
      Array.isArray(visaImmigration) &&
      visaImmigration.length > 0
    ) {
      const member =
        visaImmigration[currentFamilyMemberIndex] || visaImmigration[0];
      return member?.relationWithCandidate || RelationWithCandidate.SELF;
    }
    return RelationWithCandidate.SELF;
  };

  const getCurrentFamilyMemberName = (): string => {
    if (
      visaImmigration &&
      Array.isArray(visaImmigration) &&
      visaImmigration.length > 0
    ) {
      const member =
        visaImmigration[currentFamilyMemberIndex] || visaImmigration[0];
      return member?.passportFullName || member?.fullName || "";
    }
    return "";
  };

  const getSteps = useCallback((): Step[] => {
    if (isExpat) {
      return [
        { id: "personal", label: "Personal Info", icon: <User size={20} /> },
        {
          id: "employment",
          label: "Employment",
          icon: <Briefcase size={20} />,
        },
        { id: "visa", label: "Visa Information", icon: <Globe size={20} /> },
        {
          id: "compensation",
          label: "Compensation",
          icon: <DollarSign size={20} />,
        },
        { id: "documents", label: "Documents", icon: <FileText size={20} /> },
        // Skills & Education is filled by the candidate after the General
        // Contract is issued for expatriate employees.
        { id: "health", label: "Health", icon: <Heart size={20} /> },
      ];
    }
    return [
      { id: "personal", label: "Personal Info", icon: <User size={20} /> },
      { id: "employment", label: "Employment", icon: <Briefcase size={20} /> },
      {
        id: "compensation",
        label: "Compensation",
        icon: <DollarSign size={20} />,
      },
      { id: "documents", label: "Documents", icon: <FileText size={20} /> },
    ];
  }, [employeeType]);

  const STEPS = useMemo(() => getSteps(), [getSteps]);

  // Helper to check if a step has ANY empty fields (for purple color)
  const isStepPartiallyFilled = (stepId: string, data: any): boolean => {
    const isEmpty = (val: any) => {
      if (val === undefined || val === null) return true;
      if (typeof val === "string") return val.trim() === "";
      if (Array.isArray(val)) return val.length === 0;
      if (typeof val === "object") return Object.keys(val).length === 0;
      return false;
    };

    let missingFields: string[] = [];

    switch (stepId) {
      case "personal": {
        const fields = [
          "fullName",
          "nameWithInitials",
          "calledName",
          "email",
          "phoneNumber",
          "nicOrPassport",
          "dateOfBirth",
          "gender",
          "maritalStatus",
          "placeOfBirth",
          "countryOfResidence",
          "nationality",
          "religion",
          "permanentAddress",
          "residentialAddress",
        ];
        missingFields = fields.filter((f) => {
          if (f === "permanentAddress" || f === "residentialAddress") {
            return !isAddressComplete(
              typeof data[f as keyof typeof data] === "string"
                ? (data[f as keyof typeof data] as string)
                : "",
            );
          }
          return isEmpty(data[f as keyof typeof data]);
        });

        // Special case for other religion
        if (data.religion === "OTHER" && isEmpty(data.otherReligion)) {
          missingFields.push("otherReligion");
        }

        break;
      }
      case "employment": {
        const fields = [
          "divisionCode",
          "subdivisionCode",
          "departmentId",
          "designationId",
          "grade",
          "employmentType",
          "commencementDate",
          "shiftTime",
          "workLocation",
        ];
        missingFields = fields.filter((f) =>
          isEmpty(data[f as keyof typeof data]),
        );
        break;
      }
      case "compensation": {
        // Bank details are collected from the candidate after the General
        // Contract is issued for expatriate employees, not by Division ER.
        const fields =
          data.employeeType === "Expat"
            ? ["basicSalary"]
            : [
                "basicSalary",
                "bankName",
                "bankAccountNumber",
                "bankAccountName",
                "bankBranch",
                "swiftCode",
              ];
        missingFields = fields.filter((f) =>
          isEmpty(data[f as keyof typeof data]),
        );
        break;
      }
      case "documents": {
        const requiredDocs = getAllRequiredDocuments(
          data.employeeType,
          data.visaImmigration,
          data.nicPassportSelection || "",
        );
        const uploadedTypes = new Set(
          data.documents?.map((d: Document) => d.documentType) || [],
        );

        // PROFILE_PHOTO is handled via separate state, not in documents array
        if (profilePhotoFile) {
          uploadedTypes.add("PROFILE_PHOTO");
        }

        // Handle police clearance waivers
        Object.entries(policeClearanceWaived).forEach(([relation, waived]) => {
          if (waived) {
            if (relation === RelationWithCandidate.SELF)
              uploadedTypes.add("POLICE_CLEARANCE");
            if (relation === RelationWithCandidate.SPOUSE)
              uploadedTypes.add("POLICE_CLEARANCE_SPOUSE");
            if (relation === RelationWithCandidate.CHILDREN)
              uploadedTypes.add("POLICE_CLEARANCE_CHILD");
            if (relation === RelationWithCandidate.DEPENDENT)
              uploadedTypes.add("POLICE_CLEARANCE_DEPENDENT");
          }
        });

        missingFields = requiredDocs
          .filter((rd: any) => !uploadedTypes.has(rd.type))
          .map((rd: any) => rd.type);
        break;
      }
      case "health": {
        if (isEmpty(data.physicalDisability))
          missingFields.push("physicalDisability");
        if (isEmpty(data.majorIllnesses)) missingFields.push("majorIllnesses");
        break;
      }
      case "visa": {
        if (data.employeeType !== "Expat") break;
        if (isEmpty(data.visaImmigration)) {
          missingFields.push("visaImmigration");
        } else {
          const main = data.visaImmigration[0];
          const fields = [
            "passportNumber",
            "passportDateExpiry",
            "entryType",
            "arrivalDateToSriLanka",
          ];
          fields.forEach((f) => {
            if (isEmpty(main[f])) missingFields.push(`visa.${f}`);
          });
        }
        break;
      }
    }

    if (missingFields.length > 0) {
      return true;
    }
    return false;
  };

  // Update partially filled steps whenever form data or critical state changes
  useEffect(() => {
    const partials = STEPS.filter((step: Step) =>
      isStepPartiallyFilled(step.id, formData),
    ).map((s: Step) => s.id);

    setPartiallyFilledSteps((prev) => {
      const isSame =
        prev.length === partials.length &&
        prev.every((val, index) => val === partials[index]);
      if (isSame) return prev;
      return partials;
    });
  }, [formData, STEPS, profilePhotoFile, policeClearanceWaived]);

  const currentStepIndex = STEPS.findIndex(
    (step: Step) => step.id === currentStep,
  );

  // Updated validation to check all required documents - Only enforce police clearance for Expat
  const checkAllRequiredUploaded = (): boolean => {
    const currentRelation = getCurrentFamilyMemberRelation();

    // Check if current relation is SELF and has profile photo
    const hasProfilePhoto = !!profilePhotoFile || profilePhotoOnDraft;

    // Check police clearance requirement - either uploaded OR waived (only for Expat)
    if (isExpat) {
      const hasPoliceClearance = documents.some(
        (doc) => doc.documentType === "POLICE_CLEARANCE",
      );

      // Police clearance is required for all relations for Expat employees
      if (!hasPoliceClearance && !policeClearanceWaived[currentRelation]) {
        return false;
      }
    }

    // ========== SELF VALIDATION ==========
    if (currentRelation === RelationWithCandidate.SELF) {
      // Profile photo is ALWAYS required for SELF (both Local and Expat)
      if (!hasProfilePhoto) {
        return false;
      }

      if (isExpat) {
        // SELF (Expat): Passport, Passport Pages are REQUIRED
        const hasPassport = documents.some(
          (doc) => doc.documentType === "PASSPORT",
        );
        const hasPassportPages = documents.some(
          (doc) => doc.documentType === "PASSPORT_PAGES",
        );
        if (!hasPassport) {
          return false;
        }
        if (!hasPassportPages) {
          return false;
        }

        return true;
      } else {
        // SELF (Local): Profile photo (required), NIC/Passport (required), CV (required)
        const selectedDocType =
          nicPassportSelection === "nic" ? "NIC" : "PASSPORT";
        const hasSelectedDoc = documents.some(
          (doc) => doc.documentType === selectedDocType,
        );
        const hasCV = documents.some((doc) => doc.documentType === "CV");


        return hasProfilePhoto && hasSelectedDoc && hasCV;
      }
    }

    // ========== SPOUSE VALIDATION ==========
    if (currentRelation === RelationWithCandidate.SPOUSE) {
      if (isExpat) {
        // SPOUSE (Expat): Marriage Certificate, Passport Wife, Passport Wife Pages are REQUIRED
        const hasMarriageCert = documents.some(
          (doc) => doc.documentType === "MARRIAGE_CERTIFICATE",
        );
        const hasPassportSpouse = documents.some(
          (doc) => doc.documentType === "PASSPORT_SPOUSE",
        );
        const hasPassportSpousePages = documents.some(
          (doc) => doc.documentType === "PASSPORT_SPOUSE_PAGES",
        );

        if (!hasMarriageCert) {
          return false;
        }
        if (!hasPassportSpouse) {
          return false;
        }
        if (!hasPassportSpousePages) {
          return false;
        }

        return true;
      } else {
        // SPOUSE (Local): Marriage Certificate, Passport Wife are REQUIRED
        const hasMarriageCert = documents.some(
          (doc) => doc.documentType === "MARRIAGE_CERTIFICATE",
        );
        const hasPassportSpouse = documents.some(
          (doc) => doc.documentType === "PASSPORT_SPOUSE",
        );

        return hasMarriageCert && hasPassportSpouse;
      }
    }

    // ========== CHILDREN VALIDATION ==========
    if (currentRelation === RelationWithCandidate.CHILDREN) {
      if (isExpat) {
        // CHILDREN (Expat): Birth Certificate, Passport Child, Passport Child Pages are REQUIRED
        const hasBirthCert = documents.some(
          (doc) => doc.documentType === "BIRTH_CERTIFICATE",
        );
        const hasPassportChild = documents.some(
          (doc) => doc.documentType === "PASSPORT_CHILD",
        );
        const hasPassportChildPages = documents.some(
          (doc) => doc.documentType === "PASSPORT_CHILD_PAGES",
        );

        if (!hasBirthCert) {
          return false;
        }
        if (!hasPassportChild) {
          return false;
        }
        if (!hasPassportChildPages) {
          return false;
        }

        return true;
      } else {
        // CHILDREN (Local): Birth Certificate, Passport Child are REQUIRED
        const hasBirthCert = documents.some(
          (doc) => doc.documentType === "BIRTH_CERTIFICATE",
        );
        const hasPassportChild = documents.some(
          (doc) => doc.documentType === "PASSPORT_CHILD",
        );

        return hasBirthCert && hasPassportChild;
      }
    }

    // ========== DEPENDENT VALIDATION ==========
    if (currentRelation === RelationWithCandidate.DEPENDENT) {
      if (isExpat) {
        // DEPENDENT (Expat): Affidavit, Passport Dependent, Passport Dependent Pages are REQUIRED
        const hasAffidavit = documents.some(
          (doc) => doc.documentType === "AFFIDAVIT",
        );
        const hasPassportDependent = documents.some(
          (doc) => doc.documentType === "PASSPORT_DEPENDENT",
        );
        const hasPassportDependentPages = documents.some(
          (doc) => doc.documentType === "PASSPORT_DEPENDENT_PAGES",
        );

        if (!hasAffidavit) {
          return false;
        }
        if (!hasPassportDependent) {
          return false;
        }
        if (!hasPassportDependentPages) {
          return false;
        }

        return true;
      } else {
        // DEPENDENT (Local): Affidavit, Passport Dependent are REQUIRED
        const hasAffidavit = documents.some(
          (doc) => doc.documentType === "AFFIDAVIT",
        );
        const hasPassportDependent = documents.some(
          (doc) => doc.documentType === "PASSPORT_DEPENDENT",
        );

        return hasAffidavit && hasPassportDependent;
      }
    }

    return false;
  };

  const allRequiredUploaded = checkAllRequiredUploaded();

  const handleStepClick = (stepId: string) => {
    const clickedStepIndex = STEPS.findIndex(
      (step: Step) => step.id === stepId,
    );
    const currentStepIndex = STEPS.findIndex(
      (step: Step) => step.id === currentStep,
    );

    const isStepClickable =
      completedSteps.includes(stepId) ||
      clickedStepIndex === 0 ||
      (clickedStepIndex > 0 &&
        completedSteps.includes(STEPS[clickedStepIndex - 1].id));

    if (isStepClickable && stepId !== currentStep) {
      setCurrentStep(stepId);
      window.scrollTo({ top: 0, behavior: "smooth" });

      if (clickedStepIndex < currentStepIndex) {
        toast.success(`Navigated back to ${STEPS[clickedStepIndex].label}`);
      } else if (clickedStepIndex > currentStepIndex) {
        toast.success(`Skipped ahead to ${STEPS[clickedStepIndex].label}`);
      }
    } else if (!isStepClickable && clickedStepIndex > 0) {
      const previousStep = STEPS[clickedStepIndex - 1];
      toast.error(`Please complete "${previousStep.label}" first`);
    }
  };

  useEffect(() => {
    const fetchMe = async () => {
      try {
        const meRes = await fetchAuthMe();
        if (!meRes?.success) {
          toast.error("Failed to fetch user profile");
          return;
        }
        setAuthFromMe(meRes.data);
      } catch (error) {
        toast.error("Something went wrong while fetching profile");
        console.error(error);
      }
    };
    fetchMe();
  }, [setAuthFromMe]);

  useEffect(() => {
    const currentEmployeeType = watch("employeeType");
    const currentDocuments = watch("documents") || [];

    if (currentDocuments.length > 0) {
      setValue("documents", []);
      toast.success(
        `Switched to ${currentEmployeeType} employee. Please re-upload documents.`,
        {
          duration: 5000,
        },
      );
    }
  }, [watch, setValue]);

  // Update handleNext validation for documents step - Only enforce police clearance for Expat
  const handleNext = async (e?: React.MouseEvent) => {
    e?.preventDefault();

    const formData = watch();
    let validationResult;

    // Check not joined when leaving the personal info step
    if (currentStep === "personal") {
      // Don't allow proceeding if not joined is blocked
      if (isCoolingPeriodBlocked) {
        const blockedUntil = coolingPeriodRecord?.blockedUntil
          ? new Date(coolingPeriodRecord.blockedUntil).toLocaleDateString(
            "en-GB",
            {
              day: "2-digit",
              month: "short",
              year: "numeric",
            },
          )
          : "a future date";
        toast.error(
          `This candidate is in a not joined until ${blockedUntil}. Reason: ${coolingPeriodRecord?.blockedReason ?? "Not specified"}.`,
          { duration: 6000 },
        );
        return;
      }

      // If not already blocked, do a fresh check (skip if no identifiers yet — validateStep will catch missing fields)
      if (formData.email || formData.phoneNumber || formData.nicOrPassport)
        try {
          setIsCheckingCoolingPeriod(true);
          const coolingCheck = await checkCoolingPeriod({
            email: formData.email,
            phoneNumber: formData.phoneNumber,
            nicOrPassport: formData.nicOrPassport,
          });

          if (coolingCheck.data.isBlocked) {
            const record = coolingCheck.data.record;
            const blockedUntil = record?.blockedUntil
              ? new Date(record.blockedUntil).toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })
              : "a future date";
            toast.error(
              `This candidate is in a not joined until ${blockedUntil}. Reason: ${record?.blockedReason ?? "Not specified"}.`,
              { duration: 6000 },
            );
            setIsCheckingCoolingPeriod(false);
            return;
          }
        } catch (error: any) {
          const errorMessage =
            error?.response?.data?.message ||
            "Failed to verify not joined status. Please try again.";
          toast.error(errorMessage);
          setIsCheckingCoolingPeriod(false);
          return;
        } finally {
          setIsCheckingCoolingPeriod(false);
        }
    }

    if (currentStep === "visa") {
      // Get validation result
      validationResult = validateStep(currentStep, {}, visaImmigration);

      // Define optional fields that should not block navigation
      const optionalFields = [
        "Main Applicant: Departure Country",
        "Main Applicant: Arrival Date to Sri Lanka",
        "Main Applicant: Passport Comments",
        "Main Applicant: Identification Marks",
        "Arrival Date to Sri Lanka",
        "Passport Comments",
        "Identification Marks",
      ];

      // If validation failed, check if it's only due to optional fields
      if (
        !validationResult.isValid &&
        validationResult.missingFields.length > 0
      ) {
        // Filter out optional fields from missing fields
        const requiredMissingFields = validationResult.missingFields.filter(
          (field) =>
            !optionalFields.some((opt) =>
              field.toLowerCase().includes(opt.toLowerCase()),
            ),
        );

        // If there are still required fields missing, show error
        if (requiredMissingFields.length > 0) {
          const missingList = requiredMissingFields.slice(0, 3).join(", ");
          const moreCount =
            requiredMissingFields.length > 3
              ? ` and ${requiredMissingFields.length - 3} more`
              : "";
          toast.error(`Please fill: ${missingList}${moreCount}`);
          return;
        }

        // If only optional fields are missing, consider validation passed
        validationResult.isValid = true;
      }

      if (!validationResult.isValid) {
        if (validationResult.missingFields.length > 0) {
          const missingList = validationResult.missingFields
            .slice(0, 3)
            .join(", ");
          const moreCount =
            validationResult.missingFields.length > 3
              ? ` and ${validationResult.missingFields.length - 3} more`
              : "";
          toast.error(`Please fill: ${missingList}${moreCount}`);
        }
        return;
      }
    } else if (currentStep === "documents") {
      const documentsArray = Array.isArray(documents) ? documents : [];
      const allMissingFields: string[] = [];

      // Get all unique relations from visaImmigration
      // If no family members, just validate SELF
      const relationsToValidate =
        visaImmigration.length > 0
          ? visaImmigration.map((member) => member.relationWithCandidate)
          : [RelationWithCandidate.SELF];

      // Remove duplicates in case there are multiple members with same relation
      const uniqueRelations = [...new Set(relationsToValidate)];

      // Validate each unique relation
      for (const relation of uniqueRelations) {
        const relationValidation = validateStep(
          currentStep,
          {},
          undefined,
          documentsArray,
          employeeType,
          relation, // Pass the relation to validate
        );

        if (!relationValidation.isValid) {
          allMissingFields.push(...relationValidation.missingFields);
        }
      }

      // Special validation for SELF's profile photo (not in validateDocumentsStep)
      if (uniqueRelations.includes(RelationWithCandidate.SELF)) {
        const profilePhotoValidation = validateProfilePhoto(profilePhotoFile);
        if (!profilePhotoValidation.isValid) {
          allMissingFields.push("Self: Profile Photo is required");
        }
      }

      // ENFORCE POLICE CLEARANCE REQUIREMENT ONLY FOR EXPAT EMPLOYEES
      if (employeeType === "Expat") {
        const currentRelation = getCurrentFamilyMemberRelation();
        const hasPoliceClearance = documentsArray.some(
          (doc) => doc.documentType === "POLICE_CLEARANCE",
        );

        // Check if police clearance is in the required documents list for current relation
        const allRequiredDocs = getAllRequiredDocuments(
          employeeType,
          visaImmigration,
          watch("nicPassportSelection"),
        );

        const policeClearanceRequired = allRequiredDocs.some(
          (doc) => doc.type === "POLICE_CLEARANCE" && doc.required,
        );

        // Since police clearance is marked as optional in getRequiredDocuments, but we want to enforce it for Expat,
        // we'll check for it regardless of the 'required' flag
        if (!hasPoliceClearance && !policeClearanceWaived[currentRelation]) {
          allMissingFields.push(
            `${getRelationDisplayName(currentRelation)}: Attested Police Clearance is required. Please either upload the document or check the waiver box to proceed.`,
          );
        }
      }

      // If any missing fields found, show error and block navigation
      if (allMissingFields.length > 0) {
        const missingList = allMissingFields.slice(0, 3).join(", ");
        const moreCount =
          allMissingFields.length > 3
            ? ` and ${allMissingFields.length - 3} more`
            : "";

        // Show a more specific toast message for police clearance
        if (
          allMissingFields.some((field) => field.includes("Police Clearance"))
        ) {
          toast.error(
            "Attested Police Clearance is required. Please either upload the document or check the waiver box to proceed.",
          );
        } else {
          toast.error(`Missing documents: ${missingList}${moreCount}`);
        }
        return;
      }
    } else if (currentStep === "employment") {
      const personalReferences = !isExpat ? watch("personalReferences") || [] : undefined;
      const emergencyContacts = !isExpat ? watch("emergencyContacts") || [] : undefined;
      const previousEmployments = !isExpat ? watch("previousEmployments") || [] : undefined;

      validationResult = validateStep(
        currentStep,
        formData,
        undefined,
        undefined,
        employeeType,
        undefined,
        personalReferences,
        emergencyContacts,
        previousEmployments,
      );

      if (!validationResult.isValid) {
        if (validationResult.missingFields.length > 0) {
          const missingList = validationResult.missingFields
            .slice(0, 3)
            .join(", ");
          const moreCount =
            validationResult.missingFields.length > 3
              ? ` and ${validationResult.missingFields.length - 3} more`
              : "";
          toast.error(`Please fill: ${missingList}${moreCount}`);
        }
        return;
      }
    } else {
      validationResult = validateStep(currentStep, formData);

      if (!validationResult.isValid) {
        if (validationResult.missingFields.length > 0) {
          const missingList = validationResult.missingFields
            .slice(0, 3)
            .join(", ");
          const moreCount =
            validationResult.missingFields.length > 3
              ? ` and ${validationResult.missingFields.length - 3} more`
              : "";
          toast.error(`Please fill: ${missingList}${moreCount}`);
        }
        return;
      }
    }

    // When leaving the personal info step, run async checks
    if (currentStep === "personal") {
      if (formData.email || formData.phoneNumber || formData.nicOrPassport)
        try {
          const coolingCheck = await checkCoolingPeriod({
            email: formData.email,
            phoneNumber: formData.phoneNumber,
            nicOrPassport: formData.nicOrPassport,
          });

          if (coolingCheck.data.isBlocked) {
            const record = coolingCheck.data.record;
            const blockedUntil = record?.blockedUntil
              ? new Date(record.blockedUntil).toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })
              : "a future date";
            toast.error(
              `This candidate is in a not joined until ${blockedUntil}. Reason: ${record?.blockedReason ?? "Not specified"}.`,
              { duration: 6000 },
            );
            return;
          }
        } catch {
          toast.error("Failed to verify not joined status. Please try again.");
          return;
        }

      try {
        const existingCheck = await checkExistingRecord({
          email: formData.email,
          contactNumber: formData.phoneNumber,
          nicOrPassport: formData.nicOrPassport,
          tinNumber: formData.tinNumber || undefined,
        });

        if (existingCheck.data.exists) {
          if (existingCheck.data.source === "employee") {
            if (existingCheck.data.isActiveStaff) {
              toast.error(
                "Current staff member actively employed in the company.",
                { duration: 7000 },
              );
              return;
            }
            // Existing resigned employee — may be rejoining. Show warning but allow to proceed.
            const name = existingCheck.data.fullName
              ? ` (${existingCheck.data.fullName})`
              : "";
            toast(
              `An existing employee record${name} was found. If this is a rejoin, continue — you will be prompted to confirm at submission.`,
              {
                duration: 8000,
                icon: "⚠️",
              },
            );
            // Do NOT return — allow proceeding to next step
          } else {
            // Existing candidate — hard block
            // const name = existingCheck.data.fullName
            //   ? ` — ${existingCheck.data.fullName}`
            //   : "";
            // const field = existingCheck.data.matchedField ?? "record";
            toast.error(
              "This candidate is already in the onboarding process with another division.",
              { duration: 7000 },
            );
            return;
          }
        }
      } catch {
        toast.error("Failed to verify existing records. Please try again.");
        return;
      }
    }

    if (!completedSteps.includes(currentStep)) {
      setCompletedSteps([...completedSteps, currentStep]);
    }

    if (currentStepIndex < STEPS.length - 1) {
      const nextStep = STEPS[currentStepIndex + 1].id;
      setCurrentStep(nextStep);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handlePrevious = () => {
    if (currentStepIndex > 0) {
      const prevStep = STEPS[currentStepIndex - 1].id;
      setCurrentStep(prevStep);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Update the function to extract entryType and remove it from visaImmigration items
  const prepareVisaImmigrationForApi = (
    visaData: VisaImmigrationItem[],
    candidateInfo?: { dateOfBirth?: string; gender?: string },
  ): {
    entryType: string | null;
    visaImmigration: any[];
  } => {
    if (!visaData || !Array.isArray(visaData) || visaData.length === 0) {
      return { entryType: null, visaImmigration: [] };
    }

    const selfEntry = visaData.find(
      (item) => item.relationWithCandidate === RelationWithCandidate.SELF,
    );
    const entryType = selfEntry?.entryType || null;

    const processedVisaImmigration = visaData.map((item) => {
      // Normalize gender to backend enum (MALE|FEMALE|OTHER); for SELF fallback to candidate
      let rawGender = (item as any).gender ?? "";
      if (
        item.relationWithCandidate === RelationWithCandidate.SELF &&
        candidateInfo?.gender &&
        !rawGender
      ) {
        rawGender = candidateInfo.gender;
      }
      const gender =
        typeof rawGender === "string" && rawGender.length > 0
          ? rawGender.toUpperCase().trim()
          : "";
      const validGender =
        gender === "MALE" || gender === "FEMALE" || gender === "OTHER"
          ? gender
          : gender === "F"
            ? "FEMALE"
            : gender === "M"
              ? "MALE"
              : "";

      // Normalize dateOfBirth to YYYY-MM-DD string (backend required); for SELF fallback to candidate
      let dobRaw = (item as any).dateOfBirth;
      if (
        item.relationWithCandidate === RelationWithCandidate.SELF &&
        candidateInfo?.dateOfBirth &&
        (dobRaw === undefined || dobRaw === null || dobRaw === "")
      ) {
        dobRaw = candidateInfo.dateOfBirth;
      }
      let dateOfBirth = "";
      if (typeof dobRaw === "string" && dobRaw.length > 0) {
        dateOfBirth = dobRaw.includes("T")
          ? dobRaw.split("T")[0]
          : dobRaw.slice(0, 10);
      } else if (dobRaw instanceof Date && !isNaN(dobRaw.getTime())) {
        dateOfBirth = toLocalDateString(dobRaw);
      }

      const baseData: any = {
        relationWithCandidate:
          item.relationWithCandidate || RelationWithCandidate.SELF,
        gender: validGender,
        dateOfBirth: dateOfBirth || undefined,
        passportNumber: item.passportNumber || "",
        passportPlaceIssued: item.passportPlaceIssued || "",
        passportDateIssued: item.passportDateIssued || "",
        passportDateExpiry: item.passportDateExpiry || "",
        passportNationality: item.passportNationality || "",
        passportFullName: item.passportFullName || "",
        passportComments: item.passportComments || "",
        naturalizationDate: item.naturalizationDate || null,
        naturalizationPlace: item.naturalizationPlace || null,
        formerNationality: item.formerNationality || null,
        applicantHeight: item.applicantHeight || null,
        departureCountry: item.departureCountry || null,
        embassyId: item.embassyId || null,
        identificationMarks: item.identificationMarks || null,
        healthCheckAppointment: item.healthCheckAppointment || null,
        healthCheckResultStatus: item.healthCheckResultStatus || null,
        residenceVisaApplicationType: item.residenceVisaApplicationType || null,
        residenceVisaIssuedDate: item.residenceVisaIssuedDate || null,
        residenceVisaValidityPeriod: item.residenceVisaValidityPeriod || null,
        residenceVisaExpiryDate: item.residenceVisaExpiryDate || null,
        residenceVisaNumber: item.residenceVisaNumber || null,
        previousPassports: item.previousPassports || [],
        previousResidenceVisas: item.previousResidenceVisas || [],
        employmentVisaReferences: item.employmentVisaReferences || [],
      };

      switch (item.entryType) {
        case "LE":
          if (item.landingEndorsementType)
            baseData.landingEndorsementType = item.landingEndorsementType;
          if (item.landingEndorsementIssuedDate)
            baseData.landingEndorsementIssuedDate =
              item.landingEndorsementIssuedDate;
          if (item.landingEndorsementReissuedDate)
            baseData.landingEndorsementReissuedDate =
              item.landingEndorsementReissuedDate;
          break;

        case "ENTRY_VISA":
          if (item.entryVisaIssuedDate)
            baseData.entryVisaIssuedDate = item.entryVisaIssuedDate;
          if (item.entryVisaReissuedDate)
            baseData.entryVisaReissuedDate = item.entryVisaReissuedDate;
          break;

        case "POEA":
          if (item.poeaClearanceDate)
            baseData.poeaClearanceDate = item.poeaClearanceDate;
          if (item.arrivalDateToSriLanka)
            baseData.arrivalDateToSriLanka = item.arrivalDateToSriLanka;
          break;

        default:
          break;
      }

      Object.keys(baseData).forEach((key) => {
        const value = baseData[key];

        if (value === null || value === "" || value === undefined) {
          delete baseData[key];
        } else if (Array.isArray(value) && value.length === 0) {
          delete baseData[key];
        }
      });

      return baseData;
    });

    const filteredVisaImmigration = processedVisaImmigration.filter((item) => {
      const keys = Object.keys(item);
      return (
        keys.length > 1 ||
        (keys.length === 1 && keys[0] !== "relationWithCandidate")
      );
    });

    return {
      entryType,
      visaImmigration:
        filteredVisaImmigration.length > 0 ? filteredVisaImmigration : [],
    };
  };

  const deepCleanPayload = (value: any): any => {
    // Remove null / undefined / empty string
    if (value === null || value === undefined) return undefined;
    if (typeof value === "string" && value.trim() === "") return undefined;

    // Handle arrays
    if (Array.isArray(value)) {
      const cleanedArray = value
        .map((item) => deepCleanPayload(item))
        .filter((item) => item !== undefined);

      return cleanedArray.length > 0 ? cleanedArray : undefined;
    }

    // Handle objects
    if (typeof value === "object") {
      const cleanedObject: any = {};

      Object.entries(value).forEach(([key, val]) => {
        const cleanedVal = deepCleanPayload(val);
        if (cleanedVal !== undefined) {
          cleanedObject[key] = cleanedVal;
        }
      });

      return Object.keys(cleanedObject).length > 0 ? cleanedObject : undefined;
    }

    return value;
  };

  // Update the onSubmit function - with EXACT backend field names
  const onSubmit = async (data: EmployeeOnboardingFormExtended) => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      // Create FormData
      const formData = new FormData();

      // 1. Prepare JSON payload WITHOUT documents array
      const jsonPayload: any = {
        ...data,
        physicalDisability: data.physicalDisability || "N/A",
        majorIllnesses: data.majorIllnesses || "N/A",
        tbHivAcknowledged: true,
        contactNumber: data.phoneNumber,
        isExpat: data.employeeType === "Expat",
        gender: data.gender as "MALE" | "FEMALE" | string,
        maritalStatus: data.maritalStatus as string,
        permanentAddress: normalizeAddressValue(data.permanentAddress),
        residentialAddress: normalizeAddressValue(data.residentialAddress),
        // Backend expects accountHolderName; form uses bankAccountName
        accountHolderName:
          data.bankAccountName ?? (data as any).accountHolderName ?? "",
      };

      // Transform flat allowanceTypes + allowanceAmounts → allowances array
      const allowanceTypesMap = (data as any).allowanceTypes || {};
      const allowanceAmountsMap = (data as any).allowanceAmounts || {};
      const allowances = Object.entries(allowanceTypesMap)
        .filter(
          ([type, enabled]) => enabled && allowanceAmountsMap[type as string],
        )
        .map(([type]) => ({
          allowanceType: type,
          amount: String(allowanceAmountsMap[type]),
          currencyType: data.currencyType || "USD",
        }));
      if (allowances.length > 0) {
        jsonPayload.allowances = allowances;
      }

      // Transform variableAmounts → variablePays array
      const variableAmountsMap = (data as any).variableAmounts || {};
      const variablePays = Object.entries(variableAmountsMap)
        .filter(([, amount]) => amount && String(amount).trim() !== "")
        .map(([type, amount]) => ({
          variableType: type,
          amount: String(amount),
          currencyType: data.currencyType || "USD",
        }));
      if (variablePays.length > 0) {
        jsonPayload.variablePays = variablePays;
      }

      // Remove flat form-only fields — backend doesn't expect these
      delete jsonPayload.allowanceTypes;
      delete jsonPayload.allowanceAmounts;
      delete jsonPayload.variableAmounts;
      delete jsonPayload.variableTypes;
      delete jsonPayload.allowance; // old deprecated field
      delete jsonPayload.epfEtfDeduction;

      // Add visa immigration data if applicable
      if (
        isExpat &&
        data.visaImmigration &&
        Array.isArray(data.visaImmigration)
      ) {
        const rawDob = data.dateOfBirth;
        const candidateDob =
          typeof rawDob === "string" && rawDob.length >= 10
            ? rawDob.slice(0, 10)
            : rawDob && typeof rawDob === "object" && "toISOString" in rawDob
              ? toLocalDateString(rawDob as Date)
              : undefined;
        const candidateGender = data.gender
          ? String(data.gender).toUpperCase().trim()
          : undefined;
        const { entryType, visaImmigration } = prepareVisaImmigrationForApi(
          data.visaImmigration,
          { dateOfBirth: candidateDob, gender: candidateGender },
        );

        if (entryType) {
          jsonPayload.entryType = entryType as EntryTypeEnum | string;
        }

        if (visaImmigration.length > 0) {
          const fullNameTrimmed = data.fullName?.trim() ?? "";
          const normalizedVisa = visaImmigration.map((vi: any) =>
            vi.relationWithCandidate === RelationWithCandidate.SELF &&
              fullNameTrimmed
              ? { ...vi, passportFullName: fullNameTrimmed }
              : vi,
          );
          jsonPayload.visaImmigration = normalizedVisa;
        }
      }

      // Remove ALL file-related properties
      delete jsonPayload.fileData;
      delete jsonPayload.fileObject;
      delete jsonPayload.fileUrl;
      delete jsonPayload.documents;

      // Ensure dates are in YYYY-MM-DD format
      if (jsonPayload.contractEndDate) {
        const d = new Date(jsonPayload.contractEndDate);
        if (!isNaN(d.getTime())) {
          jsonPayload.contractEndDate = d.toISOString().split("T")[0];
        }
      }
      if (jsonPayload.commencementDate) {
        const d = new Date(jsonPayload.commencementDate);
        if (!isNaN(d.getTime())) {
          jsonPayload.commencementDate = d.toISOString().split("T")[0];
        }
      }

      if (draftId) {
        jsonPayload.draftId = draftId;
      }

      // Clean up empty arrays from the entire payload
      const cleanedPayload = deepCleanPayload(jsonPayload);

      // 2. Add JSON string to FormData as "data" field
      formData.append("data", JSON.stringify(cleanedPayload));

      // 3. Create ordered array of files
      const orderedFiles: { file: File; backendField: string }[] = [];

      // Map document types to backend field names - EXACT MATCH to backend expectations
      const documentTypeToFieldMap: Record<string, string> = {
        // Self documents
        PROFILE_PHOTO: "PROFILE-PHOTO",
        PASSPORT: "PASSPORT",
        PASSPORT_PAGES: "PASSPORT-PAGES",
        BIO_DATA: "BIO-DATA",
        POLICE_CLEARANCE: "POL-CLEAR",
        NIC: "NIC",
        CV: "CV",
        SERVICE_LETTER: "SERVICE-LETTER",
        BANK_STATEMENT: "BS",
        BANK_PASSBOOK: "BP",

        // Spouse documents
        MARRIAGE_CERTIFICATE: "MARRIAGE-CERT",
        PASSPORT_SPOUSE: "PASSPORT-SPOUSE",
        PASSPORT_SPOUSE_PAGES: "PASSPORT-SPOUSE-PAGES",
        POLICE_CLEARANCE_SPOUSE: "POL-CLEAR-SPOUSE",

        // Child documents
        BIRTH_CERTIFICATE: "BIRTH-CERT",
        PASSPORT_CHILD: "PASSPORT-CHILD",
        PASSPORT_CHILD_PAGES: "PASSPORT-CHILD-PAGES",
        POLICE_CLEARANCE_CHILD: "POL-CLEAR-CHILD",

        // Dependent documents
        AFFIDAVIT: "AFFIDAVIT",
        PASSPORT_DEPENDENT: "PASSPORT-DEP",
        PASSPORT_DEPENDENT_PAGES: "PASSPORT-DEP-PAGES",
        POLICE_CLEARANCE_DEPENDENT: "POL-CLEAR-DEP",

        // Health certificates
        TB_CERTIFICATE: "TB-CERT",
        HIV_CERTIFICATE: "HIV-CERT",

        // Other
        OTHER_DOCUMENT: "OD",
      };

      // Create a tracking object to count how many of each file type we've added
      const fileCounts: Record<string, number> = {
        "PROFILE-PHOTO": 0,
        PASSPORT: 0,
        "PASSPORT-PAGES": 0,
        "BIO-DATA": 0,
        "POL-CLEAR": 0,
        NIC: 0,
        CV: 0,
        "SERVICE-LETTER": 0,
        BS: 0,
        BP: 0,
        "MARRIAGE-CERT": 0,
        "PASSPORT-SPOUSE": 0,
        "PASSPORT-SPOUSE-PAGES": 0,
        "POL-CLEAR-SPOUSE": 0,
        "BIRTH-CERT": 0,
        "PASSPORT-CHILD": 0,
        "PASSPORT-CHILD-PAGES": 0,
        "POL-CLEAR-CHILD": 0,
        AFFIDAVIT: 0,
        "PASSPORT-DEP": 0,
        "PASSPORT-DEP-PAGES": 0,
        "POL-CLEAR-DEP": 0,
        "TB-CERT": 0,
        "HIV-CERT": 0,
        OD: 0,
      };

      // Add profile photo if exists (only for SELF)
      if (
        profilePhotoFile &&
        !profilePhotoOnDraft &&
        getCurrentFamilyMemberRelation() === RelationWithCandidate.SELF
      ) {
        orderedFiles.push({
          file: profilePhotoFile,
          backendField: "PROFILE-PHOTO",
        });
        fileCounts["PROFILE-PHOTO"]++;
      }

      // Add TB & HIV certificates if uploaded
      if (tbCertFile) {
        orderedFiles.push({ file: tbCertFile, backendField: "TB-CERT" });
        fileCounts["TB-CERT"]++;
      }
      if (hivCertFile) {
        orderedFiles.push({ file: hivCertFile, backendField: "HIV-CERT" });
        fileCounts["HIV-CERT"]++;
      }

      // Process documents in order
      data.documents.forEach((doc) => {
        if (!doc.fileObject) return;

        const backendField = documentTypeToFieldMap[doc.documentType];
        if (!backendField) return;

        // Check limits
        if (backendField === "POL-CLEAR" && fileCounts[backendField] >= 4) {
          return;
        }

        if (backendField === "OD" && fileCounts[backendField] >= 5) {
          return;
        }

        if (
          backendField !== "POL-CLEAR" &&
          backendField !== "OD" &&
          fileCounts[backendField] >= 1
        ) {
          return;
        }

        // For OD: rename file using the custom document name so backend stores it
        let fileToUpload = doc.fileObject;
        if (backendField === "OD" && doc.notes && doc.notes !== doc.fileName) {
          const ext = doc.fileName.includes(".")
            ? "." + doc.fileName.split(".").pop()
            : ".pdf";
          fileToUpload = new File([doc.fileObject], doc.notes.replace(/[\\/]+/g, "-") + ext, {
            type: doc.fileObject.type,
          });
        }

        // Add to ordered files
        orderedFiles.push({
          file: fileToUpload,
          backendField,
        });

        // Update count
        fileCounts[backendField]++;
      });

      // 4. Append files to FormData
      orderedFiles.forEach((item) => {
        formData.append(item.backendField, item.file);
      });

      // 5. SINGLE CONSOLE LOG - Show final payload structure

      // 6. Send to backend
      const res = await candidateOnboarding(formData);

      // Handle rejoin alert — backend found a resigned employee
      // res.data is the full response body: { success: true, data: { alert: true, ... } }
      const resBody = res.data as any;
      if (resBody?.data?.alert === true) {
        setRejoinEmployeeId(resBody.data.existingEmployee?.id ?? null);
        setServiceYearsInPrevious(resBody.data.serviceYearsInPrevious ?? 2);
        setPendingFormData(formData);
        if (resBody.data.rehireRestricted === true) {
          setRehireRestricted(true);
          setRehireMessage(resBody.data.message ?? "");
          setRehireEligibleFrom(resBody.data.eligibleFrom ?? null);
        } else {
          setRehireRestricted(false);
        }
        setRejoinAlert(true);
        return; // modal will handle re-submission
      }

      if (resBody?.success === true) {
        await clearDraftAfterSubmit();
        toast.success(resBody.message || "Onboarding completed successfully");
        router.push(successRedirect);
      } else {
        // Check if there are field-specific errors in the response
        if (resBody?.errors?.fieldErrors) {
          const fieldErrors = resBody.errors.fieldErrors;
          const errorMessages: string[] = [];
          Object.entries(fieldErrors).forEach(([field, errors]) => {
            if (Array.isArray(errors) && errors.length > 0) {
              const formattedField = field
                .replace(/([A-Z])/g, " $1")
                .replace(/^./, (str) => str.toUpperCase());
              errors.forEach((error: string) => {
                errorMessages.push(`${formattedField}: ${error}`);
              });
            }
          });
          if (errorMessages.length > 0) {
            toast.error(errorMessages[0]);
          } else {
            toast.error(resBody.message || "Validation failed");
          }
        } else {
          toast.error(resBody?.message || "Onboarding failed");
        }
      }
    } catch (error: any) {
      console.error("Submission error:", error);

      // Handle network errors or unexpected errors
      if (error.response?.data?.errors?.fieldErrors) {
        const fieldErrors = error.response.data.errors.fieldErrors as Record<
          string,
          string[]
        >;
        const firstFieldError = Object.values(fieldErrors)[0]?.[0];

        if (firstFieldError) {
          toast.error(firstFieldError);
        } else {
          toast.error(error.response.data.message || "Submit failed");
        }
      } else {
        toast.error(error.message || "Submit failed");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRejoinConfirm = async () => {
    if (!pendingFormData || !rejoinEmployeeId) return;
    setIsSubmitting(true);
    try {
      const existingDataStr = pendingFormData.get("data") as string;
      const parsed = JSON.parse(existingDataStr);
      parsed.rejoin = {
        proceedDespiteExisting: true,
        serviceYearsInPrevious, // auto-calculated by backend, stored on alert
        linkedEmployeeId: rejoinEmployeeId,
      };
      pendingFormData.set("data", JSON.stringify(parsed));
      const res = await candidateOnboarding(pendingFormData);
      const rejoinBody = res.data as any;
      if (rejoinBody?.success === true) {
        await clearDraftAfterSubmit();
        setRejoinAlert(false);
        setPendingFormData(null);
        setRejoinEmployeeId(null);
        setRehireRestricted(false);
        setRehireMessage("");
        setRehireEligibleFrom(null);
        toast.success(rejoinBody.message || "Rejoin submitted successfully");
        router.push(successRedirect);
      } else {
        toast.error(rejoinBody?.message || "Rejoin submission failed");
      }
    } catch (error: any) {
      toast.error(error.message || "Submit failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRejoinCancel = () => {
    setRejoinAlert(false);
    setPendingFormData(null);
    setRejoinEmployeeId(null);
    setRehireRestricted(false);
    setRehireMessage("");
    setRehireEligibleFrom(null);
  };

  const renderStepContent = () => {
    switch (currentStep) {
      case "personal":
        return (
          <div className="space-y-6">
            {/* not joined Warning */}
            {isCoolingPeriodBlocked && coolingPeriodRecord && (
              <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0">
                    <svg
                      className="h-5 w-5 text-red-400"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                    >
                      <path
                        fillRule="evenodd"
                        d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-red-800">
                      not joined Detected
                    </h3>
                    <p className="mt-1 text-sm text-red-700">
                      This candidate is in a not joined until{" "}
                      {new Date(
                        coolingPeriodRecord.blockedUntil,
                      ).toLocaleDateString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                      . Reason:{" "}
                      {coolingPeriodRecord.blockedReason || "Not specified"}
                    </p>
                    <p className="mt-2 text-sm text-red-600">
                      You cannot proceed with onboarding until the not joined
                      ends.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Loading indicator for not joined check */}
            {/* {isCheckingCoolingPeriod && (
              <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="flex items-center gap-3">
                  <svg className="animate-spin h-5 w-5 text-blue-500" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span className="text-sm text-blue-700">Checking not joined status...</span>
                </div>
              </div>
            )} */}

            <PersonalInfoStep
              register={register}
              errors={errors}
              control={control}
              watch={watch}
              setValue={setValue}
            />
          </div>
        );

      case "employment":
        return (
          <EmploymentInfoStep
            register={register}
            errors={errors}
            watch={watch}
            setValue={setValue}
            control={control}
            employeeType={employeeType}
          />
        );

      case "visa":
        return (
          <div className="space-y-6">
            <ExpatVisaForm
              isVisible={true}
              register={register}
              errors={errors}
              setValue={setValue}
              watch={watch}
              formData={{
                visaImmigration: visaImmigration,
              }}
              fullName={fullName}
              maritalStatus={watch("maritalStatus")}
              requirePOEAForFilipinos={requirePOEAForFilipinos}
            />
          </div>
        );

      case "compensation":
        return (
          <CompensationInfoStep
            register={register}
            errors={errors}
            setValue={setValue}
            watch={watch}
          />
        );

      case "documents":
        // Get all required documents for all family members
        const allRequiredDocs = getAllRequiredDocuments(
          employeeType,
          visaImmigration,
          watch("nicPassportSelection"),
        );
        const currentRelation = getCurrentFamilyMemberRelation();

        return (
          <div className="space-y-6">
            {/* Document Upload Section */}
            <div className="border-2 border-dashed border-gray-300 rounded-xl p-6">
              <DocumentUpload
                documents={documents}
                profilePhotoPreview={profilePhotoPreview}
                profilePhotoOnDraft={profilePhotoOnDraft}
                onDocumentsChange={(updatedDocuments: Document[]) => {
                  // Detect draft documents removed by the user so we can delete them server-side
                  const removedDraftDocs = documents.filter(
                    (existing) =>
                      existing.draftDocumentId &&
                      !updatedDocuments.some(
                        (u) => u.draftDocumentId === existing.draftDocumentId,
                      ),
                  );

                  filesRef.current = {};

                  updatedDocuments.forEach((doc) => {
                    if (doc.fileObject) {
                      filesRef.current[doc.documentType + "_" + doc.fileName] =
                        doc.fileObject;
                    }
                  });

                  setValue("documents", updatedDocuments);

                  if (!draftReady) return;

                  void (async () => {
                    // Delete removed draft documents from the server
                    for (const removed of removedDraftDocs) {
                      try {
                        await deleteOnboardingDraftDocument(
                          removed.draftDocumentId!,
                        );
                      } catch {
                        // Ignore — the draft will be discarded on submit anyway
                      }
                    }

                    let nextDocuments = [...updatedDocuments];

                    for (let i = 0; i < nextDocuments.length; i++) {
                      const doc = nextDocuments[i];
                      if (
                        !doc.fileObject ||
                        doc.savedOnServer ||
                        doc.draftDocumentId
                      ) {
                        continue;
                      }

                      const fieldName =
                        DOCUMENT_TYPE_TO_FIELD[doc.documentType] ??
                        doc.documentType;

                      try {
                        const res = await uploadOnboardingDraftDocument(
                          doc.fileObject,
                          {
                            fieldName,
                            documentType: doc.documentType,
                            relationWithCandidate: doc.relationWithCandidate,
                            memberName: doc.memberName,
                          },
                        );

                        if (res?.success && res.data?.document) {
                          nextDocuments[i] = {
                            ...doc,
                            draftDocumentId: res.data.document.id,
                            savedOnServer: true,
                          };
                        }
                      } catch {
                        toast.error(`Failed to save ${doc.fileName} to draft.`);
                      }
                    }

                    if (
                      nextDocuments.some(
                        (doc, index) => doc !== updatedDocuments[index],
                      )
                    ) {
                      setValue("documents", nextDocuments);
                    }
                  })();
                }}
                requiredDocuments={allRequiredDocs}
                relationWithCandidate={getCurrentFamilyMemberRelation()}
                employeeType={employeeType}
                familyMemberName={getCurrentFamilyMemberName()}
                profilePhotoFile={profilePhotoFile}
                onProfilePhotoChange={handleProfilePhotoUpload}
                onPoliceClearanceWaiverChange={(waived) => {
                  setPoliceClearanceWaived((prev) => ({
                    ...prev,
                    [currentRelation]: waived,
                  }));
                }}
                policeClearanceWaived={
                  policeClearanceWaived[currentRelation] || false
                }
              />
            </div>
          </div>
        );

      case "health":
        return (
          <HealthInfoStep
            register={register}
            errors={errors}
            control={control}
            watch={watch}
            isExpat={isExpat}
            tbCertFile={tbCertFile}
            hivCertFile={hivCertFile}
            onTbCertChange={setTbCertFile}
            onHivCertChange={setHivCertFile}
            tbHivAcknowledged={tbHivAcknowledged}
            onTbHivAcknowledgeChange={setTbHivAcknowledged}
          />
        );

      default:
        return null;
    }
  };

  // Update canSubmit to consider police clearance waiver only for Expat
  const canSubmit =
    (currentStep === "health" ||
      (employeeType === "Local" && currentStep === "documents")) &&
    (() => {
      // Don't allow submission if not joined is blocked
      if (isCoolingPeriodBlocked) {
        return false;
      }

      // TB & HIV acknowledgement is required only for Expat
      if (isExpat && !tbHivAcknowledged) {
        return false;
      }

      // First check all required documents
      if (!checkAllRequiredUploaded()) {
        return false;
      }

      // ENFORCE POLICE CLEARANCE REQUIREMENT ONLY FOR EXPAT - either uploaded OR waived
      if (employeeType === "Expat") {
        const currentRelation = getCurrentFamilyMemberRelation();
        const hasPoliceClearance = documents.some(
          (doc) => doc.documentType === "POLICE_CLEARANCE",
        );

        // If police clearance is not uploaded and not waived, block submission
        if (!hasPoliceClearance && !policeClearanceWaived[currentRelation]) {
          return false;
        }
      }

      return true;
    })();

  return (
    <div className="min-h-[70vh] w-full bg-gradient-to-b from-gray-50 to-blue-50 p-4 md:p-8">
      {/* Rejoin Confirmation Modal */}
      {rejoinAlert && rejoinEmployeeId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
            <div className="flex items-start gap-3 mb-6">
              <div
                className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${rehireRestricted ? "bg-red-100" : "bg-amber-100"
                  }`}
              >
                <svg
                  className={`h-5 w-5 ${rehireRestricted ? "text-red-600" : "text-amber-600"
                    }`}
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                    clipRule="evenodd"
                  />
                </svg>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">
                  {rehireRestricted
                    ? "Rehire Compliance Restriction"
                    : "Existing Employee Found"}
                </h3>
                <p className="text-sm text-gray-600 mt-1">
                  {rehireRestricted
                    ? rehireMessage ||
                    `This employee has not completed the mandatory 12-month rehire compliance period${rehireEligibleFrom
                      ? ` (eligible from ${rehireEligibleFrom})`
                      : ""
                    }.`
                    : "This employee previously worked in this organisation and has resigned. Do you want to proceed with rejoining?"}
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={handleRejoinCancel}
                disabled={isSubmitting}
                className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleRejoinConfirm}
                disabled={isSubmitting}
                className={`flex-1 px-4 py-2 text-sm font-medium text-white rounded-lg transition disabled:opacity-50 flex items-center justify-center gap-2 ${rehireRestricted
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-blue-600 hover:bg-blue-700"
                  }`}
              >
                {isSubmitting && (
                  <svg
                    className="animate-spin h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 5.373 0 0 12h4z"
                    />
                  </svg>
                )}
                {rehireRestricted ? "Proceed to Compliance Review" : "Confirm Rejoin"}
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="max-w-6xl mx-auto">
        {showResumePrompt && pendingDraft && (
          <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50 p-5 shadow-sm">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-blue-900">
                  Resume saved draft?
                </h2>
                <p className="mt-1 text-sm text-blue-800">
                  You have an in-progress onboarding draft saved on{" "}
                  {new Date(pendingDraft.lastSavedAt).toLocaleString()}.
                </p>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => void handleStartFresh()}
                  className="rounded-lg border border-blue-300 bg-white px-4 py-2 text-sm font-medium text-blue-800 hover:bg-blue-100"
                >
                  Start fresh
                </button>
                <button
                  type="button"
                  onClick={() => void handleResumeDraft()}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  Resume draft
                </button>
              </div>
            </div>
          </div>
        )}

        <header className="mb-10">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-2">
                Employee Onboarding <span>{employeeType}</span>
              </h1>
              <p className="text-gray-600">
                Complete your onboarding process step by step
              </p>
              <Link
                href={
                  pathname.includes("/division-head")
                    ? "/division-head/bulk-onboarding"
                    : "/division-er/bulk-onboarding"
                }
                className="inline-block mt-2 text-sm text-blue-600 hover:underline"
              >
                Need to onboard multiple candidates? Use bulk Excel upload →
              </Link>
              {draftReady && !showResumePrompt && (
                <p className="mt-2 text-sm text-gray-500">
                  {saveStatus === "saving" && "Saving draft..."}
                  {saveStatus === "saved" &&
                    lastSavedAt &&
                    `Draft saved at ${lastSavedAt.toLocaleTimeString()}`}
                  {saveStatus === "error" &&
                    "Draft could not be saved. Your progress is kept on this page until you submit."}
                </p>
              )}
            </div>
          </div>
        </header>

        <OnboardingTimeline
          steps={STEPS}
          currentStep={currentStep}
          completedSteps={completedSteps}
          partiallyFilledSteps={partiallyFilledSteps}
          onStepClick={handleStepClick}
        />

        <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
          <div className="border-b border-gray-200 px-8 py-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-gray-900 capitalize">
                  {currentStep.replace("-", " ")} Information
                </h2>
              </div>
              <div className="flex items-center gap-4">
                <div className="px-4 py-2 bg-blue-50 rounded-full">
                  <span className="text-blue-700 font-medium">
                    {currentStepIndex + 1} of {STEPS.length}
                  </span>
                </div>
                <div className="text-sm text-gray-500">
                  {completedSteps.length}/{STEPS.length} steps complete
                </div>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (currentStep !== "health") {
                  handleNext();
                }
              }
            }}
            id="onboarding-form"
          >
            <div className="p-8">{renderStepContent()}</div>

            <div className="border-t border-gray-200 px-8 py-6 bg-gray-50">
              <div className="flex justify-between items-center">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handlePrevious}
                    disabled={currentStep === "personal"}
                    className={`px-6 py-3 rounded-lg font-medium flex items-center gap-2 transition ${currentStep === "personal"
                        ? "text-gray-400 cursor-not-allowed"
                        : "text-gray-700 hover:bg-gray-200"
                      }`}
                  >
                    <ArrowLeft size={20} />
                    Previous
                  </button>
                </div>

                <div className="flex gap-4">
                  {currentStep !== "health" &&
                    !(employeeType === "Local" && currentStep === "documents") ? (
                    <button
                      type="button"
                      onClick={(e) => handleNext(e)}
                      disabled={
                        isCheckingCoolingPeriod ||
                        (currentStep === "personal" && isCoolingPeriodBlocked)
                      }
                      className={`px-8 py-3 font-medium rounded-lg transition flex items-center gap-2 ${isCheckingCoolingPeriod ||
                          (currentStep === "personal" && isCoolingPeriodBlocked)
                          ? "bg-gray-300 text-gray-600 cursor-not-allowed"
                          : "bg-blue-600 text-white hover:bg-blue-700"
                        }`}
                    >
                      {isCheckingCoolingPeriod ? (
                        <>
                          <svg
                            className="animate-spin h-5 w-5 mr-2"
                            viewBox="0 0 24 24"
                          >
                            <circle
                              className="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              strokeWidth="4"
                              fill="none"
                            />
                            <path
                              className="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                            />
                          </svg>
                          Checking...
                        </>
                      ) : (
                        <>
                          Next Step
                          <ArrowRight size={20} />
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!canSubmit || isSubmitting}
                      className={`px-8 py-3 font-medium rounded-lg transition flex items-center gap-2 ${canSubmit && !isSubmitting
                          ? "bg-green-600 text-white hover:bg-green-700"
                          : "bg-gray-300 text-gray-600 cursor-not-allowed"
                        }`}
                    >
                      {isSubmitting ? (
                        <>
                          <svg
                            className="animate-spin h-5 w-5 mr-2"
                            viewBox="0 0 24 24"
                          >
                            <circle
                              className="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              strokeWidth="4"
                              fill="none"
                            />
                            <path
                              className="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                            />
                          </svg>
                          Submitting...
                        </>
                      ) : (
                        <>
                          Complete Onboarding
                          <CheckCircle size={20} />
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4">
                <ProgressBar
                  completedSteps={completedSteps.length}
                  totalSteps={STEPS.length}
                  currentStepIndex={currentStepIndex}
                />
              </div>
            </div>
          </form>
        </div>

        {/* <div className="mt-8 text-center text-gray-500 text-sm">
          <p>
            Need help? Contact HR at{" "}
            <a
              href="mailto:hr@company.com"
              className="text-blue-600 hover:underline"
            >
              hr@company.com
            </a>
          </p>
        </div> */}
      </div>
    </div>
  );
}
