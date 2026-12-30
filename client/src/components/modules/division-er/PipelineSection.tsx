import { ChevronRight } from "lucide-react";

type PipelineItem = {
  stage: string;
  count: number;
  key: string;
  color: string;
  bgColor: string;
  textColor: string;
};

type Props = {
  pipeline: PipelineItem[];
  totalValue: number;
  statusIcons: Record<string, any>;
  onViewAll: () => void;
  onStageClick: (key: string) => void;
};

export default function PipelineSection({
  pipeline,
  totalValue,
  statusIcons,
  onViewAll,
  onStageClick,
}: Props) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">
            Candidate Onboarding Pipeline
          </h2>
          <p className="text-sm text-gray-500">
            Track candidates across different stages
          </p>
        </div>

        <button
          onClick={onViewAll}
          className="text-sm font-medium text-blue-600 hover:text-blue-800 transition-colors"
          title="Open candidates table with search, filters, and sorting"
        >
          View full table →
        </button>
      </div>

      <div className="space-y-5">
        {pipeline.map((stage) => {
          const percentage = (stage.count / totalValue) * 100;
          const StatusIcon = statusIcons[stage.stage];

          return (
            <div
              key={stage.key}
              onClick={() => onStageClick(stage.key)}
              className="group cursor-pointer p-4 rounded-xl border border-gray-200 hover:border-gray-300 hover:bg-gray-50 transition-all duration-300"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${stage.bgColor}`}>
                    <StatusIcon className={`h-5 w-5 ${stage.textColor}`} />
                  </div>
                  <span className="font-medium text-gray-900">
                    {stage.stage}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-lg font-bold text-gray-900">
                    {stage.count}
                  </span>
                  <ChevronRight className="h-4 w-4 text-gray-400 group-hover:text-blue-600 transition-colors" />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-sm text-gray-500">
                  <span>Progress</span>
                  <span>{percentage.toFixed(1)}%</span>
                </div>

                <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${stage.color}`}
                    style={{ width: `${percentage}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
