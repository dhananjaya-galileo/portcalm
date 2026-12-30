"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  UseFormRegister,
  FieldErrors,
  UseFormSetValue,
  UseFormWatch,
} from "react-hook-form";
import { EmployeeOnboardingForm } from "@/types/candidate-onboarding-form";
import {
  Globe,
  FileText,
  ChevronDown,
  AlertCircle,
  Briefcase,
  Trash2,
  UserPlus,
  Users,
  X,
  Check,
  Plus,
} from "lucide-react";
import toast from "react-hot-toast";
import { parseLocalDate } from "@/utils/date-format";

import { cn } from "@/lib/utils";
import EmbassySelect from "@/components/common/embassy/EmbassySelect";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { motion } from "framer-motion";
import { getNationality } from "@/utils/countries";
import { getNationalityOptions } from "@/utils/countries";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";

interface ExpatVisaFormProps {
  isVisible: boolean;
  register: UseFormRegister<any>;
  errors: FieldErrors<EmployeeOnboardingForm>;
  setValue: UseFormSetValue<any>;
  watch: UseFormWatch<any>;
  formData?: {
    visaImmigration?: any[];
    passportDateIssued?: Date;
    passportDateExpiry?: Date;
    entryType?: string;
    landingEndorsement?: any;
  };
  fullName?: string;
  maritalStatus?: string;
  /**
   * When `false`, Filipino nationals departing from the Philippines are NOT
   * automatically locked into the POEA process. The HR user can freely select
   * any entry type. Defaults to `true` (POEA is required) for backward compatibility.
   */
  requirePOEAForFilipinos?: boolean;
}

interface PreviousPassport {
  passportNumber: string;
  dateIssued: string;
  dateExpiry: string;
  placeIssued: string;
}

interface PreviousVisa {
  visaNumber: string;
  issuedDate: string;
  expiryDate: string;
}

interface EmploymentVisaReference {
  countryOfEmployment: string;
  visaReferenceNumber: string;
}

// Enums as provided
enum LandingEndorsementType {
  FIRST_ISSUANCE = "FIRST_ISSUANCE",
  REAPPLY = "REAPPLY",
}

enum EntryTypeEnum {
  LE = "LE",
  ENTRY_VISA = "ENTRY_VISA",
  POEA = "POEA",
  NONE = "NONE",
}

// New enum for relationship with candidate
enum RelationWithCandidate {
  SELF = "SELF",
  SPOUSE = "SPOUSE",
  CHILDREN = "CHILDREN",
  DEPENDENT = "DEPENDENT",
}

// Common fields that ALL visa items have
interface CommonVisaFields {
  // Identification
  id?: string;
  candidateId?: string;

  // Passport Identification
  passportNumber: string;
  passportPlaceIssued: string;
  passportDateIssued: string;
  passportDateExpiry: string;
  passportNationality: string;
  passportFullName: string;
  passportComments: string | null; // Made explicitly nullable
  gender: string;
  dateOfBirth: string;

  // Arrival Date
  arrivalDateToSriLanka: string;
  departureCountry: string;
  /** Embassy for the DIE Request Letter (PP-1373); undefined = not touched */
  embassyId?: string | null;

  // Naturalization
  naturalizationDate: string;
  naturalizationPlace: string;
  formerNationality: string;

  // Personal Details
  applicantHeight: number;
  identificationMarks: string | null; // Made explicitly nullable

  // Previous Documents
  previousPassports: PreviousPassport[];
  previousResidenceVisas: PreviousVisa[];
  employmentVisaReferences: EmploymentVisaReference[];

  // Entry Type
  entryType: EntryTypeEnum;
  relationWithCandidate: RelationWithCandidate;
}

// LE entry type - ONLY has LE fields
interface LEVisaItem extends CommonVisaFields {
  entryType: EntryTypeEnum.LE;
  // Landing Endorsement specific fields
  landingEndorsementType: string;
}

// Entry Visa entry type - NO additional fields
interface EntryVisaVisaItem extends CommonVisaFields {
  entryType: EntryTypeEnum.ENTRY_VISA;
  // No additional fields
}

// POEA entry type - NO additional fields
interface POEAVisaItem extends CommonVisaFields {
  entryType: EntryTypeEnum.POEA;
  // No additional fields
}

// No entry type selected - has NO entry-specific fields
interface NoEntryTypeVisaItem extends CommonVisaFields {
  entryType: EntryTypeEnum.NONE;
}

// Union type - each item can ONLY have fields for its selected entry type
type VisaImmigrationItem =
  | LEVisaItem
  | EntryVisaVisaItem
  | POEAVisaItem
  | NoEntryTypeVisaItem;

