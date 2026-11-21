import type { Metadata } from "next";
import Link from "next/link";
import { faacWindow, getStates } from "@/lib/data";
import { naira, pct } from "@/lib/format";

export const metadata: Metadata = { title: "All states and the FCT", alternates: { canonical: "/states/" } };

export default function StatesIndex() {
  const states = getStates();
  const zones = [...new Set(states.map((s) => s.zone))].sort();
  return (
    <>
      <h1>States and the FCT</h1>
      <p className="lede">Pick a state to see its monthly allocations, every local government’s share, its debt and own revenue.</p>
      {zones.map((z) => (
        <section className="section" key={z}>
          <h2>{z}</h2>
          <div className="grid grid-3">
            {states.filter((s) => s.zone === z).map((s) => (
              <Link key={s.id} href={`/state/${s.id}/`} className="card" style={{ color: "inherit", textDecoration: "none" }}>
                <h3>{s.name}</h3>
                <div className="small muted">{s.lga_count} {s.id === "fct" ? "area councils" : "LGAs"}</div>
                <div className="small muted" style={{ marginTop: 8 }}>{faacWindow().label}</div>
                <div className="small">
                  {s.id !== "fct" && <>FAAC <strong>{naira(s.metrics.faac_12m)}</strong> · </>}
                  Councils <strong>{naira(s.metrics.lga_faac_12m)}</strong>
                </div>
                <div className="small muted">
                  Debt {naira(s.metrics.debt_total)}{s.metrics.faac_dependency !== null ? ` · FAAC dependence ${pct(s.metrics.faac_dependency)}` : ""}
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
