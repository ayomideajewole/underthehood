"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import ChoroplethMap from "./ChoroplethMap";
import { naira, pct } from "@/lib/format";

export type ExplorerRow = {
  id: string;
  name: string;
  zone: string;
  faac_12m: number | null;
  lga_faac_12m: number | null;
  faac_per_capita_12m: number | null;
  igr_year: number | null;
  faac_dependency: number | null;
  debt_total: number | null;
  debt_per_capita: number | null;
  debt_deductions_12m: number | null;
};

type MetricKey = Exclude<keyof ExplorerRow, "id" | "name" | "zone">;

const METRICS: { key: MetricKey; label: string; fmt: (v: number) => string; help: string }[] = [
  { key: "faac_12m", label: "FAAC to state govt (12m)", fmt: (v) => naira(v), help: "Gross Federation Account allocation to the state government, last 12 months, including 13% derivation." },
  { key: "lga_faac_12m", label: "FAAC to its LGs (12m)", fmt: (v) => naira(v), help: "Net allocation to all local government councils in the state, last 12 months." },
  { key: "faac_per_capita_12m", label: "FAAC per resident", fmt: (v) => naira(v), help: "State-government FAAC (12m) divided by NPC 2022 projected population." },
  { key: "igr_year", label: "Own revenue (IGR)", fmt: (v) => naira(v), help: "Internally generated revenue in the latest NBS year." },
  { key: "faac_dependency", label: "FAAC dependence", fmt: (v) => pct(v), help: "Share of (FAAC + IGR) that came from FAAC in the same calendar year. Higher = more reliant on shared oil/VAT money." },
  { key: "debt_total", label: "Total debt", fmt: (v) => naira(v), help: "DMO domestic + external debt (external converted at the CBN rate DMO used)." },
  { key: "debt_per_capita", label: "Debt per resident", fmt: (v) => naira(v), help: "Total debt divided by NPC 2022 projected population." },
  { key: "debt_deductions_12m", label: "Debt deducted at source (12m)", fmt: (v) => naira(v), help: "External-debt service deducted from FAAC before the state received it, last 12 months." },
];

export default function StateExplorer({ rows, year }: { rows: ExplorerRow[]; year: number }) {
  const [metric, setMetric] = useState<MetricKey>("faac_12m");
  const [sort, setSort] = useState<{ key: MetricKey | "name"; dir: 1 | -1 }>({ key: "faac_12m", dir: -1 });
  const m = METRICS.find((x) => x.key === metric)!;
  const values = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, r[metric]])), [rows, metric]);
  const names = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, r.name])), [rows]);
  const sorted = useMemo(() => {
    const out = [...rows];
    out.sort((a, b) => {
      if (sort.key === "name") return a.name.localeCompare(b.name) * sort.dir;
      const av = a[sort.key] ?? -Infinity;
      const bv = b[sort.key] ?? -Infinity;
      return (av > bv ? 1 : av < bv ? -1 : 0) * sort.dir;
    });
    return out;
  }, [rows, sort]);
  const th = (key: MetricKey | "name", label: string, n = true) => (
    <th
      className={n ? "n" : undefined}
      onClick={() => setSort((s) => ({ key, dir: s.key === key ? ((-s.dir) as 1 | -1) : -1 }))}
      aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
    >
      {label} {sort.key === key ? (sort.dir === 1 ? "▲" : "▼") : ""}
    </th>
  );

  return (
    <div>
      <div className="controls" role="toolbar" aria-label="Map metric">
        <div className="seg">
          {METRICS.map((x) => (
            <button key={x.key} aria-pressed={metric === x.key} onClick={() => { setMetric(x.key); setSort({ key: x.key, dir: -1 }); }}>
              {x.label}
            </button>
          ))}
        </div>
      </div>
      <p className="small muted" style={{ maxWidth: 760 }}>{m.help}{metric === "igr_year" || metric === "faac_dependency" ? ` (${year})` : ""}</p>
      <div className="grid grid-2" style={{ alignItems: "start" }}>
        <div className="card">
          <ChoroplethMap geoUrl="/data/geo/states.json" values={values} names={names} format={m.fmt} href={(id) => `/state/${id}/`} label={`Map of ${m.label} by state`} />
        </div>
        <div className="card" style={{ padding: 0 }}>
          <div className="table-scroll" style={{ maxHeight: 520 }}>
            <table className="data">
              <thead>
                <tr>
                  <th>#</th>
                  {th("name", "State", false)}
                  {th(metric, m.label)}
                  {metric !== "faac_dependency" && th("faac_dependency", "FAAC dep.")}
                </tr>
              </thead>
              <tbody>
                {sorted.map((r, i) => (
                  <tr key={r.id}>
                    <td className="muted">{i + 1}</td>
                    <td><Link href={`/state/${r.id}/`}>{r.name}</Link></td>
                    <td className="n">{r[metric] === null ? "—" : m.fmt(r[metric] as number)}</td>
                    {metric !== "faac_dependency" && <td className="n">{pct(r.faac_dependency)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
