"use client";

import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Legend,
  Tooltip,
} from "recharts";

export type ChartDataItem = {
  name: string;
  value: number;
  color: string;
};

type Props = {
  pending: number;
  approved: number;
  reverted: number;
  inProgress: number;
};

const COLORS = {
  pending: "#f59e0b", // amber-500
  approved: "#10b981", // emerald-500
  reverted: "#f43f5e", // rose-500
  inProgress: "#3b82f6", // blue-500
};

export default function ApplicationsChart({
  pending,
  approved,
  reverted,
  inProgress,
}: Props) {
  const data: ChartDataItem[] = [
    { name: "Pending", value: pending, color: COLORS.pending },
    { name: "Approved", value: approved, color: COLORS.approved },
    { name: "Reverted", value: reverted, color: COLORS.reverted },
    { name: "In progress", value: inProgress, color: COLORS.inProgress },
  ].filter((d) => d.value > 0);

  if (data.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 h-52 flex items-center justify-center">
        <p className="text-sm text-gray-500">No data to display</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
      <h2 className="text-base font-semibold text-gray-900 mb-4">
        Applications by status
      </h2>
      <div className="h-48 w-full max-w-[240px] mx-auto">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={40}
              outerRadius={58}
              paddingAngle={2}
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
                borderRadius: "8px",
                border: "1px solid #e5e7eb",
                fontSize: "13px",
              }}
            />
            <Legend
              layout="horizontal"
              align="center"
              verticalAlign="bottom"
              wrapperStyle={{ paddingTop: "8px" }}
              iconSize={8}
              iconType="circle"
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
