export default function QuickInsights() {
  return (
    <div className="bg-gradient-to-br from-gray-900 to-gray-800 rounded-2xl p-6 text-white">
      <h3 className="font-semibold mb-4">Quick Insights</h3>

      <div className="space-y-4">
        <div className="flex items-center justify-between p-3 bg-white/10 rounded-xl backdrop-blur-sm">
          <span className="text-sm text-gray-300">Avg. Processing Time</span>
          <span className="font-semibold">7.2 days</span>
        </div>

        <div className="flex items-center justify-between p-3 bg-white/10 rounded-xl backdrop-blur-sm">
          <span className="text-sm text-gray-300">Completion Rate</span>
          <span className="font-semibold text-emerald-400">89.5%</span>
        </div>

        <div className="flex items-center justify-between p-3 bg-white/10 rounded-xl backdrop-blur-sm">
          <span className="text-sm text-gray-300">Pending Actions</span>
          <span className="font-semibold text-amber-400">12</span>
        </div>
      </div>
    </div>
  );
}
