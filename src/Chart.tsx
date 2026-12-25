import { BarChart, Bar, ResponsiveContainer, XAxis, Tooltip } from "recharts";
import { money } from "./finance";
export default function Chart({
  points,
}: {
  points: { name: string; value: number }[];
}) {
  return (
    <div style={{ height: 164 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points}>
          <XAxis
            dataKey="name"
            axisLine={false}
            tickLine={false}
            stroke="var(--mut)"
            fontSize={12}
          />
          <Tooltip
            cursor={false}
            contentStyle={{
              background: "var(--panel)",
              border: 0,
              borderRadius: 14,
            }}
            formatter={(n) => money(Number(n))}
          />
          <Bar
            dataKey="value"
            fill="var(--blue)"
            name="Total"
            radius={[6, 6, 2, 2]}
            isAnimationActive={
              !matchMedia("(prefers-reduced-motion: reduce)").matches
            }
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
