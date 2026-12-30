interface ProgressBarProps {
  completedSteps: number;
  totalSteps: number;
  currentStepIndex: number;
}

export default function ProgressBar({
  completedSteps,
  totalSteps,
  currentStepIndex,
}: ProgressBarProps) {
  const progressPercentage =
    ((completedSteps + (currentStepIndex === totalSteps - 1 ? 1 : 0.5)) /
      totalSteps) *
    100;

  return (
    <div className="">
      <div className="flex justify-between text-sm text-gray-600 mb-2">
        <span>Progress</span>
        <span>{Math.round(progressPercentage)}%</span>
      </div>
      <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-blue-600 transition-all duration-300 rounded-full"
          style={{ width: `${progressPercentage}%` }}
        />
      </div>
    </div>
  );
}
