"use client";

import { ArrowLeft, ArrowRight, CheckCircle } from "lucide-react";

interface FormActionsProps {
  activeSection: string;
  isSubmitting: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onSubmit: () => void;
  sections: Array<{ id: string; label: string }>;
  skipSubDivisions?: boolean;
  skipFees?: boolean;
  areAllFeesFilled?: boolean;
  shouldShowSubmitButton?: boolean;
}

export default function FormActions({
  activeSection,
  isSubmitting,
  onPrevious,
  onNext,
  onSubmit,
  sections,
  skipSubDivisions = false,
  skipFees = false,
  areAllFeesFilled = false,
  shouldShowSubmitButton = false,
}: FormActionsProps) {
  const currentIndex = sections.findIndex((s) => s.id === activeSection);
  const isFirstSection = currentIndex === 0;
  const isLastSection = currentIndex === sections.length - 1;

  return (
    <div className="p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          {!isFirstSection && (
            <button
              type="button"
              onClick={onPrevious}
              className="px-5 py-2.5 border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-lg transition flex items-center gap-2"
              disabled={isSubmitting}
            >
              <ArrowLeft className="h-4 w-4" />
              Previous
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          {!isLastSection ? (
            <button
              type="button"
              onClick={onNext}
              className="px-6 py-2.5 bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition flex items-center gap-2"
              disabled={isSubmitting}
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            shouldShowSubmitButton && (
              <button
                type="button"
                onClick={onSubmit}
                disabled={isSubmitting}
                className="px-6 py-2.5 bg-green-600 text-white hover:bg-green-700 rounded-lg transition flex items-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                    Processing...
                  </>
                ) : (
                  <>Submit Division</>
                )}
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}
