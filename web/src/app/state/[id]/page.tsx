import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SeriesChart from "@/components/SeriesChart";
import LgaSection from "@/components/LgaSection";
import NewsList from "@/components/NewsList";
import ShareBox from "@/components/ShareBox";
import Sparkline from "@/components/Sparkline";
import Tabs from "@/components/Tabs";
import SpendingTab from "@/components/SpendingTab";
import { getLgas, getMeta, getNational, getState, getStates, newsFor } from "@/lib/data";
import { questionsFor } from "@/lib/questions";
import { date, month, naira, num, pct, quarter, usd, ytdLabel } from "@/lib/format";

export function generateStaticParams() {
  return getStates().map((s) => ({ id: s.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const s = getState((await params).id);
  if (!s) return {};
  const m = s.metrics;
  return {
    title: `${s.name} — allocations, revenue & debt`,
    description: `${s.name} received ${naira(m.faac_12m)} from FAAC in 12 months; its councils got ${naira(m.lga_faac_12m)}. Debt: ${naira(m.debt_total)}.`,
  };
}

function popRange(r: { npc_2022: number | null; worldpop_2025: number | null }) {
  const f = (v: number) => `${(v / 1e6).toFixed(1)}m`;
  if (!r.npc_2022) return "";
  const alt = r.worldpop_2025 ? ` · ${f(r.worldpop_2025)} (WorldPop 2025 estimate)` : "";
  return `${f(r.npc_2022)} residents (NPC 2022 projection)${alt} — no census since 2006`;
}

const TAX_LABEL: Record<string, string> = {
  paye: "PAYE (income tax on salaries)", withholding_tax: "Withholding tax", direct_assessment: "Direct assessment",
  other_taxes: "Other taxes & levies", road_taxes: "Road taxes", stamp_duties: "Stamp duties",
  capital_gains_tax: "Capital gains tax", lga_revenue: "LGA revenue", mdas: "MDA fees & charges",
};

export default async function StatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = getState(id);
  if (!s) notFound();
  const m = s.metrics;
  const nat = getNational();
  const lgas = getLgas(id);
  const qa = getMeta().qa.filter((q) => q.state === id);
  const all = getStates();
  const rank = (key: keyof typeof m) =>
    [...all].filter((x) => x.metrics[key] !== null).sort((a, b) => (b.metrics[key] as number) - (a.metrics[key] as number)).findIndex((x) => x.id === id) + 1;
  const faac = s.faac.slice(-24);
  const lgMonthly = s.lga_faac.slice(-24);
  const igrLatest = s.igr[s.igr.length - 1];
  const igrPrev = s.igr[s.igr.length - 2];
  const taxMix = igrLatest
    ? Object.entries(TAX_LABEL)
        .map(([k, label]) => ({ k, label, v: (igrLatest as unknown as Record<string, number | null>)[k] ?? 0 }))
        .filter((x) => x.v > 0)
        .sort((a, b) => b.v - a.v)
    : [];
  const domestic = s.debt.domestic.slice(-12);
  const ext = s.debt.external;
  const lastFaac = s.faac[s.faac.length - 1];
  const topLga = [...lgas].sort((a, b) => b.total_12m - a.total_12m)[0];
  const lowLga = [...lgas].sort((a, b) => a.total_12m - b.total_12m)[0];
  const isFct = id === "fct";
  const share = (v: number | null) => (v !== null && m.faac_12m ? v / m.faac_12m : null);
  const news = newsFor(id, undefined, 15);
  const sp = s.spending.latest;
  const questions = questionsFor(s, all);

  const last12 = s.faac.filter((r) => nat.last12.includes(r.m));
  const councils = isFct ? "area councils" : "LGs";

  const moneyIn = !isFct ? (
    <>
      <p className="summary-line">
        {pct(share(m.vat_12m))} of the state’s gross allocation was VAT ({naira(m.vat_12m)}), {pct(share(m.statutory_12m))} came through the general
        sharing formula{m.derivation_12m ? ` and ${pct(share(m.derivation_12m))} was 13% oil derivation` : ""}. {naira(m.debt_deductions_12m)} was deducted at
        source for debt service.
        {m.vat_avg_old_law && m.vat_avg_new_law
          ? ` Under the 2026 tax law its monthly VAT averages ${naira(m.vat_avg_new_law)}, ${m.vat_avg_new_law >= m.vat_avg_old_law ? "up" : "down"} ${pct(Math.abs(m.vat_avg_new_law / m.vat_avg_old_law - 1))} on 2025.`
          : ""}
      </p>
      <div className="grid grid-2">
        <SeriesChart
          title={`${s.name} monthly gross FAAC by component`}
          labels={faac.map((r) => month(r.m, true))}
          series={[
            { key: "stat", label: "Statutory", color: "var(--series-1)", values: faac.map((r) => r.statutory) },
            { key: "der", label: "13% derivation", color: "var(--series-2)", values: faac.map((r) => r.derivation) },
            { key: "vat", label: "VAT", color: "var(--series-3)", values: faac.map((r) => r.vat_gross) },
            { key: "oth", label: "Other", color: "var(--series-4)", values: faac.map((r) => r.other) },
          ]}
          format="naira1"
          height={210}
          note="What it’s made of (gross). Source: OAGF Table III."
        />
        <SeriesChart
          title={`${s.name} monthly FAAC: received vs deducted`}
          labels={faac.map((r) => month(r.m, true))}
          series={[
            { key: "net", label: "Received (net)", color: "var(--series-2)", values: faac.map((r) => r.total_net) },
            { key: "ded", label: "Deducted at source", color: "var(--series-muted)", values: faac.map((r) => (r.total_gross ?? 0) - (r.total_net ?? 0)) },
          ]}
          format="naira1"
          height={210}
          note={`What actually arrived. Latest: ${month(lastFaac.m)}.`}
        />
      </div>
    </>
  ) : (
    <p className="muted">The FCT is funded through the federal government’s share, so it has no state-government FAAC line. Its area councils are under “Councils”.</p>
  );

  const councilsTab = (
    <>
      <p className="summary-line">
        {topLga && lowLga ? `${topLga.name} received the most (${naira(topLga.total_12m)}) and ${lowLga.name} the least (${naira(lowLga.total_12m)}) over 12 months. ` : ""}
        Search or click a council for its monthly record.
      </p>
      <LgaSection state={id} rows={lgas.map((l) => ({ id: l.id, name: l.name, total_12m: l.total_12m }))} />
      <div style={{ marginTop: 12 }}>
        <SeriesChart
          title={`All ${s.name} councils: monthly net FAAC`}
          labels={lgMonthly.map((r) => month(r.m, true))}
          series={[{ key: "lg", label: "All councils", color: "var(--series-3)", values: lgMonthly.map((r) => r.net) }]}
          format="naira1"
          height={180}
          note="All councils combined, from OAGF’s LGC summary table."
        />
      </div>
    </>
  );

  const revenueTab = (
    <div className="grid grid-2" style={{ alignItems: "start" }}>
      <SeriesChart
        title={`${s.name} internally generated revenue by year`}
        labels={s.igr.map((r) => String(r.year))}
        series={[{ key: "igr", label: "IGR", color: "var(--series-1)", values: s.igr.map((r) => r.total ?? null) }]}
        format="naira0"
        height={200}
        note="Source: NBS / Joint Revenue Board."
      />
      <div>
        <h3>Where IGR came from, {igrLatest?.year}</h3>
        {taxMix.map((t) => (
          <div className="bar-row" key={t.k}>
            <span>{t.label}</span>
            <div className="track"><div className="fill" style={{ width: `${(t.v / taxMix[0].v) * 100}%` }} /></div>
            <span className="v">{naira(t.v)}</span>
          </div>
        ))}
      </div>
    </div>
  );

  const debtTab = (
    <div className="grid grid-2" style={{ alignItems: "start" }}>
      <SeriesChart
        kind="line"
        title={`${s.name} domestic debt by quarter`}
        labels={domestic.map((r) => quarter(r.as_at))}
        series={[{ key: "dom", label: "Domestic debt", color: "var(--series-1)", values: domestic.map((r) => r.naira) }]}
        format="naira0"
        height={200}
        note="Source: DMO, quarterly."
      />
      <div>
        <table className="data">
          <thead><tr><th>External debt</th><th className="n">USD</th><th className="n">Naira at CBN rate</th></tr></thead>
          <tbody>
            {ext.slice(-4).map((r) => (
              <tr key={r.as_at}><td>{date(r.as_at)}</td><td className="n">{usd(r.usd)}</td><td className="n">{naira(r.naira)}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="small muted" style={{ marginTop: 6 }}>Mostly World Bank, AfDB and other multilateral loans. A weaker naira raises the naira cost even without new borrowing.</p>
      </div>
    </div>
  );

  return (
    <>
      <div className="breadcrumb"><Link href="/states/">States</Link> / {s.zone}</div>
      <h1 style={{ marginBottom: 2 }}>{s.name}{isFct ? "" : " State"}</h1>
      <div className="small muted">
        {s.lga_count} {isFct ? "area councils" : "local governments"} · {popRange(s.population_range)}
        {id === "lagos" && (
          <details className="note" style={{ display: "inline-block", marginLeft: 6 }}>
            <summary>Why not 20m+?</summary>
            The Lagos State Government’s own estimates are higher (17.5m in its 2006 parallel count, 20m+ in recent statements), and “Greater Lagos”
            spills into Ogun State. Per-resident figures use the NPC projection.
          </details>
        )}
      </div>
      <p className="summary-line" style={{ marginTop: 10 }}>
        {!isFct && <>Got <strong>{naira(m.faac_12m)}</strong> from FAAC in 12 months{m.vat_12m && m.faac_12m ? ` (${pct(m.vat_12m / m.faac_12m)} of it VAT)` : ""}. </>}
        Its {s.lga_count} {councils} got <strong>{naira(m.lga_faac_12m)}</strong>. It raised <strong>{naira(m.igr_year)}</strong> itself in {m.year} and owes{" "}
        <strong>{naira(m.debt_total)}</strong>.
      </p>

      <div className="kpis">
        {!isFct && (
          <div className="kpi">
            <span className="label">FAAC to state · past year</span>
            <div className="row"><span className="value">{naira(m.faac_12m)}</span><Sparkline values={last12.map((r) => r.total_gross)} color="var(--series-2)" label="Monthly FAAC trend" /></div>
            <span className="note">#{rank("faac_12m")} of 36 · {naira(m.faac_per_capita_12m, 0)}/resident</span>
          </div>
        )}
        <div className="kpi">
          <span className="label">To its {s.lga_count} {councils} · past year</span>
          <div className="row"><span className="value">{naira(m.lga_faac_12m)}</span><Sparkline values={s.lga_faac.filter((r) => nat.last12.includes(r.m)).map((r) => r.net)} color="var(--series-3)" label="Monthly council allocation trend" /></div>
          <span className="note">≈ {naira((m.lga_faac_12m ?? 0) / s.lga_count)} per council</span>
        </div>
        <div className="kpi">
          <span className="label">Own revenue · {m.year}</span>
          <div className="row"><span className="value">{naira(m.igr_year)}</span><Sparkline values={s.igr.map((r) => r.total ?? null)} color="var(--series-1)" label="IGR by year" /></div>
          <span className="note">#{rank("igr_year")} of 37 · {naira(m.igr_per_capita, 0)}/resident{m.faac_dependency !== null ? ` · ${pct(m.faac_dependency)} FAAC-dependent` : ""}</span>
        </div>
        {sp && (
          <div className="kpi">
            <span className="label">Wage bill · {ytdLabel(sp.period)}</span>
            <div className="row"><span className="value">{naira(sp.personnel_ytd)}</span></div>
            <span className="note">{pct(sp.personnel_share_of_spend)} of spending{sp.personnel_vs_faac !== null ? ` · = ${pct(sp.personnel_vs_faac)} of FAAC` : ""} · <a href="#spending">details</a></span>
          </div>
        )}
        <div className="kpi">
          <span className="label">Debt · {quarter(s.debt.domestic[s.debt.domestic.length - 1]?.as_at ?? "")}</span>
          <div className="row"><span className="value">{naira(m.debt_total)}</span><Sparkline values={domestic.map((r) => r.naira)} color="var(--series-1)" label="Domestic debt by quarter" /></div>
          <span className="note">{naira(m.debt_per_capita, 0)}/resident · {usd(m.debt_external_usd)} external</span>
        </div>
      </div>

      <section className="section grid grid-2" style={{ alignItems: "start" }}>
        <div className="card" style={{ padding: 10 }}>
          <div className="small muted" style={{ marginBottom: 4 }}>Tap a council on the map · allocation over the past year</div>
          <LgaSection state={id} mapOnly rows={lgas.map((l) => ({ id: l.id, name: l.name, total_12m: l.total_12m }))} />
        </div>
        <div className="ask compact">
          <h2>Questions to ask</h2>
          <p className="small muted" style={{ margin: "2px 0 0" }}>Picked from what stands out in {s.name}’s own numbers.</p>
          <ol>
            {questions.map((x) => (
              <li key={x.q}>
                {x.q}
                <span className="ask-why">{x.why}</span>
              </li>
            ))}
          </ol>
          <ShareBox text={`${s.name} got ${naira(m.faac_12m)} from FAAC in 12 months and its councils got ${naira(m.lga_faac_12m)}. Where did it go?`} />
          {qa.length > 0 && (
            <div className="flag small" style={{ marginTop: 10 }}>
              <strong>Data note:</strong>{" "}
              {qa.map((q) => (
                <span key={q.month}>{month(q.month)}: {q.message} </span>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section card">
        <Tabs
          tabs={[
            { id: "money-in", label: "Money in", content: moneyIn },
            { id: "councils", label: `All ${s.lga_count} ${councils}`, content: councilsTab },
            { id: "own-revenue", label: "Own revenue", content: revenueTab },
            { id: "spending", label: sp ? "Spending & wage bill" : "Spending", content: <SpendingTab s={s} /> },
            { id: "debt", label: "Debt", content: debtTab },
            { id: "news", label: `News (${news.length})`, content: <NewsList items={news} /> },
          ]}
        />
        <p className="small muted" style={{ marginTop: 10 }}>
          Population {num(m.population)} (NPC 2022 projection). Months are FAAC sharing months. Sources: OAGF, DMO, NBS.
        </p>
      </section>
    </>
  );
}
