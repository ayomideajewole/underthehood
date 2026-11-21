"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { FORMATS, type FormatKey } from "@/lib/format";

export type Series = { key: string; label: string; color: string; values: (number | null)[] };

type Props = {
  labels: string[]; // x categories, already formatted
  series: Series[];
  kind?: "stacked" | "line";
  height?: number;
  format: FormatKey;
  title: string; // used for the table caption / aria
  note?: React.ReactNode;
};

const PAD = { top: 12, right: 12, bottom: 28, left: 64 };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

export default function SeriesChart({ labels, series, kind = "stacked", height = 260, format: formatKey, title, note }: Props) {
  const format = FORMATS[formatKey];
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // Draw at the container's real pixel width so axis text stays legible in narrow cards.
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // A finger lifting doesn't end the reading, so a touch tooltip stays until the reader taps elsewhere.
  useEffect(() => {
    if (hover === null) return;
    const off = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setHover(null);
    document.addEventListener("pointerdown", off);
    return () => document.removeEventListener("pointerdown", off);
  }, [hover]);
  const H = height;
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const n = labels.length;

  const max = useMemo(() => {
    if (kind === "stacked") {
      return niceMax(Math.max(...labels.map((_, i) => series.reduce((a, s) => a + (s.values[i] ?? 0), 0))));
    }
    return niceMax(Math.max(...series.flatMap((s) => s.values.map((v) => v ?? 0))));
  }, [labels, series, kind]);

  const y = (v: number) => PAD.top + ih - (v / max) * ih;
  const band = iw / Math.max(n, 1);
  const xMid = (i: number) => PAD.left + band * i + band / 2;
  const barW = Math.max(2, Math.min(28, band - 4));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const labelEvery = Math.ceil(n / Math.max(3, Math.floor(iw / 64)));

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.floor((px - PAD.left) / band);
    setHover(i >= 0 && i < n ? i : null);
  }

  const tipLeft = hover === null ? 0 : (xMid(hover) / W) * 100;

  return (
    <div className="chart" ref={ref}>
      {series.length > 1 && (
        <div className="legend" aria-hidden>
          {series.map((s) => (
            <span key={s.key}>
              <span className={kind === "line" ? "ln" : "sw"} style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      )}
      {!showTable && (
        // pan-y: a sideways drag scrubs the bars; Chrome on Android otherwise takes it as a scroll and cancels
        // it. Set on the <svg>, since Chrome ignores touch-action on shapes inside it.
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} style={{ touchAction: "pan-y" }}>
          <g className="grid">
            {ticks.map((t, i) => (
              <g key={i}>
                <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className={i === 0 ? "baseline" : undefined} />
                <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end">
                  {format(t)}
                </text>
              </g>
            ))}
          </g>
          {labels.map((l, i) =>
            i % labelEvery === 0 ? (
              <text key={l + i} x={xMid(i)} y={H - 8} textAnchor="middle">
                {l}
              </text>
            ) : null,
          )}
          {kind === "stacked" &&
            labels.map((_, i) => {
              let acc = 0;
              return (
                <g key={i} opacity={hover === null || hover === i ? 1 : 0.55}>
                  {series.map((s, si) => {
                    const v = s.values[i] ?? 0;
                    if (v <= 0) return null;
                    const y0 = y(acc);
                    acc += v;
                    const y1 = y(acc);
                    const top = si === series.length - 1 || series.slice(si + 1).every((t) => !(t.values[i] ?? 0));
                    const h = Math.max(0, y0 - y1 - (si > 0 ? 2 : 0));
                    return (
                      <rect key={s.key} x={xMid(i) - barW / 2} y={y1} width={barW} height={h} fill={s.color} rx={top ? 3 : 0} />
                    );
                  })}
                </g>
              );
            })}
          {kind === "line" &&
            series.map((s) => {
              const pts = s.values.map((v, i) => (v === null ? "" : `${xMid(i)},${y(v)}`));
              const d = pts.reduce((acc, p, i) => (p ? acc + (acc && pts[i - 1] ? "L" : "M") + p : acc), "");
              return (
                <g key={s.key}>
                  <path d={d} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" />
                  {s.values.map((v, i) =>
                    v === null ? null : (
                      <circle key={i} cx={xMid(i)} cy={y(v)} r={hover === i ? 4.5 : n > 24 ? 0 : 3} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
                    ),
                  )}
                </g>
              );
            })}
          {hover !== null && kind === "line" && (
            <line x1={xMid(hover)} x2={xMid(hover)} y1={PAD.top} y2={PAD.top + ih} stroke="var(--axis)" />
          )}
          <rect
            x={PAD.left}
            y={PAD.top}
            width={iw}
            height={ih}
            fill="transparent"
            onPointerDown={onMove}
            onPointerMove={onMove}
            onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
          />
        </svg>
      )}
      {!showTable && hover !== null && (
        <div
          className="tooltip"
          style={{ left: `clamp(0px, calc(${tipLeft}% - 80px), calc(100% - 180px))`, top: 28 }}
          role="status"
        >
          <div className="t-title">{labels[hover]}</div>
          {series.map((s) => (
            <div className="t-row" key={s.key}>
              <span>
                <span className="key" style={{ background: s.color }} />
                {s.label}
              </span>
              <strong>{s.values[hover] === null ? "—" : format(s.values[hover] as number)}</strong>
            </div>
          ))}
          {kind === "stacked" && series.length > 1 && (
            <div className="t-row" style={{ borderTop: "1px solid var(--grid)", marginTop: 4, paddingTop: 4 }}>
              <span>Total</span>
              <strong>{format(series.reduce((a, s) => a + (s.values[hover] ?? 0), 0))}</strong>
            </div>
          )}
        </div>
      )}
      {showTable && (
        <div className="table-scroll" style={{ maxHeight: height + 40 }}>
          <table className="data">
            <caption className="small muted" style={{ textAlign: "left", padding: "4px 0" }}>{title}</caption>
            <thead>
              <tr>
                <th>Period</th>
                {series.map((s) => (
                  <th key={s.key} className="n">{s.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {labels.map((l, i) => (
                <tr key={l + i}>
                  <td>{l}</td>
                  {series.map((s) => (
                    <td key={s.key} className="n">{s.values[i] === null ? "—" : format(s.values[i] as number)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="small muted" style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 6, flexWrap: "wrap" }}>
        <span>{note}</span>
        <button
          onClick={() => setShowTable((v) => !v)}
          style={{ background: "none", border: "none", color: "var(--indigo)", cursor: "pointer", font: "inherit", padding: 0 }}
        >
          {showTable ? "Show chart" : "Show table"}
        </button>
      </div>
    </div>
  );
}
