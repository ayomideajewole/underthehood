import type { Metadata } from "next";
import { getMeta, getStates } from "@/lib/data";
import { date, month } from "@/lib/format";

export const metadata: Metadata = { title: "Data & methods" };

export default function DataPage() {
  const meta = getMeta();
  const names = Object.fromEntries(getStates().map((s) => [s.id, s.name]));
  const c = meta.coverage;
  return (
    <div className="prose">
      <h1>Data &amp; methods</h1>
      <p className="lede">
        Every number on this site is machine-read from official documents, reconciled against the totals printed in those documents,
        and linked back to the source. Last refreshed {date(meta.generated_at)}.
      </p>

      <h2>Sources</h2>
      <ul>
        {meta.sources.map((s) => (
          <li key={s.id}><a href={s.url}>{s.name}</a> — {s.covers}.</li>
        ))}
      </ul>

      <h2>Coverage</h2>
      <ul>
        <li>FAAC allocations: {month(c.faac.from)} – {month(c.faac.to)} ({c.faac.months} monthly reports), all 36 states and 774 councils.</li>
        <li>Domestic debt to {date(c.debt_domestic_latest)}; external debt to {date(c.debt_external_latest)} (USD, converted at ₦{c.fx_usd_ngn.toLocaleString("en-NG")}/$ — the CBN rate DMO used).</li>
        <li>Internally generated revenue: {c.igr_years[0]}–{c.igr_years[c.igr_years.length - 1]}.</li>
      </ul>

      <h2>Download the data</h2>
      <p>Free to reuse with attribution to the original agencies. JSON, updated with each refresh:</p>
      <ul>
        <li><a href="/data/states.json">states.json</a> — per-state FAAC by month (with deductions), IGR by year and tax type, debt series, derived metrics</li>
        <li><a href="/data/national.json">national.json</a> — FAAC by tier per month, national debt by quarter, IGR totals</li>
        <li><a href="/data/lga_index.json">lga_index.json</a> and <code>/data/lgas/&lt;state&gt;.json</code> — every council’s monthly allocation</li>
        <li><a href="/data/meta.json">meta.json</a> — sources, coverage and the integrity log below</li>
      </ul>

      <h2>How figures are defined</h2>
      <ul>
        <li><strong>Month</strong> is the month FAAC shared the money (e.g. “Aug 2026” is July revenue shared in August).</li>
        <li><strong>FAAC to the state government</strong> is OAGF Table III “Total Gross Amount”: statutory allocation, 13% derivation, ecology and VAT. “Net” is after deductions at source.</li>
        <li><strong>Extra transfers</strong> (Infrastructure Development Fund, security intervention, WHT refunds) are listed in OAGF Table I but not split by state, so they are reported only nationally.</li>
        <li><strong>Council allocation</strong> is OAGF’s per-LGC “Total Net Allocation”. It is what FAAC allocated — not proof the council received it, since many states still operate State–LG joint accounts.</li>
        <li><strong>FAAC dependence</strong> = FAAC ÷ (FAAC + IGR) for the same calendar year.</li>
        <li><strong>Per resident</strong> figures use NPC 2022 projections (the last census was 2006), so treat them as indicative.</li>
        <li>The FCT receives its federal funding through the FGN share, so it has no state-government FAAC line; its six area councils are included.</li>
      </ul>

      <h2 id="integrity">Data integrity log</h2>
      <p>
        Each monthly OAGF report is checked: the 774 council rows must add up to the report’s own per-state summary. When they don’t,
        the problem is in the source document and we flag it rather than “fix” it.
      </p>
      {meta.qa.length === 0 ? (
        <p className="muted">No inconsistencies found in the current data.</p>
      ) : (
        <table className="data">
          <thead><tr><th>Report</th><th>State</th><th>Issue</th></tr></thead>
          <tbody>
            {meta.qa.map((q) => (
              <tr key={q.month + q.state}>
                <td>{q.source ? <a href={q.source}>{month(q.month)}</a> : month(q.month)}</td>
                <td>{names[q.state] ?? q.state}</td>
                <td style={{ whiteSpace: "normal" }}>{q.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Known gaps</h2>
      <ul>
        <li>Spending: states publish budgets and quarterly budget performance reports on their own sites, in inconsistent formats. Collecting them is the next phase.</li>
        <li>Local government budgets and audited accounts are rarely published at all.</li>
        <li>News items are matched to places by keyword and may occasionally be mis-tagged.</li>
      </ul>
    </div>
  );
}
