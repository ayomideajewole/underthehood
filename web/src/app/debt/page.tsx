import type { Metadata } from "next";
import Link from "next/link";
import SeriesChart from "@/components/SeriesChart";
import { faacWindow, getNational, getStates } from "@/lib/data";
import { naira, pct, quarter } from "@/lib/format";

export const metadata: Metadata = { title: "Public debt — federal vs states", alternates: { canonical: "/debt/" } };

export default function DebtPage() {
  const nat = getNational();
  const q = nat.debt_quarterly.filter((d) => d.states_domestic && d.fgn_domestic);
  const latest = q[q.length - 1];
  const states = getStates();
  const ranked = [...states].filter((s) => s.metrics.debt_total).sort((a, b) => (b.metrics.debt_total ?? 0) - (a.metrics.debt_total ?? 0));
  const max = ranked[0].metrics.debt_total ?? 1;
  const perCap = [...states].filter((s) => s.metrics.debt_per_capita).sort((a, b) => (b.metrics.debt_per_capita ?? 0) - (a.metrics.debt_per_capita ?? 0));
  const ded = states.reduce((a, s) => a + (s.metrics.debt_deductions_12m ?? 0), 0);
  const sub = latest.states_domestic + (latest.states_external ?? 0);

  return (
    <>
      <h1>Who owes what</h1>
      <p className="lede">
        Nigeria’s public debt stood at {naira(latest.total)} on {quarter(latest.as_at)}. States and the FCT account for {naira(sub)} of it ({pct(sub / latest.total)}).
        Federal debt dominates the total — but measured against what they earn, many states carry heavy loads, and {naira(ded)} of
        external-debt service was deducted from state FAAC allocations at source between {faacWindow().from} and {faacWindow().to}.
      </p>

      <section className="section card">
        <h2>Domestic debt: federal vs states &amp; FCT</h2>
        <p className="small muted">Two separate charts, because federal domestic debt is ~20× larger and would flatten the state line.</p>
        <div className="grid grid-2">
          <SeriesChart
            kind="line"
            title="FGN domestic debt by quarter"
            labels={q.map((d) => quarter(d.as_at))}
            series={[{ key: "fgn", label: "FGN domestic", color: "var(--series-1)", values: q.map((d) => d.fgn_domestic) }]}
            format="naira0"
            height={220}
            note="Federal Government"
          />
          <SeriesChart
            kind="line"
            title="States and FCT domestic debt by quarter"
            labels={q.map((d) => quarter(d.as_at))}
            series={[{ key: "st", label: "States & FCT domestic", color: "var(--series-2)", values: q.map((d) => d.states_domestic) }]}
            format="naira1"
            height={220}
            note="36 states + FCT"
          />
        </div>
        <p className="small muted">Source: DMO total public debt reports. External debt is converted at the CBN rate DMO reports (₦{latest.usd_ngn?.toLocaleString("en-NG")}/$ latest).</p>
      </section>

      <section className="section grid grid-2">
        <div className="card">
          <h2>Total debt by state</h2>
          <p className="small muted">Domestic + external (naira equivalent), latest DMO figures.</p>
          {ranked.map((s) => (
            <div className="bar-row" key={s.id}>
              <Link href={`/state/${s.id}/`}>{s.name}</Link>
              <div className="track"><div className="fill" style={{ width: `${((s.metrics.debt_total ?? 0) / max) * 100}%` }} /></div>
              <span className="v">{naira(s.metrics.debt_total)}</span>
            </div>
          ))}
        </div>
        <div className="card">
          <h2>Debt per resident</h2>
          <p className="small muted">Total debt ÷ NPC 2022 projected population. Debt relative to revenue is shown on each state page.</p>
          {perCap.map((s) => (
            <div className="bar-row" key={s.id}>
              <Link href={`/state/${s.id}/`}>{s.name}</Link>
              <div className="track"><div className="fill" style={{ width: `${((s.metrics.debt_per_capita ?? 0) / (perCap[0].metrics.debt_per_capita ?? 1)) * 100}%`, background: "var(--series-2)" }} /></div>
              <span className="v">{naira(s.metrics.debt_per_capita, 0)}</span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
