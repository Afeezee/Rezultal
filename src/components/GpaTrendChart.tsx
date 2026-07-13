"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
export interface GpaHistoryPoint {
  session: string;
  semester: "first" | "second";
  gpa: number;
  cgpa: number;
  classification: string;
}

export default function GpaTrendChart({ data }: { data: GpaHistoryPoint[] }) {
  if (data.length === 0) {
    return (
      <p className="text-sm text-black/40 dark:text-white/40">
        No published results yet.
      </p>
    );
  }

  const chartData = data.map((d) => ({
    label: `${d.session.slice(-4)} ${d.semester === "first" ? "S1" : "S2"}`,
    GPA: d.gpa,
    CGPA: d.cgpa,
  }));

  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={chartData} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
        <XAxis dataKey="label" fontSize={12} />
        <YAxis domain={[0, 5]} fontSize={12} />
        <Tooltip />
        <Legend />
        <Line type="monotone" dataKey="GPA" stroke="#6366f1" strokeWidth={2} dot />
        <Line type="monotone" dataKey="CGPA" stroke="#10b981" strokeWidth={2} dot />
      </LineChart>
    </ResponsiveContainer>
  );
}
