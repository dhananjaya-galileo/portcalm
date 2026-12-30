"use client";

import { 
  Building2, 
  Tag, 
  DollarSign, 
  CheckCircle, 
  AlertCircle,
  SkipForward
} from "lucide-react";
import { DivisionForm } from "@/types/division-create-form";

interface FormSidebarProps {
  sections: Array<{ id: string; label: string; icon: string }>;
  activeSection: string;
  onSectionChange: (sectionId: string) => void;
  form: DivisionForm;
  skipSubDivisions?: boolean;
  skipFees?: boolean;
  setSkipSubDivisions?: (skip: boolean) => void;
  setSkipFees?: (skip: boolean) => void;
}

const iconMap: Record<string, any> = {
  Building2,
  Tag,
  DollarSign,
};

export default function FormSidebar({
  sections,
  activeSection,
  onSectionChange,
  form,
  skipSubDivisions = false,
  skipFees = false,
  setSkipSubDivisions,
  setSkipFees,
}: FormSidebarProps) {
  const isSectionComplete = (sectionId: string) => {
    switch (sectionId) {
      case "company":
        return form.companyName && form.companyEmail && form.companyPhoneNumber;
      case "subdivision":
        if (skipSubDivisions) return true;
        return form.subDivisions.every(
          (subDiv) =>
            subDiv.name &&
            subDiv.code &&
            (Array.isArray(subDiv.location)
              ? subDiv.location.some((l) => l.trim())
              : subDiv.location?.trim())
        );
      case "fees":
        if (skipFees) return true;
        return form.feeTypes.length > 0;
      default:
        return false;
    }
  };

  const completedSections = sections.filter(s => isSectionComplete(s.id)).length;
  const progressPercentage = (completedSections / sections.length) * 100;

  return (
    <div className="lg:w-64">
      <div className="bg-white rounded-2xl shadow-lg border border-gray-200 p-6 sticky top-6">
        <div className="mb-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">Setup Steps</h3>
          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-blue-600 rounded-full transition-all"
              style={{ width: `${progressPercentage}%` }}
            />
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {completedSections} of {sections.length} steps complete
          </p>
        </div>

        <nav className="space-y-2">
          {sections.map((section) => {
            const Icon = iconMap[section.icon] || Building2;
            const isComplete = isSectionComplete(section.id);
            const isActive = activeSection === section.id;

            return (
              <button
                key={section.id}
                type="button"
                onClick={() => onSectionChange(section.id)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all ${
                  isActive
                    ? "bg-gradient-to-r from-blue-50 to-blue-100 border border-blue-200"
                    : "hover:bg-gray-50"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${
                    isActive ? "bg-blue-600" : "bg-gray-100"
                  }`}>
                    <Icon className={`h-4 w-4 ${
                      isActive ? "text-white" : "text-gray-600"
                    }`} />
                  </div>
                  <span className={`font-medium ${
                    isActive ? "text-blue-700" : "text-gray-700"
                  }`}>
                    {section.label}
                  </span>
                </div>
                
                {isComplete ? (
                  <CheckCircle className="h-5 w-5 text-green-500" />
                ) : section.id === "subdivision" && skipSubDivisions ? (
                  <SkipForward className="h-5 w-5 text-blue-500" />
                ) : section.id === "fees" && skipFees ? (
                  <SkipForward className="h-5 w-5 text-blue-500" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-gray-300" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-8 pt-6 border-t border-gray-200">
          <h4 className="text-sm font-semibold text-gray-900 mb-4">Form Summary</h4>
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600">Company Info</span>
              <span className={`font-medium ${
                isSectionComplete("company") ? "text-green-600" : "text-gray-400"
              }`}>
                {isSectionComplete("company") ? "Complete" : "Pending"}
              </span>
            </div>
            
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600">Sub-divisions</span>
              <span className="font-medium text-gray-900">
                {skipSubDivisions ? "Skipped" : form.subDivisions.length}
              </span>
            </div>
            
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600">Fee Types</span>
              <span className="font-medium text-gray-900">
                {skipFees ? "Skipped" : form.feeTypes.length}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-xl">
          <h4 className="text-sm font-semibold text-blue-800 mb-2">Quick Tips</h4>
          <ul className="text-xs text-blue-700 space-y-1">
            <li className="flex items-start gap-2">
              <div className="h-1.5 w-1.5 rounded-full bg-blue-500 mt-1"></div>
              All required fields marked with *
            </li>
            <li className="flex items-start gap-2">
              <div className="h-1.5 w-1.5 rounded-full bg-blue-500 mt-1"></div>
              Sub-divisions & Fees are optional
            </li>
            <li className="flex items-start gap-2">
              <div className="h-1.5 w-1.5 rounded-full bg-blue-500 mt-1"></div>
              You can skip optional sections
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}