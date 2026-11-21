"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import ChoroplethMap from "./ChoroplethMap";
import Sparkline from "./Sparkline";
import { naira, pct } from "@/lib/format";

export type ExplorerRow = {
  id: string;
  name: string;
  zone: string;
  lga_count: number;
  faac_12m: number | null;
  lga_faac_12m: number | null;
  faac_per_capita_12m: number | null;
  igr_year: number | null;
  igr_per_capita: number | null;
  vat_12m: number | null;
  faac_dependency: number | null;
  debt_total: number | null;
  debt_per_capita: number | null;
  debt_deductions_12m: number | null;
  faac_spark: (number | null)[];
  lga_spark: (number | null)[];
  top_lga: { id: string; name: string; total: number } | null;
};

type MetricKey = "faac_12m" | "lga_faac_12m" | "faac_per_capita_12m" | "igr_year" | "igr_per_capita" | "vat_12m" | "faac_dependency" | "debt_total" | "debt_per_capita" | "debt_deductions_12m";

const METRICS: { key: MetricKey; label: string; fmt: (v: number) => string; help: string }[] = [
  { key: "faac_12m", label: "FAAC to state", fmt: (v) => naira(v), help: "Gross FAAC allocation to the state government, {period} (incl. 13% derivation)." },
  { key: "lga_faac_12m", label: "FAAC to its LGs", fmt: (v) => naira(v), help: "Net allocation to all the state's local government councils, {period}." },
  { key: "faac_per_capita_12m", label: "FAAC per resident", fmt: (v) => naira(v), help: "State FAAC, {period}, ÷ NPC 2022 projected population. Population estimates are uncertain." },
  { key: "igr_year", label: "Own revenue", fmt: (v) => naira(v), help: "Internally generated revenue (IGR), latest NBS year." },
  { key: "igr_per_capita", label: "Own revenue per resident", fmt: (v) => naira(v), help: "IGR ÷ NPC 2022 projected population." },
  { key: "vat_12m", label: "VAT received", fmt: (v) => naira(v), help: "VAT paid to the state government, {period} (states get 55% of the VAT pool since Jan 2026)." },
  { key: "faac_dependency", label: "FAAC dependence", fmt: (v) => pct(v), help: "Share of (FAAC + IGR) that came from FAAC in the same year. Higher = more reliant on shared money." },
  { key: "debt_total", label: "Debt", fmt: (v) => naira(v), help: "DMO domestic + external debt (external at the CBN rate DMO used)." },
  { key: "debt_per_capita", label: "Debt per resident", fmt: (v) => naira(v), help: "Total debt ÷ NPC 2022 projected population." },
  { key: "debt_deductions_12m", label: "Debt deducted at source", fmt: (v) => naira(v), help: "External-debt service deducted from FAAC before the state received it, {period}." },
];

