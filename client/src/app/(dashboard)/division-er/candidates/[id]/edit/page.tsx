"use client";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import {
  ArrowLeft,
  Mail,
  Phone,
  Briefcase,
  User,
  AlertCircle,
  DollarSign,
  TrendingUp,
  Globe,
  Loader2,
  Save,
  FileText,
  Heart,
} from "lucide-react";
import type { Candidate } from "@/types/candidate";
import { normalizeAddressValue } from "@/utils/address";
import {
  getCandidateIdByDivision,
  updateCandidateIdByDivision,
} from "@/api/onboarding-division";
import {
  getActiveChangeRequestForCandidate,
  editAndAdvanceByCreator,
  type OfferLetterChangeType,
} from "@/api/offer-letter-change-requests";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import toast from "react-hot-toast";
import { extractId, slugify } from "@/utils/slug-id";
import PersonalInfoEdit from "../../../../../../../src/components/modules/division-er/candidate-onboarding-edit/PersonalInfoEdit";
import { validateDateOfBirth } from "@/components/modules/canididate-onboarding/validations/required-fields";
import EmploymentInfoEdit from "../../../../../../../src/components/modules/division-er/candidate-onboarding-edit/EmploymentInfoEdit";
import CompensationInfoEdit from "../../../../../../../src/components/modules/division-er/candidate-onboarding-edit/CompensationInfoEdit";
import VisaInfoEdit from "@/components/modules/division-er/candidate-onboarding-edit/VisaInfoEdit";
import DocumentSection, {
  type DocumentSectionHandle,
} from "@/components/modules/division-er/candidate-onboarding-edit/DocumentSection";
import {
  calculateContractEndDate,
  inferContractPeriodFromDates,
} from "@/lib/bulk-onboarding/employmentUtils";
import { sortTimelineNewestFirst } from "@/utils/onboarding-timeline";
import TimelineTab from "@/components/modules/division-head/details/TimelineTab";
import { hasDivisionHeadIncomingCorrection } from "@/utils/division-head-correction";
import HealthInfoEdit from "@/components/modules/division-er/candidate-onboarding-edit/HealthInfoEdit";

const VALID_EDIT_TABS = new Set([
  "personal",
  "employment",
  "compensation",
  "visa",
  "documents",
  "timeline",
]);

type PayRow = {
  allowanceType?: string;
  variableType?: string;
  amount?: string | number | null;
};

/** Saved allowance / variable pay rows → the checkbox + amount maps the Compensation form edits. */
function toPayFormState(
  rows: PayRow[] | null | undefined,
  typeKey: "allowanceType" | "variableType",
) {
  const types: Record<string, boolean> = {};
  const amounts: Record<string, string> = {};
  (rows ?? []).forEach((row) => {
    const type = row[typeKey];
    if (!type) return;
    types[type] = true;
    amounts[type] =
      row.amount === null || row.amount === undefined ? "" : String(row.amount);
  });
  return { types, amounts };
}

/** Checkbox + amount maps → the rows the update API expects (it replaces the saved rows with these). */
function toPayRows(
  types: Record<string, boolean | undefined> | undefined,
  amounts: Record<string, unknown> | undefined,
  typeKey: "allowanceType" | "variableType",
  currencyType: string,
) {
  return Object.entries(types ?? {})
    .filter(
      ([type, enabled]) =>
        enabled &&
        amounts?.[type] !== undefined &&
        amounts[type] !== null &&
        String(amounts[type]).trim() !== "",
    )
    .map(([type]) => ({
      [typeKey]: type,
      amount: String(amounts![type]).trim(),
      currencyType,
    }));
}

const CHANGE_TYPE_LABELS: Record<OfferLetterChangeType, string> = {
  DATE_OF_JOINING: "Date of Joining change",
  DESIGNATION: "Designation change",
  SALARY: "Salary change",
  CONTRACT_PERIOD: "Contract Period change",
  OTHER: "Other changes",
};

function safeText(v: any) {
  if (v === null || v === undefined || v === "") return "-";
  return String(v);
}

function initials(name: string) {
  if (!name) return "NA";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0]?.toUpperCase())
    .join("");
}

