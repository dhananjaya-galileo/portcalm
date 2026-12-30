import { CheckCircle, User, Briefcase, DollarSign, Heart } from "lucide-react";

interface TimelineStep {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface OnboardingTimelineProps {
  steps: TimelineStep[];
  currentStep: string;
  completedSteps: string[];
  partiallyFilledSteps?: string[]; // Add this prop
  onStepClick: (stepId: string) => void; // Add click handler
}

export default function OnboardingTimeline({
  steps,
  currentStep,
  completedSteps,
  partiallyFilledSteps = [], // Default to empty array
  onStepClick, // Add this prop
}: OnboardingTimelineProps) {
  return (
    <div className="mb-10">
      <div className="flex flex-col md:flex-row items-center justify-between relative">
        {/* Connecting line */}
        <div className="hidden md:block absolute top-6 left-0 right-0 h-0.5 bg-gray-200 z-0"></div>

        {steps.map((step, index) => {
          const isActive = currentStep === step.id;
          const isCompleted = completedSteps.includes(step.id);
          const isPartiallyFilled = partiallyFilledSteps.includes(step.id);
          const isLast = index === steps.length - 1;
          
          // Determine if step is clickable
          const isClickable = isCompleted || index === 0 || 
            (index > 0 && completedSteps.includes(steps[index - 1].id));

          return (
            <div
              key={step.id}
              className="flex items-center md:flex-col z-10 mb-6 md:mb-0"
            >
              <div className="flex items-center">
                {/* Step circle - clickable */}
                <button
                  type="button"
                  onClick={() => {
                    if (isClickable && !isActive) {
                      onStepClick(step.id);
                    }
                  }}
                  disabled={!isClickable}
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-all duration-300 ${
                    isActive
                      ? "bg-blue-600 text-white ring-4 ring-blue-100 cursor-default"
                      : isCompleted
                      ? (isPartiallyFilled 
                          ? "bg-purple-500 text-white hover:bg-purple-600 cursor-pointer" 
                          : "bg-green-500 text-white hover:bg-green-600 cursor-pointer")
                      : isClickable
                      ? "bg-white text-gray-600 border-2 border-gray-300 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
                      : "bg-gray-100 text-gray-400 border-2 border-gray-200 cursor-not-allowed"
                  } ${isClickable && !isActive ? 'hover:scale-105 transform transition-transform' : ''}`}
                  aria-label={`Go to ${step.label} step`}
                  title={isClickable ? `Go to ${step.label}` : 'Complete previous steps first'}
                >
                  {isCompleted ? <CheckCircle size={24} /> : step.icon}
                </button>

                {/* Connecting line for mobile */}
                {!isLast && (
                  <div className="md:hidden w-8 h-0.5 bg-gray-300 mx-2"></div>
                )}
              </div>

              {/* Step label - also clickable */}
              <button
                type="button"
                onClick={() => {
                  if (isClickable && !isActive) {
                    onStepClick(step.id);
                  }
                }}
                disabled={!isClickable}
                className={`ml-4 md:ml-0 md:mt-4 text-left ${
                  !isClickable ? 'cursor-not-allowed' : 'cursor-pointer'
                }`}
                aria-label={`Go to ${step.label} step`}
              >
                <p
                  className={`text-sm font-medium ${
                    isActive
                      ? "text-blue-600"
                      : isCompleted
                      ? (isPartiallyFilled ? "text-purple-600 hover:text-purple-700" : "text-green-600 hover:text-green-700")
                      : isClickable
                      ? "text-gray-500 hover:text-blue-600"
                      : "text-gray-400"
                  }`}
                >
                  Step {index + 1}
                </p>
                <p
                  className={`font-medium ${
                    isActive
                      ? "text-gray-900"
                      : isCompleted
                      ? "text-gray-700 hover:text-gray-900"
                      : isClickable
                      ? "text-gray-500 hover:text-gray-900"
                      : "text-gray-400"
                  }`}
                >
                  {step.label}
                </p>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}