export default function MapExplorer({ rows, year, period }: { rows: ExplorerRow[]; year: number; period: string }) {
  const [metric, setMetric] = useState<MetricKey>("faac_12m");
  const [hover, setHover] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [view, setView] = useState<"map" | "list">("map");
  const [desc, setDesc] = useState(true);
  const m = METRICS.find((x) => x.key === metric)!;
  const values = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, r[metric]])), [rows, metric]);
  const names = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, r.name])), [rows]);
  const ranked = useMemo(
    () => [...rows].filter((r) => r[metric] !== null).sort((a, b) => ((b[metric] as number) - (a[metric] as number)) * (desc ? 1 : -1)),
    [rows, metric, desc],
  );
  const byMetric = useMemo(
    () => rows.filter((r) => r[metric] !== null).sort((a, b) => (b[metric] as number) - (a[metric] as number)),
    [rows, metric],
  );
  const rankOf = (id: string) => byMetric.findIndex((r) => r.id === id) + 1;
  const focus = rows.find((r) => r.id === (hover ?? picked));
  const panel = useRef<HTMLElement>(null);

  // On phones the picked state opens as a sheet; a tap anywhere outside it (other than on another
  // state, which switches the sheet) closes it. Taps only: a scroll that starts outside doesn't.
  useEffect(() => {
    if (!picked) return;
    let start: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      const t = e.target as Element;
      start = panel.current?.contains(t) || t.closest(".map path") ? null : { x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 10) setPicked(null);
      start = null;
    };
    document.addEventListener("pointerdown", down);
    document.addEventListener("pointerup", up);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointerup", up);
    };
  }, [picked]);

  return (
    <div>
      <div className="controls" style={{ marginBottom: 8 }}>
        <div className="chips" role="toolbar" aria-label="Colour the map by">
          {METRICS.map((x) => (
            <button key={x.key} className="chip" aria-pressed={metric === x.key} onClick={() => setMetric(x.key)}>
              {x.label}
            </button>
          ))}
        </div>
      </div>
      <div className="explorer">
        <div className="card" style={{ padding: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <span className="small muted">{m.help.replace("{period}", period)}{metric === "igr_year" || metric === "faac_dependency" || metric === "igr_per_capita" ? ` (${year})` : ""}</span>
            <div className="seg" role="group" aria-label="View">
              <button aria-pressed={view === "map"} onClick={() => setView("map")}>Map</button>
              <button aria-pressed={view === "list"} onClick={() => setView("list")}>List</button>
            </div>
          </div>
          {view === "map" ? (
            <ChoroplethMap
              geoUrl="/data/geo/states.json"
              values={values}
              names={names}
              format={m.fmt}
              href={(id) => `/state/${id}/`}
              label={`Map of ${m.label} by state. Select a state to open it.`}
              height={480}
              onHover={setHover}
              onPick={setPicked}
              selected={hover ?? picked}
            />
          ) : (
            <div className="table-scroll" style={{ maxHeight: 500 }}>
              <table className="data">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>State</th>
                    <th className="n" onClick={() => setDesc((d) => !d)} aria-sort={desc ? "descending" : "ascending"}>
                      {m.label} {desc ? "▼" : "▲"}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ranked.map((r, i) => (
                    <tr key={r.id} onMouseEnter={() => setHover(r.id)} onMouseLeave={() => setHover(null)}>
                      <td className="muted">{desc ? i + 1 : ranked.length - i}</td>
                      <td><Link href={`/state/${r.id}/`}>{r.name}</Link></td>
                      <td className="n">{m.fmt(r[metric] as number)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <aside ref={panel} className={`card panel${picked && (!hover || hover === picked) ? " is-sheet" : ""}`} aria-live="polite">
          {focus ? (
            <>
              {picked && (!hover || hover === picked) && (
                <button className="btn-quiet panel-close" onClick={() => setPicked(null)} aria-label="Close">
                  Close
                </button>
              )}
              <div className="eyebrow">{focus.zone} · {focus.lga_count} {focus.id === "fct" ? "area councils" : "LGAs"}</div>
              <h2>{focus.name}{focus.id === "fct" ? "" : " State"}</h2>
              <div className="small muted">
                <span className="panel-figure">{focus[metric] === null ? "—" : m.fmt(focus[metric] as number)}</span>
                {m.label}
                {focus[metric] !== null && ` · #${rankOf(focus.id)} of ${byMetric.length}`}
              </div>
              <div className="rows">
                {focus.id !== "fct" && (
                  <div className="r"><span className="k">FAAC to state, {period}</span><Sparkline values={focus.faac_spark} color="var(--series-2)" label="Monthly trend" /><span className="v">{naira(focus.faac_12m)}</span></div>
                )}
                <div className="r"><span className="k">Its {focus.lga_count} {focus.id === "fct" ? "councils" : "LGs"}, {period}</span><Sparkline values={focus.lga_spark} color="var(--series-3)" label="Monthly trend" /><span className="v">{naira(focus.lga_faac_12m)}</span></div>
                <div className="r"><span className="k">Own revenue ({year})</span><span /><span className="v">{naira(focus.igr_year)}</span></div>
                {focus.vat_12m !== null && focus.faac_12m ? (
                  <div className="r"><span className="k">VAT share of its FAAC</span><span /><span className="v">{pct(focus.vat_12m / focus.faac_12m)}</span></div>
                ) : null}
                <div className="r"><span className="k">FAAC dependence</span><span /><span className="v">{pct(focus.faac_dependency)}</span></div>
                <div className="r"><span className="k">Debt</span><span /><span className="v">{naira(focus.debt_total)}</span></div>
                {focus.top_lga && (
                  <div className="r"><span className="k">Biggest council: {focus.top_lga.name}</span><span /><span className="v">{naira(focus.top_lga.total)}</span></div>
                )}
              </div>
              <Link className="cta" href={`/state/${focus.id}/`}>Open {focus.name} →</Link>
            </>
          ) : (
            <>
              <div className="eyebrow">Explore</div>
              <h2>Hover or tap a state</h2>
              <p className="small muted">Click a state to see every local government’s share, its debt, own revenue and spending news.</p>
              <div className="rows">
                <div className="small" style={{ fontWeight: 600 }}>Top 5 · {m.label}</div>
                {byMetric.slice(0, 5).map((r, i) => (
                  <div className="r" key={r.id}>
                    <Link href={`/state/${r.id}/`} onMouseEnter={() => setHover(r.id)} onMouseLeave={() => setHover(null)}>{i + 1}. {r.name}</Link>
                    <span />
                    <span className="v">{m.fmt(r[metric] as number)}</span>
                  </div>
                ))}
                <div className="small" style={{ fontWeight: 600, marginTop: 8 }}>Bottom 3</div>
                {byMetric.slice(-3).map((r, i) => (
                  <div className="r" key={r.id}>
                    <Link href={`/state/${r.id}/`} onMouseEnter={() => setHover(r.id)} onMouseLeave={() => setHover(null)}>{byMetric.length - 2 + i}. {r.name}</Link>
                    <span />
                    <span className="v">{m.fmt(r[metric] as number)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
