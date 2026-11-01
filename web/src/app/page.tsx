import Link from "next/link";
import SeriesChart from "@/components/SeriesChart";
import StateExplorer, { type ExplorerRow } from "@/components/StateExplorer";
import NewsList from "@/components/NewsList";
import { getMeta, getNational, getNews, getStates } from "@/lib/data";
import { month, naira, pct, quarter } from "@/lib/format";

export default function Home() {
  const nat = getNational();
  const states = getStates();
  const meta = getMeta();
  const last12 = nat.faac_monthly.filter((r) => nat.last12.includes(r.month));
  const sum = (f: (r: (typeof last12)[number]) => number) => last12.reduce((a, r) => a + f(r), 0);
  const fg = sum((r) => r.fgn ?? 0);
  const st = sum((r) => (r.states ?? 0) + r.derivation);
  const lg = sum((r) => r.lgcs ?? 0);
  const extra = sum((r) => r.extra_to_states.reduce((a, x) => a + x.amount, 0));
  const total = fg + st + lg;
  const debt = nat.debt_quarterly[nat.debt_quarterly.length - 1];
  const subDebt = debt.states_domestic + (debt.states_external ?? 0);
  const year = states[0].metrics.year;
  const dep70 = states.filter((s) => (s.metrics.faac_dependency ?? 0) >= 0.7).length;
  const lgTotal12 = states.reduce((a, s) => a + (s.metrics.lga_faac_12m ?? 0), 0);

  const rows: ExplorerRow[] = states.map((s) => ({
    id: s.id, name: s.name, zone: s.zone,
    faac_12m: s.metrics.faac_12m, lga_faac_12m: s.metrics.lga_faac_12m,
    faac_per_capita_12m: s.metrics.faac_per_capita_12m, igr_year: s.metrics.igr_year,
    faac_dependency: s.metrics.faac_dependency, debt_total: s.metrics.debt_total,
    debt_per_capita: s.metrics.debt_per_capita, debt_deductions_12m: s.metrics.debt_deductions_12m,
  }));

  const chartMonths = nat.faac_monthly.slice(-24);
  const from = month(nat.last12[0]);
  const to = month(nat.last12[nat.last12.length - 1]);

  return (
    <>
      <section className="hero">
        <div className="eyebrow">Federation Account · {from} – {to}</div>
        <h1>
          {naira(st + lg)} of shared revenue went to states and local governments in the last 12 months — {pct((st + lg) / total)} of everything FAAC distributed.
        </h1>
        <p className="lede">
          Nigeria’s oil, VAT and tax revenue is pooled and shared every month. Governors and council chairmen now receive more of it
          than the federal government does. Under The Hood shows exactly how much each state and each of the 774 local governments
          got, what they owe, and what is being reported about how it is spent.
        </p>
        <div className="split" role="img" aria-label={`Federal ${pct(fg / total)}, states ${pct(st / total)}, local governments ${pct(lg / total)}`}>
          <div style={{ width: `${(fg / total) * 100}%`, background: "var(--series-1)" }} />
          <div style={{ width: `${(st / total) * 100}%`, background: "var(--series-2)" }} />
          <div style={{ width: `${(lg / total) * 100}%`, background: "var(--series-3)" }} />
        </div>
        <div className="legend">
          <span><span className="sw" style={{ background: "var(--series-1)" }} />Federal Government {naira(fg)} ({pct(fg / total)})</span>
          <span><span className="sw" style={{ background: "var(--series-2)" }} />36 states incl. 13% derivation {naira(st)} ({pct(st / total)})</span>
          <span><span className="sw" style={{ background: "var(--series-3)" }} />774 local governments {naira(lg)} ({pct(lg / total)})</span>
        </div>
      </section>

      <section className="section grid grid-4">
        <div className="card stat">
          <div className="label">Extra federal transfers to states (12m)</div>
          <div className="value">{naira(extra)}</div>
          <div className="note">Infrastructure Development Fund, security intervention and refunds — paid on top of FAAC shares.</div>
        </div>
        <div className="card stat">
          <div className="label">States still ≥70% dependent on FAAC</div>
          <div className="value">{dep70} of 36</div>
          <div className="note">FAAC ÷ (FAAC + own revenue), {year}.</div>
        </div>
        <div className="card stat">
          <div className="label">States &amp; FCT debt, {quarter(debt.as_at)}</div>
          <div className="value">{naira(subDebt)}</div>
          <div className="note">{pct(subDebt / debt.total)} of Nigeria’s {naira(debt.total)} public debt. <Link href="/debt/">See debt</Link></div>
        </div>
        <div className="card stat">
          <div className="label">Allocated to LG councils (12m)</div>
          <div className="value">{naira(lgTotal12)}</div>
          <div className="note">Net, after deductions. Most councils publish no budget to show for it. <Link href="/states/">Find yours</Link></div>
        </div>
      </section>

      <section className="section card">
        <h2>Who gets the money, month by month</h2>
        <p className="muted small">Gross FAAC allocation (statutory + VAT + other shared levies). States include 13% derivation paid to oil-producing states.</p>
        <SeriesChart
          title="Monthly FAAC allocation by tier of government"
          labels={chartMonths.map((r) => month(r.month, true))}
          series={[
            { key: "fg", label: "Federal Government", color: "var(--series-1)", values: chartMonths.map((r) => r.fgn) },
            { key: "st", label: "States (incl. derivation)", color: "var(--series-2)", values: chartMonths.map((r) => (r.states ?? 0) + r.derivation) },
            { key: "lg", label: "Local governments", color: "var(--series-3)", values: chartMonths.map((r) => r.lgcs) },
          ]}
          format="naira0"
          note={<>Month shown is when FAAC shared the money. Source: <a href="https://oagf.gov.ng/publications/faac-report/">OAGF</a>.</>}
        />
      </section>

      <section className="section">
        <h2>Compare the 36 states and the FCT</h2>
        <p className="muted">Pick a measure. Click any state for its councils, debt and spending news.</p>
        <StateExplorer rows={rows} year={year} />
      </section>

      <section className="section grid grid-2">
        <div className="card">
          <h2>Why subnational money matters</h2>
          <p>
            Primary healthcare, basic schools, rural roads, water and sanitation are mostly state and local responsibilities. When those fail,
            people blame Abuja — but most of the money for them is sent to Government Houses and council secretariats every month.
          </p>
          <p>
            Since the Supreme Court’s July 2024 ruling, LG allocations are meant to be paid directly to councils. Many states still route them
            through joint accounts. Knowing the figure for your council is the first step to asking where it went.
          </p>
          <Link className="cta" href="/states/">Look up your state &amp; LGA</Link>
        </div>
        <div className="card">
          <h2>Latest fiscal news from the states</h2>
          <NewsList items={getNews().slice(0, 6)} showStates />
          {meta.qa.length > 0 && (
            <p className="small muted" style={{ marginTop: 12 }}>
              {meta.qa.length} inconsistenc{meta.qa.length === 1 ? "y" : "ies"} found inside official documents — <Link href="/data/#integrity">see data integrity log</Link>.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
