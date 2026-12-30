"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Edit,
  Download,
  Building2,
  Users,
  CheckCircle,
  XCircle,
} from "lucide-react";
import { FaMoneyBills } from "react-icons/fa6";
import Link from "next/link";

import DivisionOverviewTab from "../../../components/modules/finance/division-details-tab/DivisionOverviewTab";
import SubDivisionsTab from "../../../components/modules/finance/division-details-tab/SubDivisionsTab";
import FeesTab from "../../../components/modules/finance/division-details-tab/FeesTab";
import DocumentsTab from "../../../components/modules/finance/division-details-tab/DocumentsTab";

import { getFinanceDivisionById } from "@/api/finance";
import { extractId } from "@/utils/slug-id";

interface DivisionDetailsPageProps {
  /** Base route for viewing/editing a division (defaults to Finance's own route — unchanged for Finance). */
  basePath?: string;
}

export default function DivisionDetailsPage({
  basePath = "/finance/division",
}: DivisionDetailsPageProps = {}) {
  const params = useParams();
  const router = useRouter();

  const divisionId = extractId(params.id as string);

  const [division, setDivision] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<
    "overview" | "subdivisions" | "fees" | "documents"
  >("overview");

  useEffect(() => {
    const loadDivision = async () => {
      try {
        const res = await getFinanceDivisionById(divisionId);
        setDivision(res.data);
      } catch (err) {
        console.error("Failed to fetch division:", err);
      } finally {
        setLoading(false);
      }
    };

    loadDivision();
  }, [divisionId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Loading division...
      </div>
    );
  }

  if (!division) {
    return <div>Division not found</div>;
  }

  const renderActiveTab = () => {
    switch (activeTab) {
      case "overview":
        return <DivisionOverviewTab division={division} />;
      case "subdivisions":
        return <SubDivisionsTab subDivisions={division.subDivisions} />;
      case "fees":
        return <FeesTab feeStructure={division.feeStructure} />;
      case "documents":
        return <DocumentsTab divisionId={division.id} />;
      default:
        return <DivisionOverviewTab division={division} />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">

        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            

            <h1 className="text-2xl font-bold flex items-center gap-3">
              <Building2 className="h-8 w-8 text-blue-600" />
              {division.companyName}
            </h1>
          </div>

          <Link
            href={`${basePath}/${params.id}/edit-division-form`}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg flex items-center gap-2"
          >
            <Edit className="h-4 w-4" />
            Edit
          </Link>
        </div>

        {/* Tabs */}
        <div className="border-b border-gray-200 mb-6">
          <nav className="flex space-x-8">
            {[
              { id: "overview", label: "Overview", icon: Building2 },
              { id: "subdivisions", label: "Sub Divisions", icon: Users },
              { id: "fees", label: "Fees", icon: FaMoneyBills },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`py-3 px-1 border-b-2 font-medium text-sm flex items-center gap-2 ${
                    activeTab === tab.id
                      ? "border-blue-500 text-blue-600"
                      : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Content */}
        <div className="bg-white rounded-xl shadow-sm p-6">
          {renderActiveTab()}
        </div>
      </div>
    </div>
  );
}
