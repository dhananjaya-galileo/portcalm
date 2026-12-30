"use client";

import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Legend,
  Tooltip,
} from "recharts";

export type ExecutiveChartDataItem = {
  name: string;
  value: number;
  color: string;
};

type Props = {
  pending: number;
  approved: number;
  reverted: number;
};

const COLORS = {
  pending: "#f59e0b", // amber-500
  approved: "#10b981", // emerald-500
  reverted: "#f43f5e", // rose-500
};

export default function ExecutiveSummaryChart({
  pending,
  approved,
  reverted,
}: Props) {
  const data: ExecutiveChartDataItem[] = [
    { name: "Pending", value: pending, color: COLORS.pending },
    { name: "Approved", value: approved, color: COLORS.approved },
    { name: "Reverted", value: reverted, color: COLORS.reverted },
  ].filter((d) => d.value > 0);

  if (data.length === 0) {
    return (
      <div className="flex h-full min-h-[220px] items-center justify-center rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-sm text-slate-500">No data to display</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-base font-semibold text-slate-900">
        Applications by status
      </h2>
      <div className="mx-auto h-48 w-full max-w-[240px]">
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
