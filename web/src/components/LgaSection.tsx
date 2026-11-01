"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import ChoroplethMap from "./ChoroplethMap";
import { naira } from "@/lib/format";

type Row = { id: string; name: string; total_12m: number };

export default function LgaSection({ state, rows }: { state: string; rows: Row[] }) {
  const [q, setQ] = useState("");
  const [desc, setDesc] = useState(true);
  const values = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, r.total_12m])), [rows]);
  const names = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, r.name])), [rows]);
  const shown = useMemo(
    () => rows.filter((r) => r.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => (desc ? b.total_12m - a.total_12m : a.total_12m - b.total_12m)),
    [rows, q, desc],
  );
  const max = Math.max(...rows.map((r) => r.total_12m));
  return (
    <div className="grid grid-2" style={{ alignItems: "start" }}>
      <div>
        <ChoroplethMap
          geoUrl={`/data/geo/lga-${state}.json`}
          values={values}
          names={names}
          format={(v) => naira(v)}
          href={(id) => `/state/${state}/lga/${id}/`}
          label="Map of 12-month FAAC allocation by local government"
          height={380}
        />
      </div>
      <div>
        <div className="controls">
          <input type="search" placeholder="Find a local government…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter local governments" />
          <button className="pill" onClick={() => setDesc((d) => !d)} style={{ cursor: "pointer" }}>
            {desc ? "Highest first" : "Lowest first"}
          </button>
        </div>
        <div className="table-scroll" style={{ maxHeight: 400 }}>
          {shown.map((r) => (
            <div className="bar-row" key={r.id}>
              <Link href={`/state/${state}/lga/${r.id}/`}>{r.name}</Link>
              <div className="track"><div className="fill" style={{ width: `${(r.total_12m / max) * 100}%` }} /></div>
              <span className="v">{naira(r.total_12m)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
