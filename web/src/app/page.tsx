import Link from "next/link";
import SeriesChart from "@/components/SeriesChart";
import MapExplorer, { type ExplorerRow } from "@/components/MapExplorer";
import NewsList from "@/components/NewsList";
import Tabs from "@/components/Tabs";
import { OffTheTop, RevenueSources } from "@/components/RevenueMix";
import { getLgas, getMeta, getNational, getNews, getStates } from "@/lib/data";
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

  const rows: ExplorerRow[] = states.map((s) => {
    const top = [...getLgas(s.id)].sort((a, b) => b.total_12m - a.total_12m)[0];
    return {
      id: s.id, name: s.name, zone: s.zone, lga_count: s.lga_count,
      faac_12m: s.metrics.faac_12m, lga_faac_12m: s.metrics.lga_faac_12m,
      faac_per_capita_12m: s.metrics.faac_per_capita_12m, igr_year: s.metrics.igr_year,
      igr_per_capita: s.metrics.igr_per_capita, vat_12m: s.metrics.vat_12m,
      faac_dependency: s.metrics.faac_dependency, debt_total: s.metrics.debt_total,
      debt_per_capita: s.metrics.debt_per_capita, debt_deductions_12m: s.metrics.debt_deductions_12m,
      faac_spark: s.faac.filter((r) => nat.last12.includes(r.m)).map((r) => r.total_gross),
      lga_spark: s.lga_faac.filter((r) => nat.last12.includes(r.m)).map((r) => r.net),
      top_lga: top ? { id: top.id, name: top.name, total: top.total_12m } : null,
    };
  });

  const chartMonths = nat.faac_monthly.slice(-24);

  return (
    <>
      <section className="hero">
        <div className="eyebrow">Federation Account · {month(nat.last12[0])} – {month(nat.last12[nat.last12.length - 1])}</div>
        <p className="headline">
<span className="hl">{naira(st + lg)}</span> went to states and local governments in 12 months. Tap your state to see where it went.
        </p>
        <div className="split" style={{ margin: "4px 0 2px", height: 8 }} role="img" aria-label={`Federal ${pct(fg / total)}, states ${pct(st / total)}, local governments ${pct(lg / total)}`}>
          <div style={{ width: `${(fg / total) * 100}%`, background: "var(--series-1)" }} />
          <div style={{ width: `${(st / total) * 100}%`, background: "var(--series-2)" }} />
          <div style={{ width: `${(lg / total) * 100}%`, background: "var(--series-3)" }} />
        </div>
        <div className="legend" style={{ margin: "2px 0 8px", fontSize: "0.78rem" }}>
          <span><span className="sw" style={{ background: "var(--series-1)" }} />Federal {naira(fg)} · {pct(fg / total)}</span>
          <span><span className="sw" style={{ background: "var(--series-2)" }} />36 states {naira(st)} · {pct(st / total)}</span>
          <span><span className="sw" style={{ background: "var(--series-3)" }} />774 LGs {naira(lg)} · {pct(lg / total)}</span>
        </div>
        <dl className="stat-strip">
          <div><dt>≥70% FAAC-dependent</dt><dd>{dep70} of 36 states</dd><span className="note">{year}</span></div>
          <div><dt>States &amp; FCT debt</dt><dd>{naira(subDebt)}</dd><span className="note">{quarter(debt.as_at)} · <Link href="/debt/">see debt</Link></span></div>
          <div><dt>To LG councils, net</dt><dd>{naira(states.reduce((a, s) => a + (s.metrics.lga_faac_12m ?? 0), 0))}</dd><span className="note">Past year · few publish budgets</span></div>
          <div><dt>Extra federal transfers</dt><dd>{naira(extra)}</dd><span className="note">Past year, on top of FAAC</span></div>
        </dl>
      </section>

      <section className="section-tight">
        <MapExplorer rows={rows} year={year} />
      </section>

      <section className="section card">
        <Tabs
          tabs={[
            {
              id: "who-gets-it",
              label: "Who gets it, monthly",
              content: (
                <SeriesChart
                  title="Monthly FAAC allocation by tier of government"
                  labels={chartMonths.map((r) => month(r.month, true))}
                  series={[
                    { key: "fg", label: "Federal Government", color: "var(--series-1)", values: chartMonths.map((r) => r.fgn) },
                    { key: "st", label: "States (incl. derivation)", color: "var(--series-2)", values: chartMonths.map((r) => (r.states ?? 0) + r.derivation) },
                    { key: "lg", label: "Local governments", color: "var(--series-3)", values: chartMonths.map((r) => r.lgcs) },
                  ]}
                  format="naira0"
                  height={220}
                  note="Month = when FAAC shared it. Source: OAGF."
                />
              ),
            },
            { id: "made-of", label: "What it’s made of", content: <RevenueSources /> },
            { id: "off-the-top", label: "Taken off the top", content: <OffTheTop /> },
            {
              id: "news",
              label: "Latest news",
              content: (
                <>
                  <NewsList items={getNews().slice(0, 8)} showStates />
                  {meta.qa.length > 0 && (
                    <p className="small muted" style={{ marginTop: 8 }}>
                      {meta.qa.length} inconsistenc{meta.qa.length === 1 ? "y" : "ies"} found inside official documents, noted on the affected state pages.
                    </p>
                  )}
                </>
              ),
            },
            {
              id: "why",
              label: "Why it matters",
              content: (
                <div className="prose small">
                  <p>
                    Primary healthcare, basic schools, rural roads, water and sanitation are mostly state and local responsibilities. When they fail,
                    people blame Abuja — but most of the money for them is sent to Government Houses and council secretariats every month.
                  </p>
                  <p>
                    Since the Supreme Court’s July 2024 ruling, LG allocations should be paid directly to councils; many states still route them through
                    joint accounts. Knowing your council’s figure is the first step to asking where it went.
                  </p>
                </div>
              ),
            },
          ]}
        />
      </section>
    </>
  );
}
