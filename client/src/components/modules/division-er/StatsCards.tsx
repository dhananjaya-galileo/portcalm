import { ChevronRight } from "lucide-react";
import { useState } from "react";

type StatItem = {
  title: string;
  value: number;
  icon: any;
  color: string;
  route: string;
};

type Props = {
  items: StatItem[];
  totalValue: number;
  onNavigate: (route: string) => void;
};

export default function StatsCards({ items, totalValue, onNavigate }: Props) {
  const [hoveredCard, setHoveredCard] = useState<string | null>(null);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
      {items.map((item) => (
        <div
          key={item.title}
          onMouseEnter={() => setHoveredCard(item.title)}
          onMouseLeave={() => setHoveredCard(null)}
          onClick={() => onNavigate(item.route)}
          className={`relative group cursor-pointer transition-all duration-300 ${
            hoveredCard === item.title ? "scale-[1.02]" : ""
          }`}
        >
          <div className="absolute inset-0 bg-gradient-to-br from-white to-gray-50 rounded-2xl border border-gray-200 shadow-sm group-hover:shadow-xl transition-shadow" />

          <div className="relative p-6">
            <div className="flex items-start justify-between mb-4">
              <div className={`p-3 rounded-xl ${item.color} shadow-lg`}>
                <item.icon className="h-6 w-6 text-white" />
              </div>
              <ChevronRight
                className={`h-5 w-5 ${
                  hoveredCard === item.title ? "text-blue-600" : "text-gray-400"
                } transition-colors`}
              />
            </div>

            <div>
              <p className="text-sm font-medium text-gray-500 mb-1">
                {item.title}
              </p>
              <p className="text-3xl font-bold text-gray-900 mb-2">
                {item.value}
              </p>

              <div className="flex items-center gap-2">
                <div className="w-full h-2 rounded-full bg-gray-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${item.color.replace(
                      "bg-gradient-to-br",
                      "bg-gradient-to-r",
                    )}`}
                    style={{ width: `${(item.value / totalValue) * 100}%` }}
                  />
                </div>

                <span className="text-sm text-gray-500">
                  {((item.value / totalValue) * 100).toFixed(0)}%
                </span>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
