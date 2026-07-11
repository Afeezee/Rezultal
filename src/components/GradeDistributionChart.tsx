"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const GRADE_ORDER = ["A", "B", "C", "D", "E", "F"];
const COLORS: Record<string, string> = {
  A: "#10b981",
  B: "#6366f1",
  C: "#f59e0b",
  D: "#f97316",
  E: "#ef4444",
  F: "#991b1b",
};

export default function GradeDistributionChart({
  distribution,
}: {
  distribution: Record<string, number>;
}) {
  const data = GRADE_ORDER.map((grade) => ({ grade, count: distribution[grade] ?? 0 }));
  const total = data.reduce((s, d) => s + d.count, 0);

  if (total === 0) {
    return (
      <p className="text-sm text-black/40 dark:text-white/40">No published scores yet.</p>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
        <XAxis dataKey="grade" fontSize={12} />
        <YAxis allowDecimals={false} fontSize={12} />
        <Tooltip />
        <Bar dataKey="count">
          {data.map((d) => (
            <Cell key={d.grade} fill={COLORS[d.grade]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
