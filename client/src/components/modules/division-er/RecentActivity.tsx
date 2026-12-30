type Candidate = {
  id: string;
  name: string;
  position: string;
  status: string;
  statusColor: string;
  updatedAt: string;
  avatarColor: string;
};

type Props = {
  candidates: Candidate[];
  statusIcons: Record<string, any>;
  onCandidateClick: (id: string) => void;
};

export default function RecentActivity({
  candidates,
  statusIcons,
  onCandidateClick,
}: Props) {
  const getInitials = (name: string) =>
    name
      .split(" ")
      .map((word) => word[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold text-gray-900">Recent Activity</h2>
        <div className="text-xs font-medium px-3 py-1 bg-blue-100 text-blue-800 rounded-full">
          {candidates.length} updates
        </div>
      </div>

      <div className="space-y-4">
        {candidates.map((candidate) => {
          const StatusIcon =
            statusIcons[candidate.status] ?? statusIcons["New / Submitted"];

          return (
            <div
              key={candidate.id}
              onClick={() => onCandidateClick(candidate.id)}
              className="group cursor-pointer p-4 rounded-xl border border-gray-200 hover:border-gray-300 hover:bg-gray-50 transition-all duration-300"
            >
              <div className="flex items-start gap-3">
                <div
                  className={`${candidate.avatarColor} w-10 h-10 rounded-full flex items-center justify-center text-white font-medium text-sm`}
                >
                  {getInitials(candidate.name)}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-medium text-gray-900 truncate">
                        {candidate.name}
                      </h4>
                      <p className="text-sm text-gray-500">
                        {candidate.position}
                      </p>
                    </div>
                    <span className="text-xs text-gray-400 whitespace-nowrap">
                      {candidate.updatedAt}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 mt-3">
                    <div
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${candidate.statusColor}`}
                    >
                      <StatusIcon className="h-3 w-3" />
                      {candidate.status}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
