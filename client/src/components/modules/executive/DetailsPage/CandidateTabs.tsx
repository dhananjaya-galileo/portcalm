// app/(dashboard)/executive/candidate-details/[id]/components/CandidateTabs.tsx
import React from "react";
import { formatAddress } from "@/utils/address";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  User,
  Briefcase,
  Mail,
  FileText,
  History,
  Calendar,
  MapPin,
  Heart,
  Star,
  Globe,
  ShieldCheck,
  CreditCard,
  Award,
  Building,
  Building2,
  GraduationCap,
  Clock,
  Phone,
  FileCheck,
  FileSignature,
  DollarSign,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { format } from "date-fns";
import { formatDateSafe } from "@/utils/date-format";
import { Candidate, VisaImmigration } from "./types";
import { DocumentsTab } from "./DocumentsTab";
import TimelineTab from "@/components/modules/division-head/details/TimelineTab";
import { Field } from "./Field";
import GetOfferLetter from "./GetOfferLetter";
import GetContractLetter from "./GetContractLetter";
import { formatHealthCheckAppointmentTimesDisplay } from "@/lib/healthCheckAppointmentTime";

interface CandidateTabsProps {
  candidate: Candidate;
  showContractLetterTab?: boolean;
  showContractApprove?: boolean;
  /** When false, hides the Offer Letter tab (e.g. for super admin). Default: true */
  showOfferLetterTab?: boolean;
  /** Super Admin only: lets the user re-upload a file for an existing document. */
  allowDocumentReplace?: boolean;
  onSuccess?: (message: string) => void;
  onRefresh?: () => void;
}