export default function ExpatVisaForm({
  isVisible,
  register,
  errors,
  setValue,
  watch,
  formData,
  fullName = "", // Receive fullName prop with default empty string
  maritalStatus = "",
  requirePOEAForFilipinos = true, // Default: POEA is required for Filipinos
}: ExpatVisaFormProps) {
  if (!isVisible) return null;

  // Get values from the main form for auto-filling
  const mainPassportNumber = watch("nicOrPassport");
  const mainNationality = watch("nationality");
  const mainGender = watch("gender");
  const mainDateOfBirth = watch("dateOfBirth");

  // Countries that require Entry Visa
  const ENTRY_VISA_NATIONALITIES = [
    "Pakistani",
    "Nepalese",
    "Bangladeshi",
    "Turkish",
  ];
  const ENTRY_VISA_DEPARTURE_COUNTRIES = [
    "Pakistan",
    "Nepal",
    "Bangladesh",
    "Turkey",
  ];
  const POEA_NATIONALITY = "Filipino";
  const POEA_DEPARTURE_COUNTRY = "Philippines";

  const getMaxDate = useCallback(() => {
    return new Date();
  }, []);

  const getMinDate = useCallback(() => {
    return new Date();
  }, []);

  const getMinExpiryDate = useCallback(() => {
    const date = new Date();
    date.setMonth(date.getMonth() + 18);
    return date;
  }, []);

  const getEntryTypeForCountry = useCallback(
    (departureCountry: string, nationality: string): EntryTypeEnum => {
      // If no departure country selected, determine based on nationality only
      if (!departureCountry) {
        // POEA: only apply auto-assignment when client requires it
        if (nationality === POEA_NATIONALITY && requirePOEAForFilipinos) {
          return EntryTypeEnum.POEA;
        }
        if (ENTRY_VISA_NATIONALITIES.includes(nationality)) {
          return EntryTypeEnum.ENTRY_VISA;
        }
        return EntryTypeEnum.LE;
      }

      // With departure country selected
      // POEA case: Only when nationality is Filipino AND departure country is Philippines
      // AND client requires POEA for Filipinos
      if (
        requirePOEAForFilipinos &&
        nationality === POEA_NATIONALITY &&
        departureCountry === POEA_DEPARTURE_COUNTRY
      ) {
        return EntryTypeEnum.POEA;
      }

      // Entry Visa case: Only when nationality matches AND departure country matches corresponding country
      const nationalityIndex = ENTRY_VISA_NATIONALITIES.indexOf(nationality);
      if (nationalityIndex !== -1) {
        const expectedDepartureCountry =
          ENTRY_VISA_DEPARTURE_COUNTRIES[nationalityIndex];
        if (departureCountry === expectedDepartureCountry) {
          return EntryTypeEnum.ENTRY_VISA;
        }
      }

      // All other cases with departure country selected get Landing Endorsement
      return EntryTypeEnum.LE;
    },
    [requirePOEAForFilipinos],
  );

  const isEntryTypeAvailable = useCallback(
    (
      entryType: EntryTypeEnum,
      departureCountry: string,
      nationality: string,
    ): boolean => {
      // When client does not require POEA for Filipinos, all entry types are
      // freely available for Filipino nationals departing from Philippines.
      const isFilipinoDepartingPhilippines =
        nationality === POEA_NATIONALITY &&
        (!departureCountry || departureCountry === POEA_DEPARTURE_COUNTRY);

      if (!requirePOEAForFilipinos && isFilipinoDepartingPhilippines) {
        return true;
      }

      const allowedType = getEntryTypeForCountry(departureCountry, nationality);

      // If no specific type is required, all are available
      if (allowedType === EntryTypeEnum.NONE) {
        return true;
      }

      // Otherwise, only the allowed type is available
      return entryType === allowedType;
    },
    [getEntryTypeForCountry, requirePOEAForFilipinos],
  );

  // Refs for tracking
  const isInitialMount = useRef(true);
  const updateTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isUpdatingFromDepartureCountry = useRef(false);
  const isUpdatingFromNationality = useRef(false);
  const isUpdatingEntryTypes = useRef(false);

  // Date error states
  const [dateError, setDateError] = useState<string>("");
  const [previousPassportDateErrors, setPreviousPassportDateErrors] = useState<{
    [key: number]: string;
  }>({});
  const [previousVisaDateErrors, setPreviousVisaDateErrors] = useState<{
    [key: number]: string;
  }>({});

  // Create empty visa item - defined BEFORE it's used
  const createEmptyVisaItem = useCallback(
    (
      relationWithCandidate: RelationWithCandidate = RelationWithCandidate.SELF,
      name: string = "",
      entryType: EntryTypeEnum = EntryTypeEnum.NONE,
    ): VisaImmigrationItem => {
      // Use the passed name for passportFullName
      const passportFullName =
        name ||
        (relationWithCandidate === RelationWithCandidate.SELF ? fullName : "");

      // For SELF, auto-fill from main form values
      const isSelf = relationWithCandidate === RelationWithCandidate.SELF;

      // Determine final entry type
      let finalEntryType = entryType;
      if (finalEntryType === EntryTypeEnum.NONE) {
        if (isSelf && mainNationality) {
          // For new item, determine based on nationality
          finalEntryType = getEntryTypeForCountry("", mainNationality);
        } else {
          finalEntryType = EntryTypeEnum.LE; // Default
        }
      }

      // Create base object with all required fields
      const baseItem = {
        // Passport Identification
        passportNumber: isSelf ? mainPassportNumber || "" : "",
        passportPlaceIssued: "",
        passportDateIssued: "",
        passportDateExpiry: "",
        passportNationality: isSelf ? mainNationality || "" : "",
        passportFullName: passportFullName,
        passportComments: null,
        gender: isSelf ? mainGender || "" : "",
        dateOfBirth: isSelf ? mainDateOfBirth || "" : "",
        // Arrival Date
        arrivalDateToSriLanka: "",
        departureCountry: "" as any,

        // Naturalization
        naturalizationDate: "",
        naturalizationPlace: "",
        formerNationality: "",

        // Personal Details
        applicantHeight: 0,
        identificationMarks: null,

        // Previous Documents
        previousPassports: [],
        previousResidenceVisas: [],
        employmentVisaReferences: [],

        // Entry Type and Relation
        entryType: finalEntryType,
        relationWithCandidate: relationWithCandidate,
      };

      // Create the correct type based on entryType
      switch (finalEntryType) {
        case EntryTypeEnum.LE:
          return {
            ...baseItem,
            entryType: EntryTypeEnum.LE,
            landingEndorsementType: LandingEndorsementType.FIRST_ISSUANCE,
          } as LEVisaItem;

        case EntryTypeEnum.ENTRY_VISA:
          return {
            ...baseItem,
            entryType: EntryTypeEnum.ENTRY_VISA,
          } as EntryVisaVisaItem;

        case EntryTypeEnum.POEA:
          return {
            ...baseItem,
            entryType: EntryTypeEnum.POEA,
          } as POEAVisaItem;

        default:
          return {
            ...baseItem,
            entryType: EntryTypeEnum.NONE,
          } as NoEntryTypeVisaItem;
      }
    },
    [
      fullName,
      mainPassportNumber,
      mainNationality,
      mainGender,
      mainDateOfBirth,
      getEntryTypeForCountry,
    ],
  );

  // Transform form data - defined BEFORE it's used in useState
  const transformFormData = useCallback(
    (data: any[]): VisaImmigrationItem[] => {
      if (!Array.isArray(data))
        return [createEmptyVisaItem(RelationWithCandidate.SELF, fullName)];

      return data.map((item, index) => {
        const passportFullName =
          index === 0 && !item.passportFullName && fullName
            ? fullName
            : item.passportFullName || "";

        const passportNumber =
          index === 0 && !item.passportNumber && mainPassportNumber
            ? mainPassportNumber
            : item.passportNumber || "";

        const passportNationality =
          index === 0 && !item.passportNationality && mainNationality
            ? mainNationality
            : item.passportNationality || "";

        const gender =
          index === 0 && !item.gender && mainGender
            ? mainGender
            : item.gender || "";

        const dateOfBirth =
          index === 0 && !item.dateOfBirth && mainDateOfBirth
            ? mainDateOfBirth
            : item.dateOfBirth || "";

        const commonFields = {
          passportNumber: passportNumber,
          passportPlaceIssued: item.passportPlaceIssued || "",
          passportDateIssued: item.passportDateIssued || "",
          passportDateExpiry: item.passportDateExpiry || "",
          passportNationality: passportNationality,
          passportFullName: passportFullName,
          passportComments: item.passportComments || null,
          gender: gender,
          dateOfBirth: dateOfBirth,
          arrivalDateToSriLanka: item.arrivalDateToSriLanka || "",
          departureCountry: item.departureCountry || "",
          embassyId: item.embassyId ?? null,
          naturalizationDate: item.naturalizationDate || "",
          naturalizationPlace: item.naturalizationPlace || "",
          formerNationality: item.formerNationality || "",
          applicantHeight: item.applicantHeight || 0,
          identificationMarks: item.identificationMarks || null,
          previousPassports: item.previousPassports || [],
          previousResidenceVisas: item.previousResidenceVisas || [],
          employmentVisaReferences: item.employmentVisaReferences || [],
          entryType: item.entryType || EntryTypeEnum.NONE,
          relationWithCandidate:
            item.relationWithCandidate || RelationWithCandidate.SELF,
        };

        switch (item.entryType) {
          case EntryTypeEnum.LE:
            return {
              ...commonFields,
              entryType: EntryTypeEnum.LE,
              landingEndorsementType: item.landingEndorsementType || "",
            } as LEVisaItem;

          case EntryTypeEnum.ENTRY_VISA:
            return {
              ...commonFields,
              entryType: EntryTypeEnum.ENTRY_VISA,
            } as EntryVisaVisaItem;

          case EntryTypeEnum.POEA:
            return {
              ...commonFields,
              entryType: EntryTypeEnum.POEA,
            } as POEAVisaItem;

          default:
            return {
              ...commonFields,
              entryType: EntryTypeEnum.NONE,
            } as NoEntryTypeVisaItem;
        }
      });
    },
    [
      createEmptyVisaItem,
      fullName,
      mainPassportNumber,
      mainNationality,
      mainGender,
      mainDateOfBirth,
    ],
  );

  // Initialize visaImmigration array - now both createEmptyVisaItem and transformFormData are defined
  const [visaImmigration, setVisaImmigration] = useState<VisaImmigrationItem[]>(
    () => {
      if (
        formData?.visaImmigration &&
        Array.isArray(formData.visaImmigration) &&
        formData.visaImmigration.length > 0
      ) {
        return transformFormData(formData.visaImmigration);
      }
      return [createEmptyVisaItem(RelationWithCandidate.SELF, fullName)];
    },
  );

  const [isAddMemberDialogOpen, setIsAddMemberDialogOpen] = useState(false);
  const [newMemberRelation, setNewMemberRelation] =
    useState<RelationWithCandidate>(RelationWithCandidate.SPOUSE);
  const [newMemberFullName, setNewMemberFullName] = useState("");
  const [activeMemberIndex, setActiveMemberIndex] = useState<number>(0);

  const nationalityOptions = getNationality();
  const nationality = getNationalityOptions();

  // Get active member data
  const activeVisaItem =
    visaImmigration[activeMemberIndex] ||
    createEmptyVisaItem(RelationWithCandidate.SELF, fullName);

  // Function to get current country for entry type
  const getCurrentCountryForEntryType = useCallback(
    (item: VisaImmigrationItem): { country: string; nationality: string } => {
      // Get the departure country if selected
      const country = item.departureCountry || "";

      // Get the nationality (for the person)
      const nationality =
        activeMemberIndex === 0
          ? mainNationality
          : item.passportNationality || "";

      // console.log("getCurrentCountryForEntryType:", {
      //   country,
      //   nationality,
      //   departureCountry: item.departureCountry,
      //   mainNationality,
      //   passportNationality: item.passportNationality,
      //   activeMemberIndex,
      // });

      return { country, nationality };
    },
    [activeMemberIndex, mainNationality],
  );

  // Validate passport dates
  const validatePassportDates = useCallback(
    (issuedDate: string, expiryDate: string) => {
      if (!issuedDate || !expiryDate) return true;

      const issued = new Date(issuedDate);
      const expiry = new Date(expiryDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      issued.setHours(0, 0, 0, 0);

      // Calculate date 18 months from today
      const eighteenMonthsFromNow = new Date();
      eighteenMonthsFromNow.setMonth(eighteenMonthsFromNow.getMonth() + 18);
      eighteenMonthsFromNow.setHours(0, 0, 0, 0);

      if (isNaN(issued.getTime()) || isNaN(expiry.getTime())) return true;

      if (issued > today) {
        setDateError("Issue date cannot be in the future");
        return false;
      }

      if (expiry < eighteenMonthsFromNow) {
        setDateError(
          "Passport expiry date must be at least 18 months from today",
        );
        return false;
      }

      if (expiry <= issued) {
        setDateError("Expiry date must be greater than issue date");
        return false;
      } else {
        setDateError("");
        return true;
      }
    },
    [],
  );

  const validatePreviousPassportDates = useCallback(
    (index: number, issuedDate: string, expiryDate: string) => {
      if (!issuedDate || !expiryDate) return true;

      const issued = new Date(issuedDate);
      const expiry = new Date(expiryDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (isNaN(issued.getTime()) || isNaN(expiry.getTime())) return true;

      if (issued > today) {
        setPreviousPassportDateErrors((prev) => ({
          ...prev,
          [index]: "Issue date cannot be in the future",
        }));
        return false;
      }
      if (expiry <= issued) {
        setPreviousPassportDateErrors((prev) => ({
          ...prev,
          [index]: "Expiry date must be greater than issue date",
        }));
        return false;
      } else {
        setPreviousPassportDateErrors((prev) => {
          const newErrors = { ...prev };
          delete newErrors[index];
          return newErrors;
        });
        return true;
      }
    },
    [],
  );

  const validatePreviousVisaDates = useCallback(
    (index: number, issuedDate: string, expiryDate: string) => {
      if (!issuedDate || !expiryDate) return true;

      const issued = new Date(issuedDate);
      const expiry = new Date(expiryDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (isNaN(issued.getTime()) || isNaN(expiry.getTime())) return true;

      if (issued > today) {
        setPreviousVisaDateErrors((prev) => ({
          ...prev,
          [index]: "Issue date cannot be in the future",
        }));
        return false;
      }
      if (expiry <= issued) {
        setPreviousVisaDateErrors((prev) => ({
          ...prev,
          [index]: "Expiry date must be greater than issue date",
        }));
        return false;
      } else {
        setPreviousVisaDateErrors((prev) => {
          const newErrors = { ...prev };
          delete newErrors[index];
          return newErrors;
        });
        return true;
      }
    },
    [],
  );

  useEffect(() => {
    const issuedDate = activeVisaItem.passportDateIssued;
    const expiryDate = activeVisaItem.passportDateExpiry;
    validatePassportDates(issuedDate, expiryDate);
  }, [
    activeVisaItem.passportDateIssued,
    activeVisaItem.passportDateExpiry,
    validatePassportDates,
  ]);

  // Effect to update entry type when nationality changes
  useEffect(() => {
    if (
      activeMemberIndex === 0 &&
      mainNationality &&
      !isUpdatingFromNationality.current &&
      !isUpdatingFromDepartureCountry.current &&
      !isUpdatingEntryTypes.current
    ) {
      // When client does not require POEA for Filipinos, skip auto-update
      // so the user can freely pick any entry type.
      const isFilipinoDepartingPhilippines =
        mainNationality === POEA_NATIONALITY &&
        (!activeVisaItem.departureCountry ||
          activeVisaItem.departureCountry === POEA_DEPARTURE_COUNTRY);

      if (!requirePOEAForFilipinos && isFilipinoDepartingPhilippines) {
        return;
      }

      isUpdatingFromNationality.current = true;

      // Always check based on nationality only
      const defaultEntryType = getEntryTypeForCountry("", mainNationality);

      if (
        defaultEntryType !== EntryTypeEnum.NONE &&
        defaultEntryType !== activeVisaItem.entryType
      ) {
        handleEntryTypeChange(defaultEntryType, true);

        toast.success(
          `Entry type updated to ${defaultEntryType} based on nationality (${mainNationality})`,
          { duration: 4000 },
        );
      }

      setTimeout(() => {
        isUpdatingFromNationality.current = false;
      }, 100);
    }
  }, [
    mainNationality,
    activeMemberIndex,
    getEntryTypeForCountry,
    activeVisaItem.entryType,
    activeVisaItem.departureCountry,
    requirePOEAForFilipinos,
  ]);

  // Effect to update entry type when departure country changes
  useEffect(() => {
    const { country, nationality } =
      getCurrentCountryForEntryType(activeVisaItem);

    // When client does not require POEA for Filipinos, skip auto-update
    // for Filipino nationals departing from Philippines.
    const isFilipinoDepartingPhilippines =
      nationality === POEA_NATIONALITY &&
      (!activeVisaItem.departureCountry ||
        country === POEA_DEPARTURE_COUNTRY);

    if (!requirePOEAForFilipinos && isFilipinoDepartingPhilippines) {
      return;
    }

    if (
      activeVisaItem.departureCountry &&
      !isUpdatingEntryTypes.current &&
      !isUpdatingFromNationality.current
    ) {
      isUpdatingFromDepartureCountry.current = true;

      const defaultEntryType = getEntryTypeForCountry(country, nationality);

      if (
        defaultEntryType !== EntryTypeEnum.NONE &&
        defaultEntryType !== activeVisaItem.entryType
      ) {
        handleEntryTypeChange(defaultEntryType, true);

        toast.success(
          `Entry type updated to ${defaultEntryType} based on departure country (${country}) and nationality (${nationality})`,
          { duration: 4000 },
        );
      }

      setTimeout(() => {
        isUpdatingFromDepartureCountry.current = false;
      }, 100);
    } else if (
      !activeVisaItem.departureCountry &&
      !isUpdatingEntryTypes.current &&
      !isUpdatingFromNationality.current
    ) {
      isUpdatingFromDepartureCountry.current = true;

      if (nationality) {
        const defaultEntryType = getEntryTypeForCountry("", nationality);

        if (
          defaultEntryType !== EntryTypeEnum.NONE &&
          defaultEntryType !== activeVisaItem.entryType
        ) {
          handleEntryTypeChange(defaultEntryType, true);

          toast.success(
            `Entry type updated to ${defaultEntryType} based on nationality`,
            { duration: 4000 },
          );
        }
      }

      setTimeout(() => {
        isUpdatingFromDepartureCountry.current = false;
      }, 100);
    }
  }, [activeVisaItem.departureCountry, requirePOEAForFilipinos]);

  const createCleanedData = useCallback(
    (items: VisaImmigrationItem[]): any[] => {
      return items.map((item) => {
        const baseData: any = {
          passportNumber: item.passportNumber,
          passportPlaceIssued: item.passportPlaceIssued,
          passportDateIssued: item.passportDateIssued,
          passportDateExpiry: item.passportDateExpiry,
          passportNationality: item.passportNationality,
          passportFullName: item.passportFullName,
          passportComments: item.passportComments,
          gender: item.gender,
          dateOfBirth: item.dateOfBirth,
          arrivalDateToSriLanka: item.arrivalDateToSriLanka || null,
          departureCountry: item.departureCountry,
          embassyId: item.embassyId,
          applicantHeight: item.applicantHeight,
          identificationMarks: item.identificationMarks,
          previousPassports: item.previousPassports || [],
          previousResidenceVisas: item.previousResidenceVisas || [],
          employmentVisaReferences: item.employmentVisaReferences || [],
          entryType: item.entryType,
          relationWithCandidate: item.relationWithCandidate,
        };

        const hasNaturalizationData =
          item.naturalizationDate ||
          item.naturalizationPlace ||
          item.formerNationality;

        if (hasNaturalizationData) {
          baseData.naturalizationDate = item.naturalizationDate || null;
          baseData.naturalizationPlace = item.naturalizationPlace || null;
          baseData.formerNationality = item.formerNationality || null;
        }

        switch (item.entryType) {
          case EntryTypeEnum.LE: {
            const leItem = item as LEVisaItem;
            baseData.landingEndorsementType =
              leItem.landingEndorsementType ||
              LandingEndorsementType.FIRST_ISSUANCE;
            break;
          }

          case EntryTypeEnum.ENTRY_VISA:
          case EntryTypeEnum.POEA:
            baseData.landingEndorsementType =
              LandingEndorsementType.FIRST_ISSUANCE;
            break;

          default:
            delete baseData.landingEndorsementType;
            break;
        }

        return baseData;
      });
    },
    [],
  );

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    if (updateTimeoutRef.current) {
      clearTimeout(updateTimeoutRef.current);
    }

    updateTimeoutRef.current = setTimeout(() => {
      const cleanedData = createCleanedData(visaImmigration);
      setValue("visaImmigration", cleanedData, { shouldValidate: true });
    }, 300);

    return () => {
      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
      }
    };
  }, [visaImmigration, setValue, createCleanedData]);

  // FIXED: Effect to sync family members' entry types with main applicant
  useEffect(() => {
    if (visaImmigration.length <= 1 || isUpdatingEntryTypes.current) return;

    const mainApplicant = visaImmigration[0];
    const mainEntryType = mainApplicant.entryType;

    const needsUpdate = visaImmigration.some(
      (item, index) => index > 0 && item.entryType !== mainEntryType,
    );

    if (needsUpdate) {
      isUpdatingEntryTypes.current = true;
      setVisaImmigration((prev) => {
        return prev.map((item, index) => {
          if (index === 0) return item;

          if (item.entryType !== mainEntryType) {
            const commonFields = {
              passportNumber: item.passportNumber,
              passportPlaceIssued: item.passportPlaceIssued,
              passportDateIssued: item.passportDateIssued,
              passportDateExpiry: item.passportDateExpiry,
              passportNationality: item.passportNationality,
              passportFullName: item.passportFullName,
              passportComments: item.passportComments,
              gender: item.gender,
              dateOfBirth: item.dateOfBirth,
              arrivalDateToSriLanka: item.arrivalDateToSriLanka,
              departureCountry: item.departureCountry,
              embassyId: item.embassyId,
              naturalizationDate: item.naturalizationDate,
              naturalizationPlace: item.naturalizationPlace,
              formerNationality: item.formerNationality,
              applicantHeight: item.applicantHeight,
              identificationMarks: item.identificationMarks,
              previousPassports: item.previousPassports,
              previousResidenceVisas: item.previousResidenceVisas,
              employmentVisaReferences: item.employmentVisaReferences,
              entryType: mainEntryType,
              relationWithCandidate: item.relationWithCandidate,
            };

            switch (mainEntryType) {
              case EntryTypeEnum.LE:
                return {
                  ...commonFields,
                  entryType: EntryTypeEnum.LE,
                  landingEndorsementType:
                    (item as LEVisaItem).landingEndorsementType ||
                    LandingEndorsementType.FIRST_ISSUANCE,
                } as LEVisaItem;

              case EntryTypeEnum.ENTRY_VISA:
                return {
                  ...commonFields,
                  entryType: EntryTypeEnum.ENTRY_VISA,
                } as EntryVisaVisaItem;

              case EntryTypeEnum.POEA:
                return {
                  ...commonFields,
                  entryType: EntryTypeEnum.POEA,
                } as POEAVisaItem;

              default:
                return {
                  ...commonFields,
                  entryType: EntryTypeEnum.NONE,
                } as NoEntryTypeVisaItem;
            }
          }

          return item;
        });
      });

      toast.success(
        `Family member entry types updated to match main applicant's ${mainEntryType} entry type`,
      );
      // Reset the flag after a short delay
      setTimeout(() => {
        isUpdatingEntryTypes.current = false;
      }, 100);
    } else {
      // Ensure flag is reset if no update needed
      setTimeout(() => {
        isUpdatingEntryTypes.current = false;
      }, 100);
    }
  }, [visaImmigration]);

  const RequiredIndicator = () => <span className="text-red-500 ml-1">*</span>;

  const updateVisaImmigration = useCallback(
    (index: number, updatedItem: Partial<VisaImmigrationItem>) => {
      setVisaImmigration((prev) => {
        const updatedArray = [...prev];
        const currentItem = updatedArray[index];

        if (
          updatedItem.entryType &&
          updatedItem.entryType !== currentItem.entryType
        ) {
          const commonFields = {
            passportNumber: currentItem.passportNumber,
            passportPlaceIssued: currentItem.passportPlaceIssued,
            passportDateIssued: currentItem.passportDateIssued,
            passportDateExpiry: currentItem.passportDateExpiry,
            passportNationality: currentItem.passportNationality,
            passportFullName: currentItem.passportFullName,
            passportComments: currentItem.passportComments,
            gender: currentItem.gender,
            dateOfBirth: currentItem.dateOfBirth,
            arrivalDateToSriLanka: currentItem.arrivalDateToSriLanka,
            departureCountry: currentItem.departureCountry,
            embassyId: currentItem.embassyId,
            naturalizationDate: currentItem.naturalizationDate,
            naturalizationPlace: currentItem.naturalizationPlace,
            formerNationality: currentItem.formerNationality,
            applicantHeight: currentItem.applicantHeight,
            identificationMarks: currentItem.identificationMarks,
            previousPassports: currentItem.previousPassports,
            previousResidenceVisas: currentItem.previousResidenceVisas,
            employmentVisaReferences: currentItem.employmentVisaReferences,
            entryType: updatedItem.entryType,
            relationWithCandidate: currentItem.relationWithCandidate,
          };

          switch (updatedItem.entryType) {
            case EntryTypeEnum.LE:
              updatedArray[index] = {
                ...commonFields,
                entryType: EntryTypeEnum.LE,
                landingEndorsementType: LandingEndorsementType.FIRST_ISSUANCE,
              } as LEVisaItem;
              break;

            case EntryTypeEnum.ENTRY_VISA:
              updatedArray[index] = {
                ...commonFields,
                entryType: EntryTypeEnum.ENTRY_VISA,
              } as EntryVisaVisaItem;
              break;

            case EntryTypeEnum.POEA:
              updatedArray[index] = {
                ...commonFields,
                entryType: EntryTypeEnum.POEA,
              } as POEAVisaItem;
              break;

            default:
              updatedArray[index] = {
                ...commonFields,
                entryType: EntryTypeEnum.NONE,
              } as NoEntryTypeVisaItem;
          }
        } else {
          updatedArray[index] = {
            ...currentItem,
            ...updatedItem,
          } as VisaImmigrationItem;
        }

        return updatedArray;
      });
    },
    [],
  );

  const updateActiveItem = useCallback(
    (field: keyof VisaImmigrationItem, value: any) => {
      if (field === "passportComments" || field === "identificationMarks") {
        const processedValue = value === "" ? null : value;
        updateVisaImmigration(activeMemberIndex, { [field]: processedValue });
      } else {
        updateVisaImmigration(activeMemberIndex, { [field]: value });
      }
    },
    [activeMemberIndex, updateVisaImmigration],
  );

  const handlePreviousPassportChange = useCallback(
    (index: number, field: keyof PreviousPassport, value: string) => {
      const currentPassports = [...(activeVisaItem.previousPassports || [])];
      const updatedPassports = [...currentPassports];

      updatedPassports[index] = {
        ...updatedPassports[index],
        [field]: value,
      };

      updateActiveItem("previousPassports", updatedPassports);

      if (field === "dateIssued" || field === "dateExpiry") {
        const issuedDate =
          field === "dateIssued" ? value : updatedPassports[index].dateIssued;
        const expiryDate =
          field === "dateExpiry" ? value : updatedPassports[index].dateExpiry;

        validatePreviousPassportDates(index, issuedDate, expiryDate);
      }
    },
    [
      activeVisaItem.previousPassports,
      updateActiveItem,
      validatePreviousPassportDates,
    ],
  );

  const handlePreviousVisaChange = useCallback(
    (index: number, field: keyof PreviousVisa, value: string) => {
      const currentVisas = [...(activeVisaItem.previousResidenceVisas || [])];
      const updatedVisas = [...currentVisas];

      updatedVisas[index] = {
        ...updatedVisas[index],
        [field]: value,
      };

      updateActiveItem("previousResidenceVisas", updatedVisas);

      if (field === "issuedDate" || field === "expiryDate") {
        const issuedDate =
          field === "issuedDate" ? value : updatedVisas[index].issuedDate;
        const expiryDate =
          field === "expiryDate" ? value : updatedVisas[index].expiryDate;

        validatePreviousVisaDates(index, issuedDate, expiryDate);
      }
    },
    [
      activeVisaItem.previousResidenceVisas,
      updateActiveItem,
      validatePreviousVisaDates,
    ],
  );

  const addPreviousPassport = useCallback(() => {
    const currentPassports = activeVisaItem.previousPassports || [];
    const newPassports = [
      ...currentPassports,
      {
        passportNumber: "",
        dateIssued: "",
        dateExpiry: "",
        placeIssued: "",
      },
    ];
    updateActiveItem("previousPassports", newPassports);
  }, [activeVisaItem.previousPassports, updateActiveItem]);

  const removePreviousPassport = useCallback(
    (index: number) => {
      const currentPassports = activeVisaItem.previousPassports || [];
      const newPassports = currentPassports.filter((_, i) => i !== index);
      updateActiveItem("previousPassports", newPassports);

      setPreviousPassportDateErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[index];
        return newErrors;
      });
    },
    [activeVisaItem.previousPassports, updateActiveItem],
  );

  const clearAllPreviousPassports = useCallback(() => {
    updateActiveItem("previousPassports", []);
    setPreviousPassportDateErrors({});
  }, [updateActiveItem]);

  const addPreviousVisa = useCallback(() => {
    const currentVisas = activeVisaItem.previousResidenceVisas || [];
    const newVisas = [
      ...currentVisas,
      {
        visaNumber: "",
        issuedDate: "",
        expiryDate: "",
      },
    ];
    updateActiveItem("previousResidenceVisas", newVisas);
  }, [activeVisaItem.previousResidenceVisas, updateActiveItem]);

  const removePreviousVisa = useCallback(
    (index: number) => {
      const currentVisas = activeVisaItem.previousResidenceVisas || [];
      const newVisas = currentVisas.filter((_, i) => i !== index);
      updateActiveItem("previousResidenceVisas", newVisas);

      setPreviousVisaDateErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[index];
        return newErrors;
      });
    },
    [activeVisaItem.previousResidenceVisas, updateActiveItem],
  );

  const clearAllPreviousVisas = useCallback(() => {
    updateActiveItem("previousResidenceVisas", []);
    setPreviousVisaDateErrors({});
  }, [updateActiveItem]);

  const handleEmploymentVisaReferenceChange = useCallback(
    (
      index: number,
      field: keyof EmploymentVisaReference,
      value: string,
    ) => {
      const currentReferences = [
        ...(activeVisaItem.employmentVisaReferences || []),
      ];
      const updatedReferences = [...currentReferences];

      updatedReferences[index] = {
        ...updatedReferences[index],
        [field]: value,
      };

      updateActiveItem("employmentVisaReferences", updatedReferences);
    },
    [activeVisaItem.employmentVisaReferences, updateActiveItem],
  );

  const addEmploymentVisaReference = useCallback(() => {
    const currentReferences = activeVisaItem.employmentVisaReferences || [];
    const newReferences = [
      ...currentReferences,
      {
        countryOfEmployment: "",
        visaReferenceNumber: "",
      },
    ];
    updateActiveItem("employmentVisaReferences", newReferences);
  }, [activeVisaItem.employmentVisaReferences, updateActiveItem]);

  const removeEmploymentVisaReference = useCallback(
    (index: number) => {
      const currentReferences = activeVisaItem.employmentVisaReferences || [];
      const newReferences = currentReferences.filter((_, i) => i !== index);
      updateActiveItem("employmentVisaReferences", newReferences);
    },
    [activeVisaItem.employmentVisaReferences, updateActiveItem],
  );

  const clearAllEmploymentVisaReferences = useCallback(() => {
    updateActiveItem("employmentVisaReferences", []);
  }, [updateActiveItem]);

  const handleSelectChange = useCallback(
    (field: keyof VisaImmigrationItem, value: string) => {
      updateActiveItem(field, value);
    },
    [updateActiveItem],
  );

  const handleInputChange = useCallback(
    (field: keyof VisaImmigrationItem, value: string) => {
      if (field === "applicantHeight") {
        const numValue = value === "" ? 0 : parseInt(value) || 0;
        updateActiveItem(field, numValue);
      } else {
        updateActiveItem(field, value);
      }
    },
    [updateActiveItem],
  );

  const handleDateChange = useCallback(
    (field: keyof VisaImmigrationItem, value: string) => {
      updateActiveItem(field, value);

      if (field === "passportDateIssued" || field === "passportDateExpiry") {
        const issuedDate =
          field === "passportDateIssued"
            ? value
            : activeVisaItem.passportDateIssued;
        const expiryDate =
          field === "passportDateExpiry"
            ? value
            : activeVisaItem.passportDateExpiry;
        validatePassportDates(issuedDate, expiryDate);
      }
    },
    [
      updateActiveItem,
      activeVisaItem.passportDateIssued,
      activeVisaItem.passportDateExpiry,
      validatePassportDates,
    ],
  );

  const handleEntryTypeChange = useCallback(
    (value: EntryTypeEnum, skipAvailabilityCheck: boolean = false) => {
      // console.log("handleEntryTypeChange called with:", {
      //   value,
      //   skipAvailabilityCheck,
      // });

      if (!skipAvailabilityCheck) {
        const { country, nationality } =
          getCurrentCountryForEntryType(activeVisaItem);
        // console.log("Checking availability:", {
        //   country,
        //   nationality,
        //   entryType: value,
        // });

        if (country && !isEntryTypeAvailable(value, country, nationality)) {
          const requiredType = getEntryTypeForCountry(country, nationality);
          toast.error(
            `${value} is not available. Based on departure country (${country}) and nationality (${nationality}), required entry type is ${requiredType}.`,
            { duration: 4000 },
          );
          return;
        }
      }

      updateActiveItem("entryType", value);
    },
    [
      updateActiveItem,
      getCurrentCountryForEntryType,
      isEntryTypeAvailable,
      getEntryTypeForCountry,
      activeVisaItem,
    ],
  );

  const handleNationalityChange = useCallback(
    (value: string) => {
      updateActiveItem("passportNationality", value);

      if (activeMemberIndex === 0 && value) {
        const defaultEntryType = getEntryTypeForCountry(
          activeVisaItem.departureCountry || "",
          value,
        );

        if (
          defaultEntryType !== EntryTypeEnum.NONE &&
          defaultEntryType !== activeVisaItem.entryType
        ) {
          handleEntryTypeChange(defaultEntryType, true);

          toast.success(
            `Entry type updated to ${defaultEntryType} based on selected nationality`,
            { duration: 4000 },
          );
        }
      }
    },
    [
      updateActiveItem,
      activeMemberIndex,
      getEntryTypeForCountry,
      activeVisaItem.departureCountry,
      activeVisaItem.entryType,
      handleEntryTypeChange,
    ],
  );

  const handleDepartureCountryChange = useCallback(
    (value: string) => {
      updateActiveItem("departureCountry", value);
      // The embassy list follows the country, so a previous choice no longer applies
      if (activeVisaItem.embassyId) updateActiveItem("embassyId", null);
      // console.log("Departure Country selected:", value);
      // console.log(
      //   "Current nationality:",
      //   activeVisaItem.passportNationality || mainNationality,
      // );

      setTimeout(() => {
        const cleanedData = createCleanedData(visaImmigration);
        setValue("visaImmigration", cleanedData, { shouldValidate: true });
      }, 0);
    },
    [
      updateActiveItem,
      visaImmigration,
      createCleanedData,
      setValue,
      activeVisaItem.passportNationality,
      mainNationality,
    ],
  );

  const getFieldValue = useCallback(
    <K extends keyof VisaImmigrationItem>(field: K): VisaImmigrationItem[K] => {
      if (field === "passportComments" || field === "identificationMarks") {
        const value = activeVisaItem[field];
        return (value === null ? "" : value) as VisaImmigrationItem[K];
      }
      return activeVisaItem[field];
    },
    [activeVisaItem],
  );

  const hasNaturalizationData = useCallback(() => {
    return !!(
      activeVisaItem.naturalizationDate ||
      activeVisaItem.naturalizationPlace ||
      activeVisaItem.formerNationality
    );
  }, [activeVisaItem]);

  const handleNaturalizationChange = useCallback(
    (
      field: keyof Pick<
        CommonVisaFields,
        "naturalizationDate" | "naturalizationPlace" | "formerNationality"
      >,
      value: string,
    ) => {
      updateActiveItem(field, value);
    },
    [updateActiveItem],
  );

  const clearNaturalization = useCallback(() => {
    updateActiveItem("naturalizationDate", "");
    updateActiveItem("naturalizationPlace", "");
    updateActiveItem("formerNationality", "");
  }, [updateActiveItem]);

  const handleAddFamilyMember = useCallback(() => {
    if (!newMemberFullName.trim()) {
      alert("Please enter family member name");
      return;
    }

    const mainApplicantEntryType =
      visaImmigration.length > 0
        ? visaImmigration[0].entryType
        : EntryTypeEnum.NONE;

    const newVisaItem = createEmptyVisaItem(
      newMemberRelation,
      newMemberFullName,
      mainApplicantEntryType,
    );

    setVisaImmigration((prev) => [...prev, newVisaItem]);

    setNewMemberFullName("");
    setNewMemberRelation(RelationWithCandidate.SPOUSE);
    setIsAddMemberDialogOpen(false);

    setActiveMemberIndex((prev) => prev + 1);

    toast.success(
      `Added ${newMemberRelation.toLowerCase()} with ${mainApplicantEntryType} entry type`,
    );
  }, [
    newMemberFullName,
    newMemberRelation,
    visaImmigration,
    createEmptyVisaItem,
  ]);

  const handleRemoveFamilyMember = useCallback(
    (index: number) => {
      if (index === 0) {
        alert("Cannot remove the main applicant");
        return;
      }

      const memberName =
        visaImmigration[index].passportFullName || `Family member ${index}`;
      const relation = getRelationDisplayName(
        visaImmigration[index].relationWithCandidate,
      );

      setVisaImmigration((prev) => prev.filter((_, i) => i !== index));

      if (activeMemberIndex === index) {
        setActiveMemberIndex(0);
      } else if (activeMemberIndex > index) {
        setActiveMemberIndex((prev) => prev - 1);
      }

      toast.success(`Removed ${relation}: ${memberName}`);
    },
    [activeMemberIndex, visaImmigration],
  );

  const switchActiveMember = useCallback((index: number) => {
    setActiveMemberIndex(index);
  }, []);

  const getRelationDisplayName = useCallback(
    (relationWithCandidate: RelationWithCandidate) => {
      switch (relationWithCandidate) {
        case RelationWithCandidate.SELF:
          return "Candidate";
        case RelationWithCandidate.SPOUSE:
          return "Spouse";
        case RelationWithCandidate.CHILDREN:
          return "Children";
        case RelationWithCandidate.DEPENDENT:
          return "Dependent";
        default:
          return relationWithCandidate;
      }
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
      }
    };
  }, []);

  const EntryTypeInfoMessage = () => {
    if (activeMemberIndex === 0 && visaImmigration.length > 1) {
      return (
        <Alert className="bg-blue-50 border-blue-200 mt-2">
          <AlertCircle className="h-4 w-4 text-blue-600" />
          <AlertDescription className="text-blue-700 text-sm">
            <strong>Note:</strong> When you change the entry type for the main
            applicant, all family members will automatically be updated to use
            the same entry type.
          </AlertDescription>
        </Alert>
      );
    }
    return null;
  };

  const isEntryTypeDisabled = useCallback(
    (entryType: EntryTypeEnum): boolean => {
      const { country, nationality } =
        getCurrentCountryForEntryType(activeVisaItem);

      // When client does NOT require POEA for Filipinos and this is a
      // Filipino departing from Philippines (with or without departure country
      // selected), all three entry types are freely available — nothing is locked.
      const isFilipinoDepartingPhilippines =
        nationality === POEA_NATIONALITY &&
        (!activeVisaItem.departureCountry ||
          country === POEA_DEPARTURE_COUNTRY);

      if (!requirePOEAForFilipinos && isFilipinoDepartingPhilippines) {
        return false;
      }

      // If we have both departure country and nationality, check if this entry type matches the required one
      if (country && nationality) {
        const requiredType = getEntryTypeForCountry(country, nationality);
        return entryType !== requiredType;
      }

      // If we only have nationality, check based on nationality
      if (nationality) {
        const requiredType = getEntryTypeForCountry("", nationality);
        return entryType !== requiredType;
      }

      // If we have neither, no entry type is disabled
      return false;
    },
    [getCurrentCountryForEntryType, getEntryTypeForCountry, activeVisaItem, requirePOEAForFilipinos],
  );

  const getCurrentCountryDisplay = useCallback((): string => {
    if (activeVisaItem.departureCountry) {
      return activeVisaItem.departureCountry;
    }

    if (activeMemberIndex === 0) {
      return mainNationality || activeVisaItem.passportNationality || "";
    }

    return activeVisaItem.passportNationality || "";
  }, [
    activeVisaItem.departureCountry,
    activeMemberIndex,
    mainNationality,
    activeVisaItem.passportNationality,
  ]);

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.3 }}
      className="mt-8 space-y-6"
    >
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-blue-600" />
          <span className="text-sm font-medium text-gray-700">
            Family Members: {visaImmigration.length}
          </span>
          {visaImmigration.length > 1 && (
            <Badge
              variant="outline"
              className="ml-2 text-xs bg-green-50 text-green-700 border-green-200"
            >
              Family Sync: ON
            </Badge>
          )}
        </div>
        <div className="flex gap-2">
          <Dialog
            open={isAddMemberDialogOpen}
            onOpenChange={setIsAddMemberDialogOpen}
          >
            <DialogTrigger asChild>
              <Button
                disabled={maritalStatus === "SINGLE"}
                type="button"
                variant="outline"
                className="border-green-200 hover:bg-green-50 text-green-700"
              >
                <UserPlus className="h-4 w-4 mr-2" />
                Add Family Member
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px] bg-white">
              <DialogHeader>
                <DialogTitle>Add Family Member</DialogTitle>
                <DialogDescription>
                  Add a family member who will also need visa processing.
                  {visaImmigration.length > 0 &&
                    visaImmigration[0].entryType !== EntryTypeEnum.NONE && (
                      <span className="text-green-600 font-medium ml-1">
                        They will inherit the {visaImmigration[0].entryType}{" "}
                        entry type from the main applicant.
                      </span>
                    )}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="newMemberFullName" className="font-medium">
                    Full Name <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="newMemberFullName"
                    value={newMemberFullName}
                    onChange={(e) => setNewMemberFullName(e.target.value)}
                    placeholder="Enter full name"
                    className="h-10"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="newMemberRelation" className="font-medium">
                    Relationship to Candidate{" "}
                    <span className="text-red-500">*</span>
                  </Label>
                  <Select
                    value={newMemberRelation}
                    onValueChange={(value) =>
                      setNewMemberRelation(value as RelationWithCandidate)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select relationship" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value={RelationWithCandidate.SPOUSE}>
                        Spouse
                      </SelectItem>
                      <SelectItem value={RelationWithCandidate.CHILDREN}>
                        Children
                      </SelectItem>
                      <SelectItem value={RelationWithCandidate.DEPENDENT}>
                        Dependent
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {visaImmigration.length > 0 &&
                  visaImmigration[0].entryType !== EntryTypeEnum.NONE && (
                    <div className="p-3 bg-blue-50 border border-blue-200 rounded-md">
                      <p className="text-sm text-blue-700">
                        <strong>Entry Type:</strong> This family member will
                        automatically use the same entry type as the main
                        applicant:{" "}
                        <span className="font-bold">
                          {visaImmigration[0].entryType}
                        </span>
                      </p>
                    </div>
                  )}
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddMemberDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleAddFamilyMember}
                  className="bg-green-600 hover:bg-green-700"
                  disabled={!newMemberFullName.trim()}
                >
                  Add Member
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {visaImmigration.length > 0 && (
        <div className="border border-blue-100 rounded-lg bg-white p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-gray-700">
              Active Family Members
            </h3>
            <span className="text-xs text-gray-500">
              Click to switch between members
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {visaImmigration.map((item, index) => (
              <div
                key={index}
                role="button"
                tabIndex={0}
                onClick={() => switchActiveMember(index)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    switchActiveMember(index);
                  }
                }}
                className={cn(
                  "flex flex-col items-start gap-1 px-3 py-2 rounded-md border transition-colors min-w-[140px] cursor-pointer",
                  activeMemberIndex === index
                    ? "bg-blue-50 border-blue-300 text-blue-700"
                    : "border-gray-200 hover:bg-gray-50 text-gray-700",
                )}
              >
                <div className="flex items-center gap-2 w-full">
                  <div
                    className={cn(
                      "w-2 h-2 rounded-full",
                      activeMemberIndex === index
                        ? "bg-blue-500"
                        : "bg-gray-300",
                    )}
                  />
                  <span className="text-sm font-medium">
                    {getRelationDisplayName(item.relationWithCandidate)}
                  </span>
                  {index !== 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveFamilyMember(index);
                      }}
                      className="ml-auto text-gray-400 hover:text-red-500"
                      aria-label={`Remove ${getRelationDisplayName(item.relationWithCandidate)}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <div className="w-full">
                  <span className="text-xs text-gray-600 truncate block">
                    {item.passportFullName || `Member ${index + 1}`}
                  </span>
                  {item.entryType !== EntryTypeEnum.NONE && (
                    <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full mt-1 inline-block">
                      {item.entryType}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Card className="border border-blue-100 shadow-sm bg-white">
        <CardHeader className="bg-blue-50 border-b border-blue-100">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white border border-blue-200 rounded-lg">
                <Globe className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <CardTitle className="text-lg font-semibold text-gray-900">
                  Visa & Immigration Data
                  {activeMemberIndex !== 0 && (
                    <span className="ml-2 text-sm font-normal text-blue-600">
                      -{" "}
                      {getRelationDisplayName(
                        activeVisaItem.relationWithCandidate,
                      )}
                      :{" "}
                      {activeVisaItem.passportFullName ||
                        `Member ${activeMemberIndex + 1}`}
                    </span>
                  )}
                </CardTitle>
                <CardDescription className="text-gray-600">
                  Required information for international employees
                </CardDescription>
              </div>
            </div>
            <Badge
              variant="secondary"
              className="bg-blue-100 text-blue-800 hover:bg-blue-100 border-blue-200"
            >
              {activeMemberIndex === 0 ? "Main Applicant" : "Family Member"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-8 pt-6">
          {/* Passport Identification Card */}
          <Card className="border border-blue-100 bg-white">
            <CardHeader className="bg-blue-50 border-b border-blue-100">
              <CardTitle className="flex items-center gap-3 text-base">
                <div className="p-2 bg-white border border-blue-200 rounded-lg">
                  <FileText className="h-4 w-4 text-blue-600" />
                </div>
                <span className="font-semibold">Passport Identification</span>
              </CardTitle>
              <CardDescription className="text-gray-600">
                Complete passport information for visa processing
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6 pt-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <Label
                      htmlFor={`passportNumber-${activeMemberIndex}`}
                      className="font-medium text-gray-700"
                    >
                      Passport Number *
                    </Label>
                  </div>
                  <Input
                    id={`passportNumber-${activeMemberIndex}`}
                    value={getFieldValue("passportNumber") || ""}
                    onChange={(e) =>
                      handleInputChange("passportNumber", e.target.value)
                    }
                    placeholder="Enter passport number"
                    className={cn(
                      "h-10 border-gray-300 focus:border-blue-500 focus:ring-blue-500",
                    )}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <Label
                      htmlFor={`passportPlaceIssued-${activeMemberIndex}`}
                      className="font-medium text-gray-700"
                    >
                      Place Issued *
                    </Label>
                  </div>
                  <Input
                    id={`passportPlaceIssued-${activeMemberIndex}`}
                    value={getFieldValue("passportPlaceIssued") || ""}
                    onChange={(e) =>
                      handleInputChange("passportPlaceIssued", e.target.value)
                    }
                    placeholder="e.g., New York Passport Agency"
                    className={cn(
                      "h-10 border-gray-300 focus:border-blue-500 focus:ring-blue-500",
                    )}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <Label
                      htmlFor={`passportDateIssued-${activeMemberIndex}`}
                      className="font-medium text-gray-700"
                    >
                      Date Issued *
                    </Label>
                  </div>
                  <DatePicker
                    selected={
                      getFieldValue("passportDateIssued") &&
                        !isNaN(
                          new Date(getFieldValue("passportDateIssued")).getTime(),
                        )
                        ? new Date(getFieldValue("passportDateIssued"))
                        : null
                    }
                    onChange={(date: Date | null) => {
                      if (!date || isNaN(date.getTime())) return;

                      const yyyy = date.getFullYear();
                      const mm = String(date.getMonth() + 1).padStart(2, "0");
                      const dd = String(date.getDate()).padStart(2, "0");

                      handleDateChange(
                        "passportDateIssued",
                        `${yyyy}-${mm}-${dd}`,
                      );
                    }}
                    onChangeRaw={(e?: React.SyntheticEvent<any>) => {
                      if (!e) return;

                      const input = e.target as HTMLInputElement | null;
                      if (!input) return;

                      const value = input.value;
                      if (!value) return;

                      const parts = value.split("/");
                      if (parts.length !== 3) return;

                      const [dd, mm, yyyy] = parts;

                      if (
                        dd.length === 2 &&
                        mm.length === 2 &&
                        yyyy.length === 4
                      ) {
                        const iso = `${yyyy}-${mm}-${dd}`;
                        const parsed = new Date(iso);

                        if (!isNaN(parsed.getTime())) {
                          handleDateChange("passportDateIssued", iso);
                        }
                      }
                    }}
                    showYearDropdown
                    showMonthDropdown
                    dropdownMode="select"
                    dateFormat="dd/MM/yyyy"
                    placeholderText="Select date issued"
                    className="h-10 w-full px-3 border border-gray-300 rounded-md focus:border-blue-500 focus:ring-blue-500"
                    maxDate={getMaxDate()}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <Label
                      htmlFor={`passportDateExpiry-${activeMemberIndex}`}
                      className="font-medium text-gray-700"
                    >
                      Date of Expiry *
                    </Label>
                    <span className="text-xs text-gray-500 ml-2">
                      (Must be at least 18 months from today)
                    </span>
                  </div>
                  <DatePicker
                    selected={
                      getFieldValue("passportDateExpiry") &&
                        !isNaN(
                          new Date(getFieldValue("passportDateExpiry")).getTime(),
                        )
                        ? new Date(getFieldValue("passportDateExpiry"))
                        : null
                    }
                    onChange={(date: Date | null) => {
                      if (!date || isNaN(date.getTime())) return;

                      const yyyy = date.getFullYear();
                      const mm = String(date.getMonth() + 1).padStart(2, "0");
                      const dd = String(date.getDate()).padStart(2, "0");

                      handleDateChange(
                        "passportDateExpiry",
                        `${yyyy}-${mm}-${dd}`,
                      );
                    }}
                    onChangeRaw={(e?: React.SyntheticEvent<any>) => {
                      if (!e) return;

                      const input = e.target as HTMLInputElement | null;
                      if (!input) return;

                      const value = input.value;
                      if (!value) return;

                      const parts = value.split("/");
                      if (parts.length !== 3) return;

                      const [dd, mm, yyyy] = parts;

                      if (
                        dd.length === 2 &&
                        mm.length === 2 &&
                        yyyy.length === 4
                      ) {
                        const iso = `${yyyy}-${mm}-${dd}`;
                        const parsed = new Date(iso);

                        if (!isNaN(parsed.getTime())) {
                          handleDateChange("passportDateExpiry", iso);
                        }
                      }
                    }}
                    showYearDropdown
                    showMonthDropdown
                    dropdownMode="select"
                    dateFormat="dd/MM/yyyy"
                    placeholderText="Select date expiry"
                    className="h-10 w-full px-3 border border-gray-300 rounded-md focus:border-blue-500 focus:ring-blue-500"
                    minDate={getMinExpiryDate()} // Updated to 18 months from now
                  />
                </div>
              </div>

              {dateError && (
                <div className="col-span-2">
                  <Alert className="bg-red-50 border-red-200">
                    <AlertCircle className="h-4 w-4 text-red-600" />
                    <AlertDescription className="text-red-700 text-sm">
                      {dateError}
                    </AlertDescription>
                  </Alert>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <Label
                      htmlFor={`passportNationality-${activeMemberIndex}`}
                      className="font-medium text-gray-700"
                    >
                      Nationality *
                    </Label>
                  </div>
                  <div className="relative">
                    <Globe className="absolute left-3 top-3 h-4 w-4 text-gray-400 pointer-events-none" />
                    <select
                      id={`passportNationality-${activeMemberIndex}`}
                      value={getFieldValue("passportNationality") || ""}
                      onChange={(e) => handleNationalityChange(e.target.value)}
                      className={cn(
                        "w-full pl-10 pr-10 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition appearance-none bg-white h-10",
                      )}
                    >
                      <option value="">Select your nationality</option>
                      {nationalityOptions.map((option) => (
                        <option key={option.code} value={option.label}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-3 top-3 h-4 w-4 text-gray-400 pointer-events-none" />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <Label
                      htmlFor={`passportFullName-${activeMemberIndex}`}
                      className="font-medium text-gray-700"
                    >
                      Full Name (as shown in passport) *
                    </Label>
                  </div>
                  <Input
                    id={`passportFullName-${activeMemberIndex}`}
                    value={getFieldValue("passportFullName") || ""}
                    onChange={(e) =>
                      handleInputChange("passportFullName", e.target.value)
                    }
                    placeholder="As shown in passport"
                    className="h-10 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="font-medium text-gray-700">Gender *</Label>
                  <select
                    value={getFieldValue("gender") || ""}
                    onChange={(e) =>
                      handleSelectChange("gender", e.target.value)
                    }
                    className="w-full h-10 pl-3 pr-10 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                  >
                    <option value="">Select gender</option>
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <Label className="font-medium text-gray-700">
                    Date of Birth *
                  </Label>
                  <DatePicker
                    selected={
                      getFieldValue("dateOfBirth")
                        ? parseLocalDate(getFieldValue("dateOfBirth"))
                        : null
                    }
                    onChange={(date: Date | null) => {
                      if (!date || isNaN(date.getTime())) return;

                      const yyyy = date.getFullYear();
                      const mm = String(date.getMonth() + 1).padStart(2, "0");
                      const dd = String(date.getDate()).padStart(2, "0");

                      handleDateChange("dateOfBirth", `${yyyy}-${mm}-${dd}`);
                    }}
                    onChangeRaw={(e?: React.SyntheticEvent<any>) => {
                      if (!e) return;

                      const input = e.target as HTMLInputElement | null;
                      if (!input) return;

                      const value = input.value;
                      if (!value) return;

                      const parts = value.split("/");
                      if (parts.length !== 3) return;

                      const [dd, mm, yyyy] = parts;

                      if (
                        dd.length === 2 &&
                        mm.length === 2 &&
                        yyyy.length === 4
                      ) {
                        const iso = `${yyyy}-${mm}-${dd}`;
                        const parsed = new Date(iso);

                        if (!isNaN(parsed.getTime())) {
                          handleDateChange("dateOfBirth", iso);
                        }
                      }
                    }}
                    showYearDropdown
                    showMonthDropdown
                    dropdownMode="select"
                    dateFormat="dd/MM/yyyy"
                    placeholderText="Select date of birth"
                    className="h-10 w-full px-3 border border-gray-300 rounded-md focus:border-blue-500 focus:ring-blue-500"
                    maxDate={getMaxDate()}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <Label
                      htmlFor={`applicantHeight-${activeMemberIndex}`}
                      className="font-medium text-gray-700"
                    >
                      Applicant Height (in cm) *
                    </Label>
                  </div>
                  <Input
                    id={`applicantHeight-${activeMemberIndex}`}
                    value={getFieldValue("applicantHeight") || ""}
                    onChange={(e) =>
                      handleInputChange("applicantHeight", e.target.value)
                    }
                    type="number"
                    placeholder="Height in centimeters"
                    className="h-10 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <Label
                      htmlFor={`identificationMarks-${activeMemberIndex}`}
                      className="font-medium text-gray-700"
                    >
                      Identification Marks or Peculiarities (Optional)
                    </Label>
                  </div>
                  <Input
                    id={`identificationMarks-${activeMemberIndex}`}
                    value={getFieldValue("identificationMarks") || ""}
                    onChange={(e) =>
                      handleInputChange("identificationMarks", e.target.value)
                    }
                    placeholder="Scars, tattoos, etc. (Optional)"
                    className="h-10 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor={`passportComments-${activeMemberIndex}`}
                  className="font-medium text-gray-700"
                >
                  Passport Comments (Optional)
                </Label>
                <Input
                  id={`passportComments-${activeMemberIndex}`}
                  value={getFieldValue("passportComments") || ""}
                  onChange={(e) =>
                    handleInputChange("passportComments", e.target.value)
                  }
                  placeholder="Additional comments about the passport (Optional)"
                  className="h-10 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                />
              </div>

              {/* Employment Visa References - Repeatable (Optional) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="font-medium text-gray-700">
                    Country of Employment & Visa Reference Number (Optional)
                  </Label>
                  <div className="flex gap-2">
                    {(activeVisaItem.employmentVisaReferences || []).length >
                      0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={clearAllEmploymentVisaReferences}
                        className="h-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1" />
                        Clear All
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addEmploymentVisaReference}
                      className="h-8 border-blue-200 hover:bg-blue-50"
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" />
                      Add
                    </Button>
                  </div>
                </div>

                {(activeVisaItem.employmentVisaReferences || []).map(
                  (reference: EmploymentVisaReference, index: number) => (
                    <div
                      key={`${activeMemberIndex}-employment-visa-${index}`}
                      className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 border border-blue-100 rounded-md bg-white"
                    >
                      <div className="space-y-2">
                        <Label
                          htmlFor={`countryOfEmployment-${activeMemberIndex}-${index}`}
                          className="text-sm text-gray-700"
                        >
                          Country of Employment
                        </Label>
                        <div className="relative">
                          <Globe className="absolute left-3 top-2.5 h-4 w-4 text-gray-400 pointer-events-none" />
                          <select
                            id={`countryOfEmployment-${activeMemberIndex}-${index}`}
                            value={reference.countryOfEmployment}
                            onChange={(e) =>
                              handleEmploymentVisaReferenceChange(
                                index,
                                "countryOfEmployment",
                                e.target.value,
                              )
                            }
                            className="w-full pl-10 pr-10 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition appearance-none bg-white h-9"
                          >
                            <option value="">Select country of employment</option>
                            {nationality.map((option) => (
                              <option key={option.code} value={option.value}>
                                {option.value}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="absolute right-3 top-2.5 h-4 w-4 text-gray-400 pointer-events-none" />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label
                            htmlFor={`visaReferenceNumber-${activeMemberIndex}-${index}`}
                            className="text-sm text-gray-700"
                          >
                            Visa Reference Number
                          </Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              removeEmploymentVisaReference(index)
                            }
                            className="h-6 w-6 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Input
                          id={`visaReferenceNumber-${activeMemberIndex}-${index}`}
                          value={reference.visaReferenceNumber}
                          onChange={(e) =>
                            handleEmploymentVisaReferenceChange(
                              index,
                              "visaReferenceNumber",
                              e.target.value,
                            )
                          }
                          placeholder="e.g., REF-2026-001"
                          className="h-9 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  ),
                )}
              </div>

              <div className="flex gap-10">
                {/* Arrival Date to Sri Lanka - Made Optional */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <Label
                      htmlFor={`arrivalDateToSriLanka-${activeMemberIndex}`}
                      className="font-medium text-gray-700"
                    >
                      Arrival Date to Sri Lanka (Optional)
                    </Label>
                  </div>
                  <DatePicker
                    selected={
                      getFieldValue("arrivalDateToSriLanka") &&
                        !isNaN(
                          new Date(
                            getFieldValue("arrivalDateToSriLanka"),
                          ).getTime(),
                        )
                        ? new Date(getFieldValue("arrivalDateToSriLanka"))
                        : null
                    }
                    onChange={(date: Date | null) => {
                      if (!date || isNaN(date.getTime())) return;

                      const yyyy = date.getFullYear();
                      const mm = String(date.getMonth() + 1).padStart(2, "0");
                      const dd = String(date.getDate()).padStart(2, "0");

                      handleDateChange(
                        "arrivalDateToSriLanka",
                        `${yyyy}-${mm}-${dd}`,
                      );
                    }}
                    onChangeRaw={(e?: React.SyntheticEvent<any>) => {
                      if (!e) return;

                      const input = e.target as HTMLInputElement | null;
                      if (!input) return;

                      const value = input.value;
                      if (!value) return;

                      const parts = value.split("/");
                      if (parts.length !== 3) return;

                      const [dd, mm, yyyy] = parts;

                      if (
                        dd.length === 2 &&
                        mm.length === 2 &&
                        yyyy.length === 4
                      ) {
                        const iso = `${yyyy}-${mm}-${dd}`;
                        const parsed = new Date(iso);

                        if (!isNaN(parsed.getTime())) {
                          handleDateChange("arrivalDateToSriLanka", iso);
                        }
                      }
                    }}
                    showYearDropdown
                    showMonthDropdown
                    dropdownMode="select"
                    dateFormat="dd/MM/yyyy"
                    placeholderText="Select arrival date (Optional)"
                    className="h-10 w-full px-3 border border-gray-300 rounded-md focus:border-blue-500 focus:ring-blue-500"
                  />
                </div>

                {/* Departure Country - Made Optional with fixed selection */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <Label
                      htmlFor={`departureCountry-${activeMemberIndex}`}
                      className="font-medium text-gray-700"
                    >
                      Departure Country *
                    </Label>
                  </div>
                  <div className="relative">
                    <Globe className="absolute left-3 top-3 h-4 w-4 text-gray-400 pointer-events-none" />
                    <select
                      id={`departureCountry-${activeMemberIndex}`}
                      value={getFieldValue("departureCountry") || ""}
                      onChange={(e) =>
                        handleDepartureCountryChange(e.target.value)
                      }
                      className={cn(
                        "w-full pl-10 pr-10 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition appearance-none bg-white h-10",
                      )}
                    >
                      <option value="">Select departure country *</option>
                      {nationality.map((option) => (
                        <option key={option.code} value={option.value}>
                          {option.value}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-3 top-3 h-4 w-4 text-gray-400 pointer-events-none" />
                  </div>
                </div>

                {/* Embassy for the DIE Request Letter (PP-1373): Entry Visa, applicant only */}
                {activeVisaItem.entryType === EntryTypeEnum.ENTRY_VISA &&
                  activeVisaItem.relationWithCandidate === RelationWithCandidate.SELF && (
                    <EmbassySelect
                      country={getFieldValue("departureCountry") || undefined}
                      value={getFieldValue("embassyId")}
                      onChange={(id) => updateActiveItem("embassyId", id)}
                    />
                  )}
              </div>

              {/* Naturalization Section - Conditional Required */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="font-medium text-gray-700">
                    Naturalization {hasNaturalizationData() ? "" : "(Optional)"}
                  </Label>
                  {hasNaturalizationData() && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={clearNaturalization}
                      className="h-7 text-red-500 hover:text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" />
                      Clear Naturalization
                    </Button>
                  )}
                </div>
                <CardDescription className="text-gray-600 mb-2">
                  {hasNaturalizationData()
                    ? "All naturalization fields are required once you start filling"
                    : "Optional. If you fill any field, all three become required."}
                </CardDescription>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label
                      htmlFor={`naturalizationDate-${activeMemberIndex}`}
                      className={cn(
                        "text-sm",
                        hasNaturalizationData() && "font-medium text-gray-700",
                      )}
                    >
                      Date{" "}
                      {hasNaturalizationData() && (
                        <span className="text-red-500 ml-1">*</span>
                      )}
                    </Label>
                    <DatePicker
                      selected={
                        getFieldValue("naturalizationDate") &&
                          !isNaN(
                            new Date(
                              getFieldValue("naturalizationDate"),
                            ).getTime(),
                          )
                          ? new Date(getFieldValue("naturalizationDate"))
                          : null
                      }
                      onChange={(date: Date | null) => {
                        if (!date || isNaN(date.getTime())) return;

                        const yyyy = date.getFullYear();
                        const mm = String(date.getMonth() + 1).padStart(2, "0");
                        const dd = String(date.getDate()).padStart(2, "0");

                        handleNaturalizationChange(
                          "naturalizationDate",
                          `${yyyy}-${mm}-${dd}`,
                        );
                      }}
                      onChangeRaw={(e?: React.SyntheticEvent<any>) => {
                        if (!e) return;

                        const input = e.target as HTMLInputElement | null;
                        if (!input) return;

                        const value = input.value;
                        if (!value) return;

                        const parts = value.split("/");
                        if (parts.length !== 3) return;

                        const [dd, mm, yyyy] = parts;

                        if (
                          dd.length === 2 &&
                          mm.length === 2 &&
                          yyyy.length === 4
                        ) {
                          const iso = `${yyyy}-${mm}-${dd}`;
                          const parsed = new Date(iso);

                          if (!isNaN(parsed.getTime())) {
                            handleNaturalizationChange(
                              "naturalizationDate",
                              iso,
                            );
                          }
                        }
                      }}
                      showYearDropdown
                      showMonthDropdown
                      dropdownMode="select"
                      dateFormat="dd/MM/yyyy"
                      placeholderText={
                        hasNaturalizationData()
                          ? "Select naturalization date *"
                          : "Select naturalization date"
                      }
                      className={cn(
                        "h-10 w-full px-3 border rounded-md focus:border-blue-500 focus:ring-blue-500",
                        hasNaturalizationData() &&
                          !getFieldValue("naturalizationDate")
                          ? "border-red-300 bg-red-50"
                          : "border-gray-300",
                      )}
                      maxDate={getMaxDate()}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label
                      htmlFor={`naturalizationPlace-${activeMemberIndex}`}
                      className={cn(
                        "text-sm",
                        hasNaturalizationData() && "font-medium text-gray-700",
                      )}
                    >
                      Place{" "}
                      {hasNaturalizationData() && (
                        <span className="text-red-500 ml-1">*</span>
                      )}
                    </Label>
                    <Input
                      id={`naturalizationPlace-${activeMemberIndex}`}
                      value={getFieldValue("naturalizationPlace") || ""}
                      onChange={(e) =>
                        handleNaturalizationChange(
                          "naturalizationPlace",
                          e.target.value,
                        )
                      }
                      placeholder={
                        hasNaturalizationData() ? "Place *" : "Place (Optional)"
                      }
                      className={cn(
                        "h-10 border focus:border-blue-500 focus:ring-blue-500",
                        hasNaturalizationData() &&
                          !getFieldValue("naturalizationPlace")
                          ? "border-red-300 bg-red-50"
                          : "border-gray-300",
                      )}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label
                      htmlFor={`formerNationality-${activeMemberIndex}`}
                      className={cn(
                        "text-sm",
                        hasNaturalizationData() && "font-medium text-gray-700",
                      )}
                    >
                      Former Nationality{" "}
                      {hasNaturalizationData() && (
                        <span className="text-red-500 ml-1">*</span>
                      )}
                    </Label>
                    <Input
                      id={`formerNationality-${activeMemberIndex}`}
                      value={getFieldValue("formerNationality") || ""}
                      onChange={(e) =>
                        handleNaturalizationChange(
                          "formerNationality",
                          e.target.value,
                        )
                      }
                      placeholder={
                        hasNaturalizationData()
                          ? "Former Nationality *"
                          : "Former Nationality (Optional)"
                      }
                      className={cn(
                        "h-10 border focus:border-blue-500 focus:ring-blue-500",
                        hasNaturalizationData() &&
                          !getFieldValue("formerNationality")
                          ? "border-red-300 bg-red-50"
                          : "border-gray-300",
                      )}
                    />
                  </div>
                </div>

                {hasNaturalizationData() && (
                  <div className="mt-2">
                    {(!getFieldValue("naturalizationDate") ||
                      !getFieldValue("naturalizationPlace") ||
                      !getFieldValue("formerNationality")) && (
                        <Alert className="bg-amber-50 border-amber-200">
                          <AlertCircle className="h-4 w-4 text-amber-600" />
                          <AlertDescription className="text-amber-700 text-sm">
                            Please complete all naturalization fields or clear
                            them all.
                          </AlertDescription>
                        </Alert>
                      )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Entry Type Card - SHOWS ONLY RELEVANT FIELDS */}
          <Card className="border border-blue-100 bg-white">
            <CardHeader className="bg-blue-50 border-b border-blue-100">
              <CardTitle className="flex items-center gap-3 text-base">
                <div className="p-2 bg-white border border-blue-200 rounded-lg">
                  <Briefcase className="h-4 w-4 text-blue-600" />
                </div>
                <span className="font-semibold">Entry Type *</span>
              </CardTitle>
              <CardDescription className="text-gray-600">
                Select one entry type. Available options are based on{" "}
                {activeVisaItem.departureCountry
                  ? "departure country"
                  : "nationality"}
                .
                {activeMemberIndex === 0 && visaImmigration.length > 1 && (
                  <span className="text-blue-600 font-medium ml-1">
                    (Family members will use the same entry type)
                  </span>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6 pt-4">
              <div className="space-y-4">
                <Label className="font-medium text-gray-700">Entry Type</Label>
                <RadioGroup
                  value={activeVisaItem.entryType || EntryTypeEnum.NONE}
                  onValueChange={handleEntryTypeChange}
                  className="grid grid-cols-1 md:grid-cols-3 gap-3"
                >
                  <div
                    className={cn(
                      "flex items-center space-x-2 p-4 border rounded-lg transition-all",
                      isEntryTypeDisabled(EntryTypeEnum.LE)
                        ? "opacity-40 cursor-not-allowed bg-gray-100 border-gray-200"
                        : "cursor-pointer hover:bg-gray-50",
                      activeVisaItem.entryType === EntryTypeEnum.LE &&
                        !isEntryTypeDisabled(EntryTypeEnum.LE)
                        ? "border-blue-500 bg-blue-50"
                        : "",
                    )}
                  >
                    <RadioGroupItem
                      value={EntryTypeEnum.LE}
                      id="le"
                      disabled={isEntryTypeDisabled(EntryTypeEnum.LE)}
                      className={
                        isEntryTypeDisabled(EntryTypeEnum.LE)
                          ? "cursor-not-allowed opacity-40"
                          : ""
                      }
                    />
                    <Label
                      htmlFor="le"
                      className={cn(
                        "flex items-center gap-2 font-medium",
                        isEntryTypeDisabled(EntryTypeEnum.LE)
                          ? "text-gray-400 cursor-not-allowed"
                          : "text-gray-700 cursor-pointer",
                      )}
                    >
                      {activeVisaItem.entryType === EntryTypeEnum.LE &&
                        !isEntryTypeDisabled(EntryTypeEnum.LE) && (
                          <Check className="h-4 w-4 text-blue-500" />
                        )}
                      Landing Endorsement
                    </Label>
                  </div>

                  <div
                    className={cn(
                      "flex items-center space-x-2 p-4 border rounded-lg transition-all",
                      isEntryTypeDisabled(EntryTypeEnum.ENTRY_VISA)
                        ? "opacity-40 cursor-not-allowed bg-gray-100 border-gray-200"
                        : "cursor-pointer hover:bg-gray-50",
                      activeVisaItem.entryType === EntryTypeEnum.ENTRY_VISA &&
                        !isEntryTypeDisabled(EntryTypeEnum.ENTRY_VISA)
                        ? "border-blue-500 bg-blue-50"
                        : "",
                    )}
                  >
                    <RadioGroupItem
                      value={EntryTypeEnum.ENTRY_VISA}
                      id="ev"
                      disabled={isEntryTypeDisabled(EntryTypeEnum.ENTRY_VISA)}
                      className={
                        isEntryTypeDisabled(EntryTypeEnum.ENTRY_VISA)
                          ? "cursor-not-allowed opacity-40"
                          : ""
                      }
                    />
                    <Label
                      htmlFor="ev"
                      className={cn(
                        "flex items-center gap-2 font-medium",
                        isEntryTypeDisabled(EntryTypeEnum.ENTRY_VISA)
                          ? "text-gray-400 cursor-not-allowed"
                          : "text-gray-700 cursor-pointer",
                      )}
                    >
                      {activeVisaItem.entryType === EntryTypeEnum.ENTRY_VISA &&
                        !isEntryTypeDisabled(EntryTypeEnum.ENTRY_VISA) && (
                          <Check className="h-4 w-4 text-blue-500" />
                        )}
                      Entry Visa
                    </Label>
                  </div>

                  <div
                    className={cn(
                      "flex items-center space-x-2 p-4 border rounded-lg transition-all",
                      isEntryTypeDisabled(EntryTypeEnum.POEA)
                        ? "opacity-40 cursor-not-allowed bg-gray-100 border-gray-200"
                        : "cursor-pointer hover:bg-gray-50",
                      activeVisaItem.entryType === EntryTypeEnum.POEA &&
                        !isEntryTypeDisabled(EntryTypeEnum.POEA)
                        ? "border-blue-500 bg-blue-50"
                        : "",
                    )}
                  >
                    <RadioGroupItem
                      value={EntryTypeEnum.POEA}
                      id="poea"
                      disabled={isEntryTypeDisabled(EntryTypeEnum.POEA)}
                      className={
                        isEntryTypeDisabled(EntryTypeEnum.POEA)
                          ? "cursor-not-allowed opacity-40"
                          : ""
                      }
                    />
                    <Label
                      htmlFor="poea"
                      className={cn(
                        "flex items-center gap-2 font-medium",
                        isEntryTypeDisabled(EntryTypeEnum.POEA)
                          ? "text-gray-400 cursor-not-allowed"
                          : "text-gray-700 cursor-pointer",
                      )}
                    >
                      {activeVisaItem.entryType === EntryTypeEnum.POEA &&
                        !isEntryTypeDisabled(EntryTypeEnum.POEA) && (
                          <Check className="h-4 w-4 text-blue-500" />
                        )}
                      POEA
                    </Label>
                  </div>
                </RadioGroup>

                <EntryTypeInfoMessage />

                {(activeVisaItem.departureCountry ||
                  activeVisaItem.passportNationality ||
                  mainNationality) && (
                    <Alert className="bg-blue-50 border-blue-200">
                      <AlertCircle className="h-4 w-4 text-blue-600" />
                      <AlertDescription className="text-blue-700 text-sm">
                        {(() => {
                          const { country, nationality } =
                            getCurrentCountryForEntryType(activeVisaItem);

                          // Check if this is the Filipino/Philippines combination where
                          // the client has opted out of mandatory POEA
                          const isFilipinoDeparting =
                            nationality === POEA_NATIONALITY &&
                            (!activeVisaItem.departureCountry ||
                              country === POEA_DEPARTURE_COUNTRY);

                          if (!requirePOEAForFilipinos && isFilipinoDeparting) {
                            const basis = !activeVisaItem.departureCountry
                              ? `nationality (${nationality})`
                              : `departure country (${country}) and nationality (${nationality})`;
                            return `Based on ${basis}: Client preference. Any entry type could be selected.`;
                          }

                          let requiredType = "Landing Endorsement";

                          if (!activeVisaItem.departureCountry) {
                            // When no departure country, determine by nationality only
                            if (
                              nationality === POEA_NATIONALITY &&
                              requirePOEAForFilipinos
                            ) {
                              requiredType = "POEA";
                            } else if (
                              ENTRY_VISA_NATIONALITIES.includes(nationality)
                            ) {
                              requiredType = "Entry Visa";
                            }
                          } else {
                            // With departure country, check both
                            if (
                              requirePOEAForFilipinos &&
                              nationality === POEA_NATIONALITY &&
                              country === POEA_DEPARTURE_COUNTRY
                            ) {
                              requiredType = "POEA";
                            } else {
                              const nationalityIndex =
                                ENTRY_VISA_NATIONALITIES.indexOf(nationality);
                              if (nationalityIndex !== -1) {
                                const expectedDepartureCountry =
                                  ENTRY_VISA_DEPARTURE_COUNTRIES[
                                  nationalityIndex
                                  ];
                                if (country === expectedDepartureCountry) {
                                  requiredType = "Entry Visa";
                                }
                              }
                            }
                          }

                          let message = !activeVisaItem.departureCountry
                            ? `Based on nationality (${nationality})`
                            : `Based on departure country (${country}) and nationality (${nationality})`;

                          return `${message}, required entry type: ${requiredType}`;
                        })()}
                      </AlertDescription>
                    </Alert>
                  )}
              </div>

              {activeVisaItem.entryType === EntryTypeEnum.LE && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4 p-4 border border-blue-100 rounded-lg bg-blue-50/30"
                >
                  <h4 className="font-medium text-gray-700 border-l-4 border-blue-500 pl-3">
                    Landing Endorsement Details
                  </h4>

                  <div className="space-y-4">
                    <div className="space-y-3">
                      <Label className="font-medium text-sm text-gray-700">
                        Landing Endorsement Type *
                      </Label>
                      <RadioGroup
                        value={
                          (activeVisaItem as LEVisaItem)
                            .landingEndorsementType || ""
                        }
                        onValueChange={(value) =>
                          handleSelectChange(
                            "landingEndorsementType" as keyof VisaImmigrationItem,
                            value,
                          )
                        }
                        className="flex gap-4"
                      >
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem
                            value={LandingEndorsementType.FIRST_ISSUANCE}
                            id="first-issuance"
                          />
                          <Label
                            htmlFor="first-issuance"
                            className="text-sm text-gray-700 cursor-pointer"
                          >
                            First Issuance
                          </Label>
                        </div>
                        {/* <div className="flex items-center space-x-2">
                          <RadioGroupItem
                            value={LandingEndorsementType.REAPPLY}
                            id="reapply"
                          />
                          <Label
                            htmlFor="reapply"
                            className="text-sm text-gray-700 cursor-pointer"
                          >
                            Reapply
                          </Label>
                        </div> */}
                      </RadioGroup>
                    </div>
                  </div>
                </motion.div>
              )}

              {(activeVisaItem.entryType === EntryTypeEnum.ENTRY_VISA ||
                activeVisaItem.entryType === EntryTypeEnum.POEA) && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    className="p-4 border border-blue-100 rounded-lg bg-blue-50/30"
                  >
                    <p className="text-sm text-gray-700">
                      No additional information required for{" "}
                      {activeVisaItem.entryType} entry type.
                    </p>
                  </motion.div>
                )}
            </CardContent>
          </Card>

          {/* Previous Passports Card */}
          <Card className="border border-blue-100 bg-white">
            <CardHeader className="bg-blue-50 border-b border-blue-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-white border border-blue-200 rounded-lg">
                    <FileText className="h-4 w-4 text-blue-600" />
                  </div>
                  <CardTitle className="text-base font-semibold">
                    Previous Passport Details (Optional)
                  </CardTitle>
                </div>
                <div className="flex gap-2">
                  {(activeVisaItem.previousPassports || []).length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={clearAllPreviousPassports}
                      className="h-8 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" />
                      Clear All
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addPreviousPassport}
                    className="h-8 border-blue-200 hover:bg-blue-50"
                  >
                    Add Passport
                  </Button>
                </div>
              </div>
              <CardDescription className="text-gray-600">
                Add previous passport information if applicable. Optional
                section.
              </CardDescription>
            </CardHeader>

            {(activeVisaItem.previousPassports || []).length > 0 && (
              <CardContent className="space-y-4 pt-4">
                {(activeVisaItem.previousPassports || []).map(
                  (passport: PreviousPassport, index: number) => (
                    <motion.div
                      key={`${activeMemberIndex}-passport-${index}`}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-4 border border-blue-100 rounded-md bg-white space-y-4 relative"
                    >
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-3">
                          <div className="p-1.5 bg-blue-50 rounded">
                            <FileText className="h-3.5 w-3.5 text-blue-500" />
                          </div>
                          <h4 className="font-medium text-gray-700">
                            Previous Passport #{index + 1}
                          </h4>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => removePreviousPassport(index)}
                          className="h-7 text-red-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label
                            htmlFor={`previousPassportNumber-${activeMemberIndex}-${index}`}
                            className="text-sm text-gray-700"
                          >
                            Passport Number
                          </Label>
                          <Input
                            id={`previousPassportNumber-${activeMemberIndex}-${index}`}
                            value={passport.passportNumber}
                            onChange={(e) =>
                              handlePreviousPassportChange(
                                index,
                                "passportNumber",
                                e.target.value,
                              )
                            }
                            placeholder="Previous passport number"
                            className="h-9 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label
                            htmlFor={`previousPassportDateIssued-${activeMemberIndex}-${index}`}
                            className="text-sm text-gray-700"
                          >
                            Date Issued
                          </Label>
                          <DatePicker
                            selected={
                              passport.dateIssued &&
                                !isNaN(new Date(passport.dateIssued).getTime())
                                ? new Date(passport.dateIssued)
                                : null
                            }
                            onChange={(date: Date | null) => {
                              if (!date || isNaN(date.getTime())) return;

                              const yyyy = date.getFullYear();
                              const mm = String(date.getMonth() + 1).padStart(
                                2,
                                "0",
                              );
                              const dd = String(date.getDate()).padStart(
                                2,
                                "0",
                              );

                              handlePreviousPassportChange(
                                index,
                                "dateIssued",
                                `${yyyy}-${mm}-${dd}`,
                              );
                            }}
                            onChangeRaw={(e?: React.SyntheticEvent<any>) => {
                              if (!e) return;

                              const input = e.target as HTMLInputElement | null;
                              if (!input) return;

                              const value = input.value;
                              if (!value) return;

                              const parts = value.split("/");
                              if (parts.length !== 3) return;

                              const [dd, mm, yyyy] = parts;

                              if (
                                dd.length === 2 &&
                                mm.length === 2 &&
                                yyyy.length === 4
                              ) {
                                const iso = `${yyyy}-${mm}-${dd}`;
                                const parsed = new Date(iso);

                                if (!isNaN(parsed.getTime())) {
                                  handlePreviousPassportChange(
                                    index,
                                    "dateIssued",
                                    iso,
                                  );
                                }
                              }
                            }}
                            showYearDropdown
                            showMonthDropdown
                            dropdownMode="select"
                            dateFormat="dd/MM/yyyy"
                            placeholderText="Select date issued"
                            className={cn(
                              "h-9 w-full px-3 border rounded-md focus:border-blue-500 focus:ring-blue-500",
                              previousPassportDateErrors[index]
                                ? "border-red-500 bg-red-50"
                                : "border-gray-300",
                            )}
                            maxDate={getMaxDate()}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label
                            htmlFor={`previousPassportDateExpiry-${activeMemberIndex}-${index}`}
                            className="text-sm text-gray-700"
                          >
                            Date Expiry
                          </Label>
                          <DatePicker
                            selected={
                              passport.dateExpiry &&
                                !isNaN(new Date(passport.dateExpiry).getTime())
                                ? new Date(passport.dateExpiry)
                                : null
                            }
                            onChange={(date: Date | null) => {
                              if (!date || isNaN(date.getTime())) return;

                              const yyyy = date.getFullYear();
                              const mm = String(date.getMonth() + 1).padStart(
                                2,
                                "0",
                              );
                              const dd = String(date.getDate()).padStart(
                                2,
                                "0",
                              );

                              handlePreviousPassportChange(
                                index,
                                "dateExpiry",
                                `${yyyy}-${mm}-${dd}`,
                              );
                            }}
                            onChangeRaw={(e?: React.SyntheticEvent<any>) => {
                              if (!e) return;

                              const input = e.target as HTMLInputElement | null;
                              if (!input) return;

                              const value = input.value;
                              if (!value) return;

                              const parts = value.split("/");
                              if (parts.length !== 3) return;

                              const [dd, mm, yyyy] = parts;

                              if (
                                dd.length === 2 &&
                                mm.length === 2 &&
                                yyyy.length === 4
                              ) {
                                const iso = `${yyyy}-${mm}-${dd}`;
                                const parsed = new Date(iso);

                                if (!isNaN(parsed.getTime())) {
                                  handlePreviousPassportChange(
                                    index,
                                    "dateExpiry",
                                    iso,
                                  );
                                }
                              }
                            }}
                            showYearDropdown
                            showMonthDropdown
                            dropdownMode="select"
                            dateFormat="dd/MM/yyyy"
                            placeholderText="Select expiry date"
                            className={cn(
                              "h-9 w-full px-3 border rounded-md focus:border-blue-500 focus:ring-blue-500",
                              previousPassportDateErrors[index]
                                ? "border-red-500 bg-red-50"
                                : "border-gray-300",
                            )}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label
                            htmlFor={`previousPassportPlaceIssued-${activeMemberIndex}-${index}`}
                            className="text-sm text-gray-700"
                          >
                            Place Issued
                          </Label>
                          <Input
                            id={`previousPassportPlaceIssued-${activeMemberIndex}-${index}`}
                            value={passport.placeIssued}
                            onChange={(e) =>
                              handlePreviousPassportChange(
                                index,
                                "placeIssued",
                                e.target.value,
                              )
                            }
                            placeholder="Place of issuance"
                            className="h-9 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                          />
                        </div>
                      </div>

                      {previousPassportDateErrors[index] && (
                        <div className="mt-2">
                          <Alert className="bg-red-50 border-red-200 py-2">
                            <AlertCircle className="h-3 w-3 text-red-600" />
                            <AlertDescription className="text-red-700 text-xs">
                              {previousPassportDateErrors[index]}
                            </AlertDescription>
                          </Alert>
                        </div>
                      )}
                    </motion.div>
                  ),
                )}

                {(activeVisaItem.previousPassports || []).length > 0 && (
                  <div className="flex justify-center pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addPreviousPassport}
                      className="border-blue-200 hover:bg-blue-50"
                    >
                      Add Another Passport
                    </Button>
                  </div>
                )}
              </CardContent>
            )}
          </Card>

          {/* Previous Residence Visas Card */}
          <Card className="border border-blue-100 bg-white">
            <CardHeader className="bg-blue-50 border-b border-blue-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-white border border-blue-200 rounded-lg">
                    <FileText className="h-4 w-4 text-blue-600" />
                  </div>
                  <CardTitle className="text-base font-semibold">
                    Previous Residence Visa Details (Optional)
                  </CardTitle>
                </div>
                <div className="flex gap-2">
                  {(activeVisaItem.previousResidenceVisas || []).length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={clearAllPreviousVisas}
                      className="h-8 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" />
                      Clear All
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addPreviousVisa}
                    className="h-8 border-blue-200 hover:bg-blue-50"
                  >
                    Add Visa
                  </Button>
                </div>
              </div>
              <CardDescription className="text-gray-600">
                Add previous residence visa information if applicable. Optional
                section.
              </CardDescription>
            </CardHeader>

            {(activeVisaItem.previousResidenceVisas || []).length > 0 && (
              <CardContent className="space-y-4 pt-4">
                {(activeVisaItem.previousResidenceVisas || []).map(
                  (visa: PreviousVisa, index: number) => (
                    <motion.div
                      key={`${activeMemberIndex}-visa-${index}`}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-4 border border-blue-100 rounded-md bg-white space-y-4 relative"
                    >
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-3">
                          <div className="p-1.5 bg-blue-50 rounded">
                            <FileText className="h-3.5 w-3.5 text-blue-500" />
                          </div>
                          <h4 className="font-medium text-gray-700">
                            Previous Visa #{index + 1}
                          </h4>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => removePreviousVisa(index)}
                          className="h-7 text-red-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-2">
                          <Label
                            htmlFor={`previousVisaNumber-${activeMemberIndex}-${index}`}
                            className="text-sm text-gray-700"
                          >
                            Visa Number
                          </Label>
                          <Input
                            id={`previousVisaNumber-${activeMemberIndex}-${index}`}
                            value={visa.visaNumber}
                            onChange={(e) =>
                              handlePreviousVisaChange(
                                index,
                                "visaNumber",
                                e.target.value,
                              )
                            }
                            placeholder="Previous visa number"
                            className="h-9 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label
                            htmlFor={`previousVisaIssuedDate-${activeMemberIndex}-${index}`}
                            className="text-sm text-gray-700"
                          >
                            Issued Date
                          </Label>
                          <DatePicker
                            selected={
                              visa.issuedDate &&
                                !isNaN(new Date(visa.issuedDate).getTime())
                                ? new Date(visa.issuedDate)
                                : null
                            }
                            onChange={(date: Date | null) => {
                              if (!date || isNaN(date.getTime())) return;

                              const yyyy = date.getFullYear();
                              const mm = String(date.getMonth() + 1).padStart(
                                2,
                                "0",
                              );
                              const dd = String(date.getDate()).padStart(
                                2,
                                "0",
                              );

                              handlePreviousVisaChange(
                                index,
                                "issuedDate",
                                `${yyyy}-${mm}-${dd}`,
                              );
                            }}
                            onChangeRaw={(e?: React.SyntheticEvent<any>) => {
                              if (!e) return;

                              const input = e.target as HTMLInputElement | null;
                              if (!input) return;

                              const value = input.value;
                              if (!value) return;

                              const parts = value.split("/");
                              if (parts.length !== 3) return;

                              const [dd, mm, yyyy] = parts;

                              if (
                                dd.length === 2 &&
                                mm.length === 2 &&
                                yyyy.length === 4
                              ) {
                                const iso = `${yyyy}-${mm}-${dd}`;
                                const parsed = new Date(iso);

                                if (!isNaN(parsed.getTime())) {
                                  handlePreviousVisaChange(
                                    index,
                                    "issuedDate",
                                    iso,
                                  );
                                }
                              }
                            }}
                            showYearDropdown
                            showMonthDropdown
                            dropdownMode="select"
                            dateFormat="dd/MM/yyyy"
                            placeholderText="Select issued date"
                            className={cn(
                              "h-9 w-full px-3 border rounded-md focus:border-blue-500 focus:ring-blue-500",
                              previousVisaDateErrors[index]
                                ? "border-red-500 bg-red-50"
                                : "border-gray-300",
                            )}
                            maxDate={getMaxDate()}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label
                            htmlFor={`previousVisaExpiryDate-${activeMemberIndex}-${index}`}
                            className="text-sm text-gray-700"
                          >
                            Expiry Date
                          </Label>
                          <DatePicker
                            selected={
                              visa.expiryDate &&
                                !isNaN(new Date(visa.expiryDate).getTime())
                                ? new Date(visa.expiryDate)
                                : null
                            }
                            onChange={(date: Date | null) => {
                              if (!date || isNaN(date.getTime())) return;

                              const yyyy = date.getFullYear();
                              const mm = String(date.getMonth() + 1).padStart(
                                2,
                                "0",
                              );
                              const dd = String(date.getDate()).padStart(
                                2,
                                "0",
                              );

                              handlePreviousVisaChange(
                                index,
                                "expiryDate",
                                `${yyyy}-${mm}-${dd}`,
                              );
                            }}
                            onChangeRaw={(e?: React.SyntheticEvent<any>) => {
                              if (!e) return;

                              const input = e.target as HTMLInputElement | null;
                              if (!input) return;

                              const value = input.value;
                              if (!value) return;

                              const parts = value.split("/");
                              if (parts.length !== 3) return;

                              const [dd, mm, yyyy] = parts;

                              if (
                                dd.length === 2 &&
                                mm.length === 2 &&
                                yyyy.length === 4
                              ) {
                                const iso = `${yyyy}-${mm}-${dd}`;
                                const parsed = new Date(iso);

                                if (!isNaN(parsed.getTime())) {
                                  handlePreviousVisaChange(
                                    index,
                                    "expiryDate",
                                    iso,
                                  );
                                }
                              }
                            }}
                            showYearDropdown
                            showMonthDropdown
                            dropdownMode="select"
                            dateFormat="dd/MM/yyyy"
                            placeholderText="Select expiry date"
                            className={cn(
                              "h-9 w-full px-3 border rounded-md focus:border-blue-500 focus:ring-blue-500",
                              previousVisaDateErrors[index]
                                ? "border-red-500 bg-red-50"
                                : "border-gray-300",
                            )}
                          />
                        </div>
                      </div>

                      {previousVisaDateErrors[index] && (
                        <div className="mt-2">
                          <Alert className="bg-red-50 border-red-200 py-2">
                            <AlertCircle className="h-3 w-3 text-red-600" />
                            <AlertDescription className="text-red-700 text-xs">
                              {previousVisaDateErrors[index]}
                            </AlertDescription>
                          </Alert>
                        </div>
                      )}
                    </motion.div>
                  ),
                )}

                {(activeVisaItem.previousResidenceVisas || []).length > 0 && (
                  <div className="flex justify-center pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addPreviousVisa}
                      className="border-blue-200 hover:bg-blue-50"
                    >
                      Add Another Visa
                    </Button>
                  </div>
                )}
              </CardContent>
            )}
          </Card>
        </CardContent>
      </Card>
    </motion.div>
  );
}
