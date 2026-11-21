import type { Metadata } from "next";
import Link from "next/link";
import { getStates } from "@/lib/data";
import { naira, pct, ytdLabel } from "@/lib/format";

export const metadata: Metadata = { title: "Spending & wage bills", alternates: { canonical: "/spending/" } };

export default function SpendingPage() {
  const states = getStates();
  const tracked = states.filter((s) => s.spending.tracked);
  const rows = tracked.filter((s) => s.spending.latest).sort((a, b) => (b.spending.latest!.personnel_ytd ?? 0) - (a.spending.latest!.personnel_ytd ?? 0));
  const missing = tracked.filter((s) => !s.spending.latest);
  return (
    <>
      <h1>What states actually spent</h1>
      <p className="lede">
        From each state’s own quarterly Budget Implementation Report: the wage bill (personnel), overheads and capital projects, against the budget
        its House of Assembly approved.
      </p>
      <section className="section card" style={{ padding: 0 }}>
        <div className="table-scroll" style={{ maxHeight: "none" }}>
          <table className="data">
            <thead>
              <tr>
                <th>State</th>
                <th>Latest report</th>
                <th className="n">Wage bill so far</th>
                <th className="n">% of wage budget used</th>
                <th className="n">Wage bill ÷ FAAC and other federal transfers</th>
                <th className="n">Wage bill share of spending</th>
                <th className="n">Capital budget used</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const L = s.spending.latest!;
                return (
                  <tr key={s.id}>
                    <td><Link href={`/state/${s.id}/#spending`}>{s.name}</Link></td>
                    <td>{ytdLabel(L.period)}</td>
                    <td className="n">{naira(L.personnel_ytd)}</td>
                    <td className="n">{pct(L.personnel_budget_used)}</td>
                    <td className="n">{pct(L.personnel_vs_faac)}</td>
                    <td className="n">{pct(L.personnel_share_of_spend)}</td>
                    <td className="n">{pct(L.capital_budget_used)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <p className="small muted" style={{ marginTop: 10, maxWidth: 820 }}>
        Reports are cumulative from January, so compare states on the same period. A budget on track would be ~25% used after Q1, ~50% after Q2 and
        ~75% after Q3. “Wage bill ÷ FAAC and other federal transfers” above 100% means salaries alone cost more than everything the state received from Abuja.
      </p>
      {missing.length > 0 && (
        <p className="small muted" style={{ maxWidth: 820 }}>
          No report available yet: {missing.map((s) => s.name).join(", ")}.
        </p>
      )}
    </>
  );
}
