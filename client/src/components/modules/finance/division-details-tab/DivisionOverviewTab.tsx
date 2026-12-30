import React from "react";
import {
  Building2,
  Phone,
  MapPin,
  User,
  Mail as MailIcon,
  FileText,
  Tag,
  Users,
  CheckCircle,
  CalendarDays,
  Clock,
} from "lucide-react";
import { ApiDivision } from "@/types/division-data";

interface DivisionOverviewTabProps {
  division: ApiDivision;
}

const InfoCard = ({
  icon: Icon,
  label,
  value,
}: {
  icon: any;
  label: string;
  value: string;
}) => (
  <div>
    <div className="flex items-center gap-2 mb-1">
      <Icon className="h-4 w-4 text-gray-400" />
      <span className="text-sm font-medium text-gray-500">{label}</span>
    </div>
    <p className="font-medium text-gray-900">{value}</p>
  </div>
);

export default function DivisionOverviewTab({
  division,
}: DivisionOverviewTabProps) {
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const totalFees = division.feeStructure[0]
    ? calculateTotalFees(division.feeStructure[0])
    : 0;

  return (
    <div className="space-y-8">
      {/* Company Info */}
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          
          Division Information
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <InfoCard
            icon={Building2}
            label="Company Name"
            value={division.companyName}
          />
          <InfoCard
            icon={FileText}
            label="Registration Number"
            value={division.registrationNumber}
          />
          <InfoCard icon={User} label="Owner Name" value={division.ownerName} />
          <InfoCard icon={Phone} label="Phone Number" value={division.phone} />
          <InfoCard
            icon={MailIcon}
            label="Email Address"
            value={division.email}
          />
          <InfoCard
            icon={Tag}
            label="Product Code"
            value={division.productCode}
          />
          {division.signedDate && (
            <InfoCard
              icon={CalendarDays}
              label="Signed Date"
              value={formatDate(division.signedDate)}
            />
          )}
          {division.agreementValidityPeriod && (
            <InfoCard
              icon={Clock}
              label="Agreement Validity Period"
              value={division.agreementValidityPeriod}
            />
          )}
        </div>
        <div className="mt-6">
          <div className="flex items-center gap-2 mb-2">
            <MapPin className="h-5 w-5 text-gray-400" />
            <span className="font-medium text-gray-700">Company Address</span>
          </div>
          <p className="text-gray-600">{division.address}</p>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="p-4 bg-blue-50 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-blue-700">
              Sub Divisions
            </span>
            <Users className="h-5 w-5 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-blue-900">
            {division.subDivisions.length}
          </div>
          <div className="text-sm text-blue-700 mt-1">Lines of Business</div>
        </div>

        <div className="p-4 bg-purple-50 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-purple-700">
              User Access
            </span>
            <Users className="h-5 w-5 text-purple-600" />
          </div>
          <div className="text-2xl font-bold text-purple-900">
            {division.userDivisionScopes.length}
          </div>
          <div className="text-sm text-purple-700 mt-1">Users with access</div>
        </div>

        <div className="p-4 bg-green-50 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-green-700">
              Account Status
            </span>
            <CheckCircle className="h-5 w-5 text-green-600" />
          </div>
          <div className="text-2xl font-bold text-green-900">
            {division.isActive ? "Active" : "Inactive"}
          </div>
          <div className="text-sm text-green-700 mt-1">
            Since {formatDate(division.createdAt)}
          </div>
        </div>

        <div className="p-4 bg-yellow-50 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-yellow-700">
              Fee Structure
            </span>
            <Tag className="h-5 w-5 text-yellow-600" />
          </div>
          <div className="text-2xl font-bold text-yellow-900">
            {division.feeStructure.length > 0 ? "Configured" : "Pending"}
          </div>
          <div className="text-sm text-yellow-700 mt-1">
            Total Fees: ${totalFees}
          </div>
        </div>
      </div>
    </div>
  );
}

// Helper function to calculate total fees
function calculateTotalFees(feeStructure: any): number {
  let total = 0;

  if (feeStructure.fixedFees) {
    const { customFees, serviceFee, registration, securityDeposit } =
      feeStructure.fixedFees;

    // Add custom fees
    if (customFees && Array.isArray(customFees)) {
      customFees.forEach((fee: any) => (total += fee.amount || 0));
    }

    // Add fixed fees
    total += serviceFee?.amount || 0;
    total += registration?.amount || 0;
    total += securityDeposit?.amount || 0;
  }

  return total;
}
