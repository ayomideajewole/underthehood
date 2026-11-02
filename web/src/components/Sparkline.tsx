/** Tiny trend line for a stat tile. The value it trends is printed beside it, so the
 * line is decorative context, not the only way to read the number. */
export default function Sparkline({ values, color = "var(--series-1)", label }: { values: (number | null)[]; color?: string; label: string }) {
  const pts = values.filter((v): v is number => v !== null && v !== undefined);
  if (pts.length < 2) return null;
  const W = 72;
  const H = 24;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const xy = pts.map((v, i) => [(i / (pts.length - 1)) * (W - 4) + 2, H - 3 - ((v - min) / span) * (H - 6)]);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const [lx, ly] = xy[xy.length - 1];
  return (
    <svg className="spark" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <path d={d} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r={2.5} fill={color} />
    </svg>
  );
}
