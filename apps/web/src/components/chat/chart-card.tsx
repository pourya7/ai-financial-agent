"use client";

import { useMemo } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

/** Palette for multiple series */
const COLORS = [
  "#3b82f6", // blue-500
  "#10b981", // emerald-500
  "#f59e0b", // amber-500
  "#8b5cf6", // violet-500
  "#ef4444", // red-500
  "#06b6d4", // cyan-500
];

interface ChartInput {
  chart_type: string;
  title: string;
  x_label: string;
  y_label: string;
  data: Record<string, unknown>[];
  series: string[];
}

interface ChartCardProps {
  input: ChartInput;
}

export function ChartCard({ input }: ChartCardProps) {
  const { chart_type, title, x_label, y_label, data, series } = input;

  // Memoize so recharts doesn't re-animate on every parent render
  const chartData = useMemo(() => data ?? [], [data]);

  if (!chartData.length || !series?.length) {
    return (
      <div className="my-3 min-w-[320px] overflow-hidden rounded-xl border border-zinc-200 bg-white px-4 py-6 text-center dark:border-zinc-700 dark:bg-zinc-900">
        <p className="text-xs text-zinc-400">Chart: {title ?? "No data available"}</p>
      </div>
    );
  }

  const renderChart = () => {
    const commonProps = {
      data: chartData,
      margin: { top: 8, right: 16, bottom: 4, left: 8 },
    };

    const xAxis = (
      <XAxis
        dataKey={x_label}
        tick={{ fontSize: 11 }}
        stroke="#a1a1aa"
        tickLine={false}
        axisLine={false}
      />
    );
    const yAxis = (
      <YAxis
        tick={{ fontSize: 11 }}
        stroke="#a1a1aa"
        tickLine={false}
        axisLine={false}
        width={52}
      />
    );
    const grid = <CartesianGrid strokeDasharray="3 3" stroke="#27272a" opacity={0.4} />;
    const tooltip = (
      <Tooltip
        contentStyle={{
          backgroundColor: "#18181b",
          border: "1px solid #3f3f46",
          borderRadius: 8,
          fontSize: 12,
        }}
        labelStyle={{ color: "#a1a1aa" }}
        itemStyle={{ color: "#e4e4e7" }}
      />
    );
    const legend = series.length > 1 ? <Legend wrapperStyle={{ fontSize: 12 }} /> : null;

    switch (chart_type) {
      case "line":
        return (
          <LineChart {...commonProps}>
            {grid}
            {xAxis}
            {yAxis}
            {tooltip}
            {legend}
            {series.map((s, i) => (
              <Line
                key={s}
                type="monotone"
                dataKey={s}
                stroke={COLORS[i % COLORS.length]}
                strokeWidth={2}
                dot={{ r: 3 }}
                activeDot={{ r: 5 }}
              />
            ))}
          </LineChart>
        );

      case "area":
        return (
          <AreaChart {...commonProps}>
            {grid}
            {xAxis}
            {yAxis}
            {tooltip}
            {legend}
            {series.map((s, i) => (
              <Area
                key={s}
                type="monotone"
                dataKey={s}
                stroke={COLORS[i % COLORS.length]}
                fill={COLORS[i % COLORS.length]}
                fillOpacity={0.15}
                strokeWidth={2}
              />
            ))}
          </AreaChart>
        );

      case "bar":
      default:
        return (
          <BarChart {...commonProps}>
            {grid}
            {xAxis}
            {yAxis}
            {tooltip}
            {legend}
            {series.map((s, i) => (
              <Bar
                key={s}
                dataKey={s}
                fill={COLORS[i % COLORS.length]}
                radius={[4, 4, 0, 0]}
              />
            ))}
          </BarChart>
        );
    }
  };

  return (
    <div className="my-3 min-w-[320px] overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
      {/* Title bar */}
      <div className="border-b border-zinc-100 px-4 py-2 dark:border-zinc-800">
        <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
          {title}
        </p>
        {y_label && (
          <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
            {y_label}
          </p>
        )}
      </div>

      {/* Chart — explicit height so ResponsiveContainer can measure */}
      <div className="px-2 py-3" style={{ width: "100%", height: 240 }}>
        <ResponsiveContainer width="100%" height="100%">
          {renderChart()}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