export default function CandidateEditPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const from = searchParams.get("from");
  const isDivisionHead =
    pathname.startsWith("/division-head") ||
    from?.startsWith("division-head") === true;
  const isCorrectionsFlow =
    isDivisionHead && from === "division-head-corrections";
  const editIntent = searchParams.get("edit");
  const urlTab = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState(
    urlTab && VALID_EDIT_TABS.has(urlTab) ? urlTab : "personal",
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [hasPendingDocuments, setHasPendingDocuments] = useState(false);
  const [liveDocCount, setLiveDocCount] = useState<number | null>(null);
  const documentSectionRef = useRef<DocumentSectionHandle>(null);
  const [changeRequest, setChangeRequest] = useState<{
    changeType?: OfferLetterChangeType | null;
    requestedDetails?: string | null;
  } | null>(null);

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    reset,
    formState: { errors, isDirty },
  } = useForm<Candidate>({
    defaultValues: candidate || {},
  });

  const formData = watch();

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const res = await getCandidateIdByDivision(params.id);
        const data = res?.data ?? res;
        setCandidate(data ?? null);
        reset(data ?? {});

        // contractEndDate is derived from commencementDate + a contract-period
        // bucket (6/12/24/36/48 months), but that derivation used to live only
        // inside the Employment tab's mount effect — so a stale/mis-formatted
        // stored value survived a save unless that tab was opened first.
        // Recompute it here so it's correct regardless of which tab is active.
        if (data?.commencementDate && data?.contractEndDate) {
          const period = inferContractPeriodFromDates(
            data.commencementDate,
            data.contractEndDate,
          );
          const recalculated = period
            ? calculateContractEndDate(data.commencementDate, period)
            : null;
          if (recalculated) {
            setValue("contractEndDate", recalculated);
          }
        }
      } catch (error) {
        console.error("Failed to load candidate:", error);
        setCandidate(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [params.id, reset, setValue]);

  // A candidate-initiated change request can land at either Division ER's or
  // Division Head's step, depending on who originally onboarded them — check
  // regardless of which role is viewing or how they navigated here.
  //
  // Deliberately does NOT skip based on isCorrectionsFlow: that flag is also
  // true when Division Head reaches this page via the "Corrections" list
  // (?from=division-head-corrections) — which our own change requests now
  // also surface in (see offerLetterChangeRequest.service.ts's
  // CHANGE_REQUEST_MARKER_ROLE). Skipping the fetch there caused Save to
  // silently fall through to the old updateCandidateIdByDivision endpoint
  // instead of editAndAdvanceByCreator. getActiveChangeRequestForCandidate
  // only ever returns non-null for an actual CandidateOfferLetterChangeRequest
  // row, so genuine staff-initiated corrections (which have no such row)
  // correctly get null here and keep their existing behavior untouched.
  useEffect(() => {
    (async () => {
      try {
        const res = await getActiveChangeRequestForCandidate(extractId(params.id));
        setChangeRequest(res?.success ? res.data : null);
      } catch {
        setChangeRequest(null);
      }
    })();
  }, [params.id]);

  const computed = useMemo(() => {
    if (!formData) return null;

    const status =
      formData.contractEndDate &&
      new Date(formData.contractEndDate) < new Date()
        ? "Inactive"
        : "Active";

    const onboardingStatus = formData.hrNo
      ? "Document Verification"
      : "Pending HR";

    const location =
      formData.workLocation ||
      `${safeText(formData.province)}, ${safeText(formData.countryOfResidence)}`;

    return {
      ...formData,
      __ui: {
        status,
        onboardingStatus,
        location,
      },
    };
  }, [formData]);

  function removeEmptyFields<T>(obj: T): T {
    if (Array.isArray(obj)) {
      const cleanedArray = obj
        .map((item) => removeEmptyFields(item))
        .filter(
          (item) =>
            item !== undefined &&
            item !== null &&
            item !== "" &&
            !(
              typeof item === "object" &&
              !Array.isArray(item) &&
              Object.keys(item).length === 0
            ),
        );

      //  Remove empty array
      return (cleanedArray.length > 0
        ? cleanedArray
        : undefined) as unknown as T;
    }

    if (typeof obj === "object" && obj !== null) {
      const cleaned: any = {};

      Object.entries(obj).forEach(([key, value]) => {
        const cleanedValue = removeEmptyFields(value);

        if (
          cleanedValue !== undefined &&
          cleanedValue !== null &&
          cleanedValue !== "" &&
          !(
            typeof cleanedValue === "object" &&
            !Array.isArray(cleanedValue) &&
            Object.keys(cleanedValue).length === 0
          )
        ) {
          cleaned[key] = cleanedValue;
        }
      });

      // 🔥 Remove empty object
      return Object.keys(cleaned).length > 0
        ? cleaned
        : (undefined as unknown as T);
    }

    return obj;
  }

  const canCorrectIncoming = hasDivisionHeadIncomingCorrection(candidate);

  const showSaveButton =
    (!isCorrectionsFlow || canCorrectIncoming) &&
    (!isCorrectionsFlow ||
      editIntent === "form" ||
      isDirty ||
      hasPendingDocuments);

  const onSave = async (data: Candidate) => {
    const dobValidation = validateDateOfBirth(data.dateOfBirth ?? "");
    if (!dobValidation.isValid) {
      toast.error(dobValidation.error || "Please enter a valid date of birth");
      return;
    }

    try {
      setSaving(true);

      if (isCorrectionsFlow && documentSectionRef.current) {
        await documentSectionRef.current.commitPendingUploads();
      }

      if (data.permanentAddress) data.permanentAddress = normalizeAddressValue(data.permanentAddress);
      if (data.residentialAddress) data.residentialAddress = normalizeAddressValue(data.residentialAddress);

      const cleanedPayload: any = removeEmptyFields(data);

      // The form edits allowances / variable pay as checkbox + amount maps;
      // the API expects them as arrays and replaces the saved rows with them.
      const currencyType = data.currencyType || "USD";
      cleanedPayload.allowances = toPayRows(
        data.allowanceTypes,
        data.allowanceAmounts,
        "allowanceType",
        currencyType,
      );
      cleanedPayload.variablePays = toPayRows(
        data.variableTypes,
        data.variableAmounts,
        "variableType",
        currencyType,
      );
      delete cleanedPayload.allowanceTypes;
      delete cleanedPayload.allowanceAmounts;
      delete cleanedPayload.variableTypes;
      delete cleanedPayload.variableAmounts;
      delete cleanedPayload.epfEtfDeduction;

      //  Pretty console log

      if (changeRequest) {
        const res = await editAndAdvanceByCreator(
          extractId(params.id),
          cleanedPayload as unknown as Record<string, unknown>,
        );
        toast.success(res?.message || "Updated and forwarded to the next step.");
      } else {
        await updateCandidateIdByDivision(extractId(params.id), cleanedPayload);
        toast.success("Candidate updated successfully!");
      }
      if (isDivisionHead) {
        if (from === "division-head-corrections") {
          router.push("/division-head/corrections");
        } else {
          router.push("/division-head/pending");
        }
      } else {
        const nameParam =
          searchParams.get("name") || slugify(cleanedPayload.fullName || "");
        router.push(
          `/division-er/candidates/${extractId(params.id)}?name=${encodeURIComponent(
            nameParam
          )}`
        );
      }
    } catch (error: any) {
      console.error("Failed to update candidate:", error);
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "Failed to update candidate. Please try again.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Active":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "Pending":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "Inactive":
        return "bg-rose-50 text-rose-700 border-rose-200";
      default:
        return "bg-gray-50 text-gray-700 border-gray-200";
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white p-6">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-gray-200 rounded w-48"></div>
          <div className="h-64 bg-gray-200 rounded-lg"></div>
        </div>
      </div>
    );
  }

  if (!computed || !candidate) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white p-6 space-y-6">
        <div className="text-center py-12">
          <div className="mx-auto w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mb-6">
            <AlertCircle className="h-12 w-12 text-gray-400" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            Candidate Not Found
          </h2>
          <p className="text-gray-600 mb-6">
            The candidate you're looking for doesn't exist or has been removed.
          </p>
          <Button onClick={() => router.back()} className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back to Candidates
          </Button>
        </div>
      </div>
    );
  }

  const documents = computed.documents ?? [];
  const profilePhotoDoc = documents.find(
    (d: { documentType?: string }) =>
      (d.documentType ?? "").toUpperCase().replace(/_/g, "-") ===
      "PROFILE-PHOTO",
  );
  const profilePhotoUrl = profilePhotoDoc?.fileUrl as string | undefined;
  const candidateId = extractId(params.id);
  const documentCount = documents.length;
  const sortedTimeline = sortTimelineNewestFirst(
    Array.isArray(computed.timeline) ? computed.timeline : [],
  );

  const handleBack = () => {
    if (isDivisionHead) {
      if (from === "division-head-corrections") {
        router.push("/division-head/corrections");
      } else {
        router.push("/division-head/pending");
      }
      return;
    }
    router.back();
  };

  // Skills & Education is filled by the candidate (local: after offer letter
  // acceptance, expat: after the General Contract is issued), and Health by
  // the local candidate after offer letter acceptance, so those tabs are
  // hidden here. Local shows personal, employment, compensation, documents,
  // timeline (5); expat shows personal, employment, compensation, health,
  // visa, documents, timeline (7).
  const tabsGridClass = candidate?.isExpat ? "md:grid-cols-7" : "md:grid-cols-5";

  return (
    <form
      onSubmit={handleSubmit(onSave)}
      className="min-h-screen bg-gray-50"
    >
      <fieldset
        disabled={isCorrectionsFlow && !canCorrectIncoming}
        className="border-0 p-0 m-0 min-w-0"
      >
      <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6 pb-12">
        {changeRequest && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4">
            <p className="text-sm font-semibold text-amber-900">
              Candidate requested a change
              {changeRequest.changeType
                ? `: ${CHANGE_TYPE_LABELS[changeRequest.changeType] ?? changeRequest.changeType}`
                : ""}
            </p>
            {changeRequest.requestedDetails && (
              <p className="mt-1 text-sm text-amber-800">
                {changeRequest.requestedDetails}
              </p>
            )}
            <p className="mt-2 text-xs text-amber-700">
              Update the relevant fields below, then Save to forward this for
              further review.
            </p>
          </div>
        )}
        {/* Header – matches Division ER candidate profile layout */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-6">
            <Avatar className="h-20 w-20 rounded-full border-4 border-white shadow-lg shrink-0">
              {profilePhotoUrl ? (
                <AvatarImage
                  src={profilePhotoUrl}
                  alt={safeText(computed.fullName)}
                  className="object-cover"
                />
              ) : null}
              <AvatarFallback className="rounded-full text-lg bg-gradient-to-br from-blue-500 to-indigo-600 text-white">
                {initials(computed.fullName)}
              </AvatarFallback>
            </Avatar>
            <div className="space-y-2">
              <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
                {safeText(computed.fullName)}
              </h1>
              <p className="text-sm text-gray-500">
                {computed.positionAppliedFor
                  ? safeText(computed.positionAppliedFor)
                  : "Position not specified"}
                {computed.email ? (
                  <>
                    {" "}
                    · {safeText(computed.email)}
                  </>
                ) : null}
              </p>
              {computed.contactNumber ? (
                <p className="text-xs text-gray-600">
                  {safeText(computed.contactNumber)}
                </p>
              ) : null}
              {isDivisionHead && isCorrectionsFlow && canCorrectIncoming && (
                <p className="text-xs text-violet-700 font-medium">
                  Update application details and documents, then save
                </p>
              )}
              {isDivisionHead && isCorrectionsFlow && !canCorrectIncoming && (
                <p className="text-xs text-gray-600 font-medium">
                  Corrections have been submitted. This application is read-only.
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={handleBack}
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
            {showSaveButton && (
              <Button
                type="submit"
                size="sm"
                className="gap-2 bg-blue-600 hover:bg-blue-700 text-white"
                disabled={saving}
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Changes
                  </>
                )}
              </Button>
            )}
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList
            className={`grid grid-cols-2 h-auto bg-gray-100 p-1 rounded-xl w-full ${tabsGridClass}`}
          >
            <TabsTrigger
              value="personal"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <User className="h-4 w-4 mr-2" />
              Personal
            </TabsTrigger>
            <TabsTrigger
              value="employment"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <Briefcase className="h-4 w-4 mr-2" />
              Employment
            </TabsTrigger>
            <TabsTrigger
              value="compensation"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <DollarSign className="h-4 w-4 mr-2" />
              Compensation
            </TabsTrigger>
            {candidate?.isExpat && (
              <TabsTrigger
                value="health"
                className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
              >
                <Heart className="h-4 w-4 mr-2" />
                Health
              </TabsTrigger>
            )}
            {candidate?.isExpat && (
              <TabsTrigger
                value="visa"
                className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
              >
                <Globe className="h-4 w-4 mr-2" />
                Visa
              </TabsTrigger>
            )}
            <TabsTrigger
              value="documents"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <FileText className="h-4 w-4 mr-2" />
              Documents
              {(liveDocCount ?? documentCount) > 0 ? ` (${liveDocCount ?? documentCount})` : ""}
            </TabsTrigger>
            <TabsTrigger
              value="timeline"
              className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
            >
              <TrendingUp className="h-4 w-4 mr-2" />
              Timeline
            </TabsTrigger>
          </TabsList>

          <div className="space-y-6">
                {/* Personal Tab */}
                <TabsContent value="personal">
                  <PersonalInfoEdit
                    register={register}
                    errors={errors}
                    control={control}
                    watch={watch}
                    setValue={setValue}
                    candidate={candidate}
                  />
                </TabsContent>

                {/* Employment Tab */}
                <TabsContent value="employment">
                  <EmploymentInfoEdit
                    register={register}
                    errors={errors}
                    control={control}
                    watch={watch}
                    setValue={setValue}
                    candidate={candidate}
                  />
                </TabsContent>

                {/* Compensation tab content - bank details are filled by the
                    candidate (local: after offer letter acceptance, expat:
                    after the General Contract is issued) */}
                <TabsContent value="compensation">
                  <CompensationInfoEdit
                    register={register}
                    errors={errors}
                    setValue={setValue}
                    watch={watch}
                  />
                </TabsContent>

                {/* Health tab content - local candidates fill this in after
                    offer letter acceptance */}
                {candidate?.isExpat && (
                  <TabsContent value="health">
                    <Card>
                      <CardHeader>
                        <CardTitle>Health Information</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <HealthInfoEdit
                          register={register}
                          errors={errors}
                          control={control}
                          watch={watch}
                          setValue={setValue}
                          candidate={candidate}
                        />
                      </CardContent>
                    </Card>
                  </TabsContent>
                )}

                {/* Visa Tab - only for expat candidates */}
                {candidate?.isExpat && (
                  <TabsContent value="visa">
                    <Card>
                      <CardHeader>
                        <CardTitle>Visa & Immigration Information</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <VisaInfoEdit
                          register={register}
                          watch={watch}
                          setValue={setValue}
                          control={control}
                        />
                      </CardContent>
                    </Card>
                  </TabsContent>
                )}

                <TabsContent value="documents" className="space-y-6">
                  <DocumentSection
                    ref={documentSectionRef}
                    candidateId={candidateId}
                    candidateName={safeText(computed.fullName)}
                    deferUpload={isCorrectionsFlow && canCorrectIncoming}
                    onPendingChange={setHasPendingDocuments}
                    onDocumentCountChange={setLiveDocCount}
                    allowUpload={!isCorrectionsFlow || canCorrectIncoming}
                    allowPoliceClearanceUpload={!!candidate?.isExpat}
                  />
                </TabsContent>

                {/* Timeline Tab */}
                <TabsContent value="timeline">
                  <TimelineTab timeline={sortedTimeline} data={candidate as any} />
                </TabsContent>
          </div>
        </Tabs>
      </div>
      </fieldset>
    </form>
  );
}
