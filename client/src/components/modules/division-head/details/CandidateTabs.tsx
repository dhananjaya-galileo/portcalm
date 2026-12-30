import { useMemo } from "react";
import { format } from "date-fns";
import { formatDateSafe } from "@/utils/date-format";
import { formatAddress } from "@/utils/address";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  User,
  Briefcase,
  Mail,
  Globe,
  FileText,
  History,
  CreditCard,
  Calendar,
  MapPin,
  Heart,
  Star,
  ShieldCheck,
  Award,
  Building,
  Building2,
  GraduationCap,
  Clock,
  Phone,
  DollarSign,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import Field from "./Field";
import VisaTab from "./VisaTab";
import DocumentsTab from "./DocumentsTab";
import TimelineTab from "./TimelineTab";
import DocumentSection from "@/components/modules/division-er/candidate-onboarding-edit/DocumentSection";
import { extractId } from "@/utils/slug-id";

interface CandidateTabsProps {
  data: any;
  allowDocumentEdit?: boolean;
}

export default function CandidateTabs({
  data,
  allowDocumentEdit = false,
}: CandidateTabsProps) {
  const visa = useMemo(() => data?.visaImmigration?.[0], [data]);

  return (
    <Tabs defaultValue="personal" className="space-y-6 mt-10">
      <TabsList className={`grid grid-cols-2 h-auto bg-gray-100 p-1 rounded-xl ${data.isExpat ? "md:grid-cols-7" : "md:grid-cols-6"}`}>
        <TabsTrigger
          value="personal"
          className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm cursor-pointer"
        >
          <User className="h-4 w-4 mr-2" />
          Personal
        </TabsTrigger>
        <TabsTrigger
          value="employment"
          className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm cursor-pointer"
        >
          <Briefcase className="h-4 w-4 mr-2" />
          Employment
        </TabsTrigger>
        <TabsTrigger
          value="contact"
          className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm cursor-pointer"
        >
          <Mail className="h-4 w-4 mr-2" />
          Contact
        </TabsTrigger>
        <TabsTrigger
          value="salary"
          className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm cursor-pointer"
        >
          <DollarSign className="h-4 w-4 mr-2" />
          Bank & Salary
        </TabsTrigger>
        {data.isExpat && (
          <TabsTrigger
            value="visa"
            className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm cursor-pointer"
          >
            <Globe className="h-4 w-4 mr-2" />
            Visa
          </TabsTrigger>
        )}
        <TabsTrigger
          value="documents"
          className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm cursor-pointer"
        >
          <FileText className="h-4 w-4 mr-2" />
          Documents
        </TabsTrigger>
        <TabsTrigger
          value="timeline"
          className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm cursor-pointer"
        >
          <History className="h-4 w-4 mr-2" />
          Timeline
        </TabsTrigger>
      </TabsList>

      {/* Personal Information Tab */}
      <TabsContent value="personal" className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Field
            label="Employee ID"
            value={data.employeeId}
            icon={<CreditCard className="h-4 w-4" />}
          />
          <Field
            label="Employee No"
            value={data.employees?.employeeNo}
            icon={<CreditCard className="h-4 w-4" />}
          />
          <Field
            label="Full Name"
            value={data.fullName}
            icon={<User className="h-4 w-4" />}
          />
          <Field
            label="Name With Initials"
            value={data.nameWithInitials}
            icon={<User className="h-4 w-4" />}
          />
          <Field
            label="Date of Birth"
            value={formatDateSafe(data.dateOfBirth)}
            icon={<Calendar className="h-4 w-4" />}
          />
          <Field
            label="Place of Birth"
            value={data.placeOfBirth}
            icon={<MapPin className="h-4 w-4" />}
          />
          <Field
            label="Gender"
            value={data.gender}
            icon={<User className="h-4 w-4" />}
          />
          <Field
            label="Marital Status"
            value={data.maritalStatus}
            icon={<Heart className="h-4 w-4" />}
          />
          <Field
            label="Religion"
            value={data.religion}
            icon={<Star className="h-4 w-4" />}
          />
          <Field
            label="Nationality"
            value={data.nationality}
            icon={<Globe className="h-4 w-4" />}
          />
          <Field
            label="NIC/Passport"
            value={data.nicOrPassport}
            icon={<ShieldCheck className="h-4 w-4" />}
          />
          <Field
            label="TIN Number"
            value={data.tinNumber}
            icon={<CreditCard className="h-4 w-4" />}
          />
        </div>
      </TabsContent>

      {/* Employment Information Tab */}
      <TabsContent value="employment" className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Field
            label="Position Applied For"
            value={data.positionAppliedFor}
            icon={<Briefcase className="h-4 w-4" />}
          />
          <Field
            label="Designation"
            value={data.designation}
            icon={<Award className="h-4 w-4" />}
          />
          <Field
            label="Division Code"
            value={data.divisionCode}
            icon={<Building className="h-4 w-4" />}
          />
           <Field
            label="Subdivision Name"
            value={data.subdivisionName || data.subdivisionName}
            icon={<Building className="h-4 w-4" />}
          />
          <Field
            label="Subdivision Code"
            value={data.subdivisionCode ? String(data.subdivisionCode).match(/^\d+/)?.[0] ?? data.subdivisionCode : data.subdivisionCode}
            icon={<Building className="h-4 w-4" />}
          />
          <Field
            label="Employment Type"
            value={data.employmentType}
            icon={<Briefcase className="h-4 w-4" />}
          />
          <Field
            label="Grade"
            value={data.grade}
            icon={<GraduationCap className="h-4 w-4" />}
          />
          <Field
            label="Commencement Date"
            value={
              data.commencementDate
                ? format(new Date(data.commencementDate), "PPP")
                : "-"
            }
            icon={<Calendar className="h-4 w-4" />}
          />
          <Field
            label="Joining Date"
            value={
              data.joiningDate ? format(new Date(data.joiningDate), "PPP") : "-"
            }
            icon={<Calendar className="h-4 w-4" />}
          />
          <Field
            label="Contract End Date"
            value={
              data.contractEndDate
                ? format(new Date(data.contractEndDate), "PPP")
                : "-"
            }
            icon={<Calendar className="h-4 w-4" />}
          />
          <Field
            label="Probation Period"
            value={data.probationPeriod}
            icon={<Clock className="h-4 w-4" />}
          />
          <Field
            label="Shift Time"
            value={data.shiftTime}
            icon={<Clock className="h-4 w-4" />}
          />
          <Field
            label="Work Location"
            value={data.workLocation}
            icon={<MapPin className="h-4 w-4" />}
          />
        </div>
      </TabsContent>

      {/* Contact Information Tab */}
      <TabsContent value="contact" className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field
            label="Contact Number"
            value={data.contactNumber}
            icon={<Phone className="h-4 w-4" />}
          />
          <Field
            label="Email"
            value={data.email}
            icon={<Mail className="h-4 w-4" />}
          />
          <Field
            label="Permanent Address"
            value={formatAddress(data.permanentAddress)}
            icon={<MapPin className="h-4 w-4" />}
            className="md:col-span-2"
          />
          <Field
            label="Residential Address"
            value={formatAddress(data.residentialAddress)}
            icon={<MapPin className="h-4 w-4" />}
            className="md:col-span-2"
          />
          <Field
            label="Country of Residence"
            value={data.countryOfResidence}
            icon={<Globe className="h-4 w-4" />}
          />
          <Field
            label="Province"
            value={data.province}
            icon={<MapPin className="h-4 w-4" />}
          />
        </div>
      </TabsContent>

      {/* Visa Tab */}
      {data.isExpat && (
        <TabsContent value="visa" className="space-y-6">
          <VisaTab visa={visa} />
        </TabsContent>
      )}

      {/* Salary Tab */}
      <TabsContent value="salary" className="space-y-6">
        {/* Basic Salary & Deductions */}
        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
              Basic Salary &amp; Deductions
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <Field
                label="Basic Salary"
                value={data.basicSalary ? `${data.basicSalary} ${data.currencyType ?? ""}`.trim() : "-"}
                icon={<DollarSign className="h-4 w-4" />}
              />
              <Field
                label="EPF/ETF Deduction"
                value={data.epfEtfDeduction ? `${data.epfEtfDeduction} ${data.currencyType ?? ""}`.trim() : "-"}
                icon={<DollarSign className="h-4 w-4" />}
              />
              <Field
                label="Other Allowance"
                value={data.otherAllowance ? `${data.otherAllowance} ${data.currencyType ?? ""}`.trim() : "-"}
                icon={<DollarSign className="h-4 w-4" />}
              />
              <Field
                label="Currency"
                value={data.currencyType}
                icon={<DollarSign className="h-4 w-4" />}
              />
            </div>
          </CardContent>
        </Card>

        {/* Bank Details */}
        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
              Bank Details
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <Field
                label="Bank Name"
                value={data.bankName}
                icon={<Building2 className="h-4 w-4" />}
              />
              <Field
                label="Account Holder Name"
                value={data.accountHolderName}
                icon={<User className="h-4 w-4" />}
              />
              <Field
                label="Account Number"
                value={data.bankAccountNumber}
                icon={<Building2 className="h-4 w-4" />}
              />
              <Field
                label="Bank Branch"
                value={data.bankBranch}
                icon={<Building2 className="h-4 w-4" />}
              />
              <Field
                label="Bank Code"
                value={data.bankCode}
                icon={<Building2 className="h-4 w-4" />}
              />
              <Field
                label="Branch Code"
                value={data.branchCode}
                icon={<Building2 className="h-4 w-4" />}
              />
              <Field
                label="SWIFT Code"
                value={data.swiftCode}
                icon={<Building2 className="h-4 w-4" />}
              />
            </div>
          </CardContent>
        </Card>

        {/* Allowances */}
        {Array.isArray(data.allowances) && data.allowances.length > 0 && (
          <Card>
            <CardContent className="p-6">
              <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                Allowances
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {data.allowances.map((allowance: any, idx: number) => (
                  <Field
                    key={allowance.id ?? idx}
                    label={String(allowance.allowanceType ?? "").replace(/_/g, " ")}
                    value={allowance.amount ? `${allowance.amount} ${allowance.currencyType ?? ""}`.trim() : "-"}
                    icon={<DollarSign className="h-4 w-4" />}
                  />
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Variable Pays */}
        {Array.isArray(data.variablePays) && data.variablePays.length > 0 && (
          <Card>
            <CardContent className="p-6">
              <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                Variable Pay
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {data.variablePays.map((vp: any, idx: number) => (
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

      {/* Documents Tab */}
      <TabsContent value="documents" className="space-y-6">
        {allowDocumentEdit ? (
          <DocumentSection
            candidateId={extractId(data.id)}
            candidateName={data.fullName || "Candidate"}
          />
        ) : (
          <DocumentsTab
            documents={data.documents}
            candidateName={data.fullName}
            visaImmigration={data.visaImmigration}
          />
        )}
      </TabsContent>

      {/* Timeline Tab */}
      <TabsContent value="timeline" className="space-y-6">
        <TimelineTab timeline={data.timeline} data={data} />
      </TabsContent>
    </Tabs>
  );
}