export function CandidateTabs({
  candidate,
  showContractLetterTab = false,
  showContractApprove = true,
  showOfferLetterTab = true,
  allowDocumentReplace = false,
  onSuccess,
  onRefresh,
}: CandidateTabsProps) {
  const gmHasApproved = (candidate.timeline ?? []).some(
    (e) => e.role === "GM" && e.action?.toUpperCase() === "APPROVED",
  );

  return (
    <Tabs defaultValue="personal" className="space-y-6 mt-6">
      <TabsList className="flex flex-wrap w-full h-auto gap-1 bg-gray-100 p-1 rounded-xl">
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
          value="contact"
          className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
        >
          <Mail className="h-4 w-4 mr-2" />
          Contact
        </TabsTrigger>
        <TabsTrigger
          value="salary"
          className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
        >
          <DollarSign className="h-4 w-4 mr-2" />
          Bank & Salary
        </TabsTrigger>
        <TabsTrigger
          value="background"
          className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
        >
          <GraduationCap className="h-4 w-4 mr-2" />
          Background
        </TabsTrigger>
        <TabsTrigger
          value="documents"
          className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
        >
          <FileText className="h-4 w-4 mr-2" />
          Documents
        </TabsTrigger>
        <TabsTrigger
          value="timeline"
          className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
        >
          <History className="h-4 w-4 mr-2" />
          {(() => {
            const completed =
              (candidate as any)?.onboardingTimeline?.stages?.filter(
                (s: { status?: string }) => s.status === "done",
              ).length ?? 0;
            return <>Timeline{completed > 0 && ` (${completed})`}</>;
          })()}
        </TabsTrigger>
        {showOfferLetterTab && (
          <TabsTrigger
            value="offer-letter"
            className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <FileCheck className="h-4 w-4 mr-2" />
            Offer Letter
          </TabsTrigger>
        )}
        {showContractLetterTab && (
          <TabsTrigger
            value="contract-letter"
            className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <FileSignature className="h-4 w-4 mr-2" />
            Contract Letter
          </TabsTrigger>
        )}
        {candidate.isExpat && (
          <TabsTrigger
            value="visa"
            className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
          >
            <Globe className="h-4 w-4 mr-2" />
            Visa
          </TabsTrigger>
        )}
      </TabsList>

      {/* Personal Information Tab */}
      <TabsContent value="personal" className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Field
            label="Employee ID"
            value={candidate.employeeId}
            icon={<CreditCard className="h-4 w-4" />}
          />
          <Field
            label="Employee No"
            value={candidate.employeeNo}
            icon={<CreditCard className="h-4 w-4" />}
          />
          <Field
            label="Full Name"
            value={candidate.fullName}
            icon={<User className="h-4 w-4" />}
          />
          <Field
            label="Name With Initials"
            value={candidate.nameWithInitials}
            icon={<User className="h-4 w-4" />}
          />
          <Field
            label="Called Name"
            value={candidate.calledName || "-"}
            icon={<User className="h-4 w-4" />}
          />
          <Field
            label="Date of Birth"
            value={formatDateSafe(candidate.dateOfBirth)}
            icon={<Calendar className="h-4 w-4" />}
          />
          <Field
            label="Place of Birth"
            value={candidate.placeOfBirth || "-"}
            icon={<MapPin className="h-4 w-4" />}
          />
          <Field
            label="Gender"
            value={candidate.gender || "-"}
            icon={<User className="h-4 w-4" />}
          />
          <Field
            label="Marital Status"
            value={candidate.maritalStatus || "-"}
            icon={<Heart className="h-4 w-4" />}
          />
          <Field
            label="Religion"
            value={candidate.religion || "-"}
            icon={<Star className="h-4 w-4" />}
          />
          {candidate.religion === "OTHER" && (
            <Field
              label="Other Religion"
              value={candidate.otherReligion || "-"}
              icon={<Star className="h-4 w-4" />}
            />
          )}
          <Field
            label="Nationality"
            value={candidate.nationality}
            icon={<Globe className="h-4 w-4" />}
          />
          <Field
            label="NIC/Passport"
            value={candidate.nicOrPassport || "-"}
            icon={<ShieldCheck className="h-4 w-4" />}
          />
          <Field
            label="Is Passport"
            value={!!candidate.isPassport}
            icon={<ShieldCheck className="h-4 w-4" />}
          />
          <Field
            label="TIN Number"
            value={candidate.tinNumber || "-"}
            icon={<CreditCard className="h-4 w-4" />}
          />
        </div>

        {(candidate.physicalDisability || candidate.majorIllnesses) && (
          <Card>
            <CardContent className="p-6">
              <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                Health Information
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field
                  label="Physical Disability"
                  value={candidate.physicalDisability || "-"}
                  icon={<ShieldCheck className="h-4 w-4" />}
                />
                <Field
                  label="Major Illnesses"
                  value={candidate.majorIllnesses || "-"}
                  icon={<ShieldCheck className="h-4 w-4" />}
                />
              </div>
            </CardContent>
          </Card>
        )}
      </TabsContent>

      {/* Employment Information Tab */}
      <TabsContent value="employment" className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Field
            label="Position Applied For"
            value={candidate.positionAppliedFor}
            icon={<Briefcase className="h-4 w-4" />}
          />
          <Field
            label="Designation"
            value={candidate.designation}
            icon={<Award className="h-4 w-4" />}
          />
          <Field
            label="Division Code"
            value={candidate.divisionCode}
            icon={<Building className="h-4 w-4" />}
          />
          <Field
            label="Subdivision Code"
            value={candidate.subdivisionCode}
            icon={<Building className="h-4 w-4" />}
          />
           <Field
            label="Subdivision Name"
            value={candidate.subdivisionName}
            icon={<Building className="h-4 w-4" />}
          />
          <Field
            label="Employment Type"
            value={candidate.employmentType}
            icon={<Briefcase className="h-4 w-4" />}
          />
          <Field
            label="Entry Type"
            value={candidate.entryType || "-"}
            icon={<Briefcase className="h-4 w-4" />}
          />
          <Field
            label="Grade"
            value={candidate.grade || "-"}
            icon={<GraduationCap className="h-4 w-4" />}
          />
          <Field
            label="Commencement Date"
            value={format(new Date(candidate.commencementDate), "PPP")}
            icon={<Calendar className="h-4 w-4" />}
          />
          <Field
            label="Contract End Date"
            value={
              candidate.contractEndDate
                ? format(new Date(candidate.contractEndDate), "PPP")
                : "-"
            }
            icon={<Calendar className="h-4 w-4" />}
          />
          <Field
            label="Joining Date"
            value={
              candidate.joiningDate
                ? format(new Date(candidate.joiningDate), "PPP")
                : "-"
            }
            icon={<Calendar className="h-4 w-4" />}
          />
          <Field
            label="Probation Period"
            value={
              candidate.probationPeriod
                ? `${candidate.probationPeriod} days`
                : "-"
            }
            icon={<Clock className="h-4 w-4" />}
          />
          <Field
            label="Shift Time"
            value={candidate.shiftTime || "-"}
            icon={<Clock className="h-4 w-4" />}
          />
          <Field
            label="Work Location"
            value={candidate.workLocation || "-"}
            icon={<MapPin className="h-4 w-4" />}
          />
          <Field
            label="Expatriate Candidate"
            value={!!candidate.isExpat}
            icon={<Globe className="h-4 w-4" />}
          />
          <Field
            label="Active Carder"
            value={candidate.activeCarder !== false}
            icon={<ShieldCheck className="h-4 w-4" />}
          />
        </div>

        {(candidate.currentCompanyName ||
          candidate.currentHeadOrSupervisor ||
          candidate.currentEmploymentPeriod ||
          candidate.currentTelephoneNumber ||
          candidate.currentPositionHeld ||
          candidate.currentSalaryDrawn ||
          candidate.currentReasonOfLeaving) && (
          <Card>
            <CardContent className="p-6">
              <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                Current Employment
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <Field
                  label="Company Name"
                  value={candidate.currentCompanyName || "-"}
                  icon={<Building className="h-4 w-4" />}
                />
                <Field
                  label="Head / Supervisor"
                  value={candidate.currentHeadOrSupervisor || "-"}
                  icon={<User className="h-4 w-4" />}
                />
                <Field
                  label="Employment Period"
                  value={candidate.currentEmploymentPeriod || "-"}
                  icon={<Clock className="h-4 w-4" />}
                />
                <Field
                  label="Telephone Number"
                  value={candidate.currentTelephoneNumber || "-"}
                  icon={<Phone className="h-4 w-4" />}
                />
                <Field
                  label="Position Held"
                  value={candidate.currentPositionHeld || "-"}
                  icon={<Briefcase className="h-4 w-4" />}
                />
                <Field
                  label="Salary Drawn"
                  value={candidate.currentSalaryDrawn || "-"}
                  icon={<DollarSign className="h-4 w-4" />}
                />
                <Field
                  label="Reason of Leaving"
                  value={candidate.currentReasonOfLeaving || "-"}
                  icon={<FileText className="h-4 w-4" />}
                  className="md:col-span-2 lg:col-span-3"
                />
              </div>
            </CardContent>
          </Card>
        )}

        {(candidate.pcbDateOfAppointment ||
          candidate.pcbPosition ||
          candidate.pcbDivision) && (
          <Card>
            <CardContent className="p-6">
              <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                PCB Previous Employment
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <Field
                  label="Date of Appointment"
                  value={
                    candidate.pcbDateOfAppointment
                      ? format(new Date(candidate.pcbDateOfAppointment), "PPP")
                      : "-"
                  }
                  icon={<Calendar className="h-4 w-4" />}
                />
                <Field
                  label="PCB Position"
                  value={candidate.pcbPosition || "-"}
                  icon={<Briefcase className="h-4 w-4" />}
                />
                <Field
                  label="PCB Division"
                  value={candidate.pcbDivision || "-"}
                  icon={<Building className="h-4 w-4" />}
                />
              </div>
            </CardContent>
          </Card>
        )}

        {(candidate.flightNumber ||
          candidate.departureDateTime ||
          candidate.arrivalDateTime ||
          candidate.departureLocation ||
          candidate.arrivalLocation) && (
          <Card>
            <CardContent className="p-6">
              <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                Flight &amp; Travel Details
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <Field
                  label="Flight Number"
                  value={candidate.flightNumber || "-"}
                  icon={<FileText className="h-4 w-4" />}
                />
                <Field
                  label="Departure Date & Time"
                  value={
                    candidate.departureDateTime
                      ? format(new Date(candidate.departureDateTime), "PPPp")
                      : "-"
                  }
                  icon={<Calendar className="h-4 w-4" />}
                />
                <Field
                  label="Arrival Date & Time"
                  value={
                    candidate.arrivalDateTime
                      ? format(new Date(candidate.arrivalDateTime), "PPPp")
                      : "-"
                  }
                  icon={<Calendar className="h-4 w-4" />}
                />
                <Field
                  label="Departure Location"
                  value={candidate.departureLocation || "-"}
                  icon={<MapPin className="h-4 w-4" />}
                />
                <Field
                  label="Arrival Location"
                  value={candidate.arrivalLocation || "-"}
                  icon={<MapPin className="h-4 w-4" />}
                />
              </div>
            </CardContent>
          </Card>
        )}
      </TabsContent>

      {/* Contact Information Tab */}
      <TabsContent value="contact" className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field
            label="Contact Number"
            value={candidate.contactNumber}
            icon={<Phone className="h-4 w-4" />}
          />
          <Field
            label="Email"
            value={candidate.email}
            icon={<Mail className="h-4 w-4" />}
          />
          <Field
            label="Work Email"
            value={candidate.workEmail || "-"}
            icon={<Mail className="h-4 w-4" />}
          />
          <Field
            label="Permanent Address"
            value={formatAddress(candidate.permanentAddress) || "-"}
            icon={<MapPin className="h-4 w-4" />}
            className="md:col-span-2"
          />
          <Field
            label="Residential Address"
            value={formatAddress(candidate.residentialAddress) || "-"}
            icon={<MapPin className="h-4 w-4" />}
            className="md:col-span-2"
          />
          <Field
            label="Country of Residence"
            value={candidate.countryOfResidence || "-"}
            icon={<Globe className="h-4 w-4" />}
          />
          <Field
            label="Province"
            value={candidate.province || "-"}
            icon={<MapPin className="h-4 w-4" />}
          />
        </div>

        {Array.isArray(candidate.emergencyContacts) && candidate.emergencyContacts.length > 0 && (
          <div className="space-y-4">
            {candidate.emergencyContacts.map((ec, idx) => (
              <Card key={ec.id ?? idx}>
                <CardContent className="p-6">
                  <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                    Emergency Contact{candidate.emergencyContacts!.length > 1 ? ` #${idx + 1}` : ""}
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <Field
                      label="Contact Name"
                      value={ec.emergencyContactName || "-"}
                      icon={<User className="h-4 w-4" />}
                    />
                    <Field
                      label="Relationship"
                      value={ec.emergencyRelationship || "-"}
                      icon={<Heart className="h-4 w-4" />}
                    />
                    <Field
                      label="Mobile No"
                      value={ec.emergencyMobileNo || "-"}
                      icon={<Phone className="h-4 w-4" />}
                    />
                    <Field
                      label="Office No"
                      value={ec.emergencyOfficeNo || "-"}
                      icon={<Phone className="h-4 w-4" />}
                    />
                    <Field
                      label="Email"
                      value={ec.emergencyEmail || "-"}
                      icon={<Mail className="h-4 w-4" />}
                    />
                    <Field
                      label="Address"
                      value={ec.emergencyAddress || "-"}
                      icon={<MapPin className="h-4 w-4" />}
                      className="md:col-span-2 lg:col-span-3"
                    />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </TabsContent>

      {/* Bank & Salary Tab */}
      <TabsContent value="salary" className="space-y-6">
        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
              Basic Salary &amp; Deductions
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <Field
                label="Basic Salary"
                value={candidate.basicSalary ? `${candidate.basicSalary} ${candidate.currencyType ?? ""}`.trim() : "-"}
                icon={<DollarSign className="h-4 w-4" />}
              />
              <Field
                label="EPF/ETF Deduction"
                value={candidate.epfEtfDeduction ? `${candidate.epfEtfDeduction} ${candidate.currencyType ?? ""}`.trim() : "-"}
                icon={<DollarSign className="h-4 w-4" />}
              />
              <Field
                label="Other Allowance"
                value={candidate.otherAllowance ? `${candidate.otherAllowance} ${candidate.currencyType ?? ""}`.trim() : "-"}
                icon={<DollarSign className="h-4 w-4" />}
              />
              <Field
                label="Currency"
                value={candidate.currencyType || "-"}
                icon={<DollarSign className="h-4 w-4" />}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
              Bank Details
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <Field
                label="Bank Name"
                value={candidate.bankName || "-"}
                icon={<Building2 className="h-4 w-4" />}
              />
              <Field
                label="Account Holder Name"
                value={candidate.accountHolderName || "-"}
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Account Number"
                value={candidate.bankAccountNumber || "-"}
                icon={<Building2 className="h-4 w-4" />}
              />
              <Field
                label="Bank Branch"
                value={candidate.bankBranch || "-"}
                icon={<Building2 className="h-4 w-4" />}
              />
              <Field
                label="Bank Code"
                value={candidate.bankCode || "-"}
                icon={<Building2 className="h-4 w-4" />}
              />
              <Field
                label="Branch Code"
                value={candidate.branchCode || "-"}
                icon={<Building2 className="h-4 w-4" />}
              />
              <Field
                label="SWIFT Code"
                value={candidate.swiftCode || "-"}
                icon={<Building2 className="h-4 w-4" />}
              />
            </div>
          </CardContent>
        </Card>

        {Array.isArray(candidate.allowances) && candidate.allowances.length > 0 && (
          <Card>
            <CardContent className="p-6">
              <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                Allowances
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {candidate.allowances.map((a, idx) => (
                  <Field
                    key={a.id ?? idx}
                    label={String(a.allowanceType ?? "").replace(/_/g, " ")}
                    value={a.amount ? `${a.amount} ${a.currencyType ?? ""}`.trim() : "-"}
                    icon={<DollarSign className="h-4 w-4" />}
                  />
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {Array.isArray(candidate.variablePays) && candidate.variablePays.length > 0 && (
          <Card>
            <CardContent className="p-6">
              <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                Variable Pay
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {candidate.variablePays.map((vp, idx) => (
                  <Field
                    key={vp.id ?? idx}
                    label={String(vp.variableType ?? "").replace(/_/g, " ")}
                    value={vp.amount ? `${vp.amount} ${vp.currencyType ?? ""}`.trim() : "-"}
                    icon={<DollarSign className="h-4 w-4" />}
                  />
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </TabsContent>

      {/* Background Tab: Education, Skills, Previous Employment, References */}
      <TabsContent value="background" className="space-y-6">
        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
              Education
            </h3>
            {!Array.isArray(candidate.educations) || candidate.educations.length === 0 ? (
              <p className="text-sm text-gray-500">No education records found.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {candidate.educations.map((edu, idx) => (
                  <React.Fragment key={edu.id ?? idx}>
                    <Field
                      label="Education Type"
                      value={edu.educationType?.replace(/_/g, " ") || "-"}
                      icon={<GraduationCap className="h-4 w-4" />}
                    />
                    <Field
                      label="Institution"
                      value={edu.institution || "-"}
                      icon={<Building className="h-4 w-4" />}
                    />
                    <Field
                      label="Period"
                      value={
                        edu.yearFrom
                          ? `${format(new Date(edu.yearFrom), "yyyy")}${edu.yearTo ? ` – ${format(new Date(edu.yearTo), "yyyy")}` : ""}`
                          : "-"
                      }
                      icon={<Calendar className="h-4 w-4" />}
                    />
                  </React.Fragment>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
              Language Skills
            </h3>
            {!Array.isArray(candidate.languageSkills) || candidate.languageSkills.length === 0 ? (
              <p className="text-sm text-gray-500">No language skills found.</p>
            ) : (
              <div className="space-y-4">
                {candidate.languageSkills.map((lang, idx) => (
                  <div key={lang.id ?? idx} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <Field label="Language" value={lang.language || "-"} icon={<Globe className="h-4 w-4" />} />
                    <Field label="Speak" value={[lang.speak, lang.speakLevel].filter(Boolean).join(" / ") || "-"} icon={<Star className="h-4 w-4" />} />
                    <Field label="Read" value={[lang.read, lang.readLevel].filter(Boolean).join(" / ") || "-"} icon={<Star className="h-4 w-4" />} />
                    <Field label="Write" value={[lang.write, lang.writeLevel].filter(Boolean).join(" / ") || "-"} icon={<Star className="h-4 w-4" />} />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
              Computer Skills
            </h3>
            {!Array.isArray(candidate.computerSkills) || candidate.computerSkills.length === 0 ? (
              <p className="text-sm text-gray-500">No computer skills found.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {candidate.computerSkills.map((cs, idx) => (
                  <Field
                    key={cs.id ?? idx}
                    label={cs.skillName || `Skill ${idx + 1}`}
                    value={cs.proficiency?.replace(/_/g, " ") || "-"}
                    icon={<Award className="h-4 w-4" />}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
              Previous Employments
            </h3>
            {!Array.isArray(candidate.previousEmployments) || candidate.previousEmployments.length === 0 ? (
              <p className="text-sm text-gray-500">No previous employment records found.</p>
            ) : (
              <div className="space-y-4">
                {candidate.previousEmployments.map((pe, idx) => (
                  <div key={pe.id ?? idx} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <Field label="Company Name" value={pe.companyName || "-"} icon={<Building className="h-4 w-4" />} />
                    <Field label="Employment Period" value={pe.employmentPeriod || "-"} icon={<Clock className="h-4 w-4" />} />
                    <Field label="Reason of Leaving" value={pe.reasonOfLeaving || "-"} icon={<FileText className="h-4 w-4" />} />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
              Personal References
            </h3>
            {!Array.isArray(candidate.personalReferences) || candidate.personalReferences.length === 0 ? (
              <p className="text-sm text-gray-500">No references found.</p>
            ) : (
              <div className="space-y-4">
                {candidate.personalReferences.map((ref, idx) => (
                  <div key={ref.id ?? idx} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <Field label="Name" value={ref.name || "-"} icon={<User className="h-4 w-4" />} />
                    <Field label="Designation" value={ref.designation || "-"} icon={<Briefcase className="h-4 w-4" />} />
                    <Field label="Contact No" value={ref.contactNo || "-"} icon={<Phone className="h-4 w-4" />} />
                    <Field label="Email" value={ref.emailAddress || "-"} icon={<Mail className="h-4 w-4" />} />
                    <Field label="Former Employer" value={!!ref.isFormerEmployer} icon={<Building className="h-4 w-4" />} />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      {/* Documents Tab */}
      <TabsContent value="documents" className="space-y-6">
        <DocumentsTab
          documents={candidate.documents || []}
          candidateName={candidate.fullName}
          candidateId={candidate.id}
          allowDocumentReplace={allowDocumentReplace}
          onDocumentReplaced={onRefresh}
        />
      </TabsContent>

      {/* Timeline Tab */}
      <TabsContent value="timeline" className="space-y-6">
        <TimelineTab timeline={candidate.timeline || []} data={candidate as any} />
      </TabsContent>

      {/* Offer Letter Tab */}
      {showOfferLetterTab && (
        <TabsContent value="offer-letter" className="space-y-6">
          <GetOfferLetter
            candidateId={candidate.id}
            employeeId={candidate.employeeId}
            designation={candidate.designation}
            offerStatus={candidate.offerStatus}
            hasOfferLetterGenerated={candidate.hasOfferLetterGenerated}
            onRefresh={onRefresh}
          />
        </TabsContent>
      )}

      {/* Contract Letter Tab – GM only */}
      {showContractLetterTab && (
        <TabsContent value="contract-letter" className="space-y-6">
          <GetContractLetter
            candidateId={candidate.id}
            employeeId={candidate.employeeId}
            fullName={candidate.fullName}
            gmHasApproved={gmHasApproved}
            showApprove={showContractApprove}
            onSuccess={onSuccess}
            onRefresh={onRefresh}
          />
        </TabsContent>
      )}

      {/* Visa & Immigration Tab – Expat only */}
      {candidate.isExpat && (
        <TabsContent value="visa" className="space-y-6">
          {!candidate.visaImmigration || candidate.visaImmigration.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-gray-500">
                No visa immigration records found.
              </CardContent>
            </Card>
          ) : (
            candidate.visaImmigration.map((vi: VisaImmigration, idx: number) => (
              <Card key={vi.id ?? idx}>
                <CardContent className="p-6 space-y-6">
                  {/* Section header */}
                  <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide flex items-center gap-2">
                    <Globe className="h-4 w-4 text-blue-500" />
                    {vi.relationWithCandidate
                      ? vi.relationWithCandidate.charAt(0) + vi.relationWithCandidate.slice(1).toLowerCase()
                      : `Member ${idx + 1}`}
                    {vi.passportFullName ? ` — ${vi.passportFullName}` : ""}
                  </h3>

                  {/* Passport Details */}
                  <div>
                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Passport Details</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      <Field label="Passport Number" value={vi.passportNumber || "-"} icon={<ShieldCheck className="h-4 w-4" />} />
                      <Field label="Full Name" value={vi.passportFullName || "-"} icon={<User className="h-4 w-4" />} />
                      <Field label="Nationality" value={vi.passportNationality || "-"} icon={<Globe className="h-4 w-4" />} />
                      <Field label="Place Issued" value={vi.passportPlaceIssued || "-"} icon={<MapPin className="h-4 w-4" />} />
                      <Field
                        label="Date Issued"
                        value={vi.passportDateIssued ? format(new Date(vi.passportDateIssued), "PPP") : "-"}
                        icon={<Calendar className="h-4 w-4" />}
                      />
                      <Field
                        label="Date Expiry"
                        value={vi.passportDateExpiry ? format(new Date(vi.passportDateExpiry), "PPP") : "-"}
                        icon={<Calendar className="h-4 w-4" />}
                      />
                      {vi.passportComments && (
                        <Field label="Comments" value={vi.passportComments} icon={<FileText className="h-4 w-4" />} />
                      )}
                    </div>
                  </div>

                  {/* Personal Details */}
                  <div>
                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Personal Details</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {vi.gender && <Field label="Gender" value={vi.gender} icon={<User className="h-4 w-4" />} />}
                      {vi.dateOfBirth && (
                        <Field
                          label="Date of Birth"
                          value={formatDateSafe(vi.dateOfBirth)}
                          icon={<Calendar className="h-4 w-4" />}
                        />
                      )}
                      {vi.formerNationality && <Field label="Former Nationality" value={vi.formerNationality} icon={<Globe className="h-4 w-4" />} />}
                      {vi.applicantHeight && <Field label="Height (cm)" value={String(vi.applicantHeight)} icon={<User className="h-4 w-4" />} />}
                      {vi.identificationMarks && <Field label="Identification Marks" value={vi.identificationMarks} icon={<ShieldCheck className="h-4 w-4" />} />}
                      {vi.departureCountry && <Field label="Departure Country" value={vi.departureCountry} icon={<MapPin className="h-4 w-4" />} />}
                      {Array.isArray(vi.employmentVisaReferences) &&
                        vi.employmentVisaReferences.map((ref, refIdx) => (
                          <React.Fragment key={refIdx}>
                            {ref.countryOfEmployment && (
                              <Field
                                label={`Country of Employment${vi.employmentVisaReferences!.length > 1 ? ` (${refIdx + 1})` : ""}`}
                                value={ref.countryOfEmployment}
                                icon={<Globe className="h-4 w-4" />}
                              />
                            )}
                            {ref.visaReferenceNumber && (
                              <Field
                                label={`Visa Reference Number${vi.employmentVisaReferences!.length > 1 ? ` (${refIdx + 1})` : ""}`}
                                value={ref.visaReferenceNumber}
                                icon={<ShieldCheck className="h-4 w-4" />}
                              />
                            )}
                          </React.Fragment>
                        ))}
                      {vi.arrivalDateToSriLanka && (
                        <Field
                          label="Arrival Date (Sri Lanka)"
                          value={format(new Date(vi.arrivalDateToSriLanka), "PPP")}
                          icon={<Calendar className="h-4 w-4" />}
                        />
                      )}
                    </div>
                  </div>

                  {/* Visa & Entry Details */}
                  {(vi.landingEndorsementType || vi.landingEndorsementIssuedDate || vi.entryVisaIssuedDate || vi.poeaClearanceDate) && (
                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Visa & Entry Details</p>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {vi.landingEndorsementType && (
                          <Field label="Landing Endorsement Type" value={vi.landingEndorsementType.replace(/_/g, " ")} icon={<FileText className="h-4 w-4" />} />
                        )}
                        {vi.landingEndorsementIssuedDate && (
                          <Field
                            label="LE Issued Date"
                            value={format(new Date(vi.landingEndorsementIssuedDate), "PPP")}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                        )}
                        {vi.landingEndorsementReissuedDate && (
                          <Field
                            label="LE Re-issued Date"
                            value={format(new Date(vi.landingEndorsementReissuedDate), "PPP")}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                        )}
                        {vi.entryVisaIssuedDate && (
                          <Field
                            label="Entry Visa Issued"
                            value={format(new Date(vi.entryVisaIssuedDate), "PPP")}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                        )}
                        {vi.entryVisaReissuedDate && (
                          <Field
                            label="Entry Visa Re-issued"
                            value={format(new Date(vi.entryVisaReissuedDate), "PPP")}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                        )}
                        {vi.poeaClearanceDate && (
                          <Field
                            label="POEA Clearance Date"
                            value={format(new Date(vi.poeaClearanceDate), "PPP")}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {/* LE History — past LE issue dates used by LEP billing */}
                  {vi.leHistories && vi.leHistories.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">LE History</p>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {vi.leHistories.map((h, hIdx) => (
                          <Field
                            key={h.id ?? hIdx}
                            label={`LE Issue Date${vi.leHistories!.length > 1 ? ` (${hIdx + 1})` : ""}`}
                            value={format(new Date(h.leIssueDate), "PPP")}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Residence Visa */}
                  {(vi.residenceVisaNumber || vi.residenceVisaIssuedDate || vi.residenceVisaExpiryDate) && (
                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Residence Visa</p>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {vi.residenceVisaApplicationType && (
                          <Field label="Application Type" value={vi.residenceVisaApplicationType.replace(/_/g, " ")} icon={<FileText className="h-4 w-4" />} />
                        )}
                        {vi.residenceVisaNumber && <Field label="RV Number" value={vi.residenceVisaNumber} icon={<ShieldCheck className="h-4 w-4" />} />}
                        {vi.residenceVisaIssuedDate && (
                          <Field
                            label="RV Issued Date"
                            value={format(new Date(vi.residenceVisaIssuedDate), "PPP")}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                        )}
                        {vi.residenceVisaExpiryDate && (
                          <Field
                            label="RV Expiry Date"
                            value={format(new Date(vi.residenceVisaExpiryDate), "PPP")}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                        )}
                        {vi.residenceVisaValidityPeriod && (
                          <Field label="Validity Period (days)" value={vi.residenceVisaValidityPeriod} icon={<Clock className="h-4 w-4" />} />
                        )}
                      </div>
                    </div>
                  )}

                  {/* Health Check */}
                  {(vi.healthCheckAppointment ||
                    vi.healthCheckResultStatus ||
                    vi.hcuBookedAppointmentTime) && (
                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Health Check</p>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {vi.healthCheckAppointment && (
                          <Field
                            label="Appointment Date"
                            value={format(new Date(vi.healthCheckAppointment), "PPP")}
                            icon={<Calendar className="h-4 w-4" />}
                          />
                        )}
                        {vi.healthCheckAppointmentTime && (
                          <Field
                            label="Proposed HCU times"
                            value={formatHealthCheckAppointmentTimesDisplay(vi.healthCheckAppointmentTime)}
                            icon={<Clock className="h-4 w-4" />}
                          />
                        )}
                        {vi.hcuBookedAppointmentTime && (
                          <Field
                            label="Confirmed HCU booking time"
                            value={vi.hcuBookedAppointmentTime}
                            icon={<Clock className="h-4 w-4" />}
                          />
                        )}
                        {vi.healthCheckResultStatus && (
                          <Field label="Result Status" value={vi.healthCheckResultStatus.replace(/_/g, " ")} icon={<ShieldCheck className="h-4 w-4" />} />
                        )}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      )}
    </Tabs>
  );
}
