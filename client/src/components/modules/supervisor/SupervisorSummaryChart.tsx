"use client";

import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Legend,
  Tooltip,
} from "recharts";

type Props = {
  reviews: number;
  pips: number;
  confirmations: number;
};

const COLORS = {
  reviews: "#8b5cf6", // violet-500
  pips: "#f59e0b", // amber-500
  confirmations: "#10b981", // emerald-500
};

export default function SupervisorSummaryChart({
  reviews,
  pips,
  confirmations,
}: Props) {
  const data = [
    { name: "My Reviews", value: reviews, color: COLORS.reviews },
    { name: "My PIPs", value: pips, color: COLORS.pips },
    { name: "My Confirmations", value: confirmations, color: COLORS.confirmations },
  ].filter((d) => d.value > 0);

  if (data.length === 0) {
    return (
      <div className="flex h-full min-h-[220px] items-center justify-center rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <p className="text-sm text-gray-500">No pending activities</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm h-full">
      <h2 className="text-lg font-semibold text-gray-900 mb-6">Team activities overview</h2>
      <div className="mx-auto h-60 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top: 10, right: 10, bottom: 10, left: 10 }}>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={70}
              paddingAngle={5}
              dataKey="value"
              nameKey="name"
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => [value ?? 0, name]}
              contentStyle={{
                borderRadius: "12px",
                border: "1px solid #e5e7eb",
                fontSize: "13px",
                boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
              }}
            />
            <Legend
              layout="horizontal"
              align="center"
              verticalAlign="bottom"
              wrapperStyle={{ paddingTop: "20px" }}
              iconSize={10}
              iconType="circle"
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
