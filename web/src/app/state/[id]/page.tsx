import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SeriesChart from "@/components/SeriesChart";
import LgaSection from "@/components/LgaSection";
import NewsList from "@/components/NewsList";
import ShareBox from "@/components/ShareBox";
import { getLgas, getMeta, getNational, getState, getStates, newsFor } from "@/lib/data";
import { date, month, naira, num, pct, quarter, usd } from "@/lib/format";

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

  return (
    <>
      <div className="breadcrumb"><Link href="/states/">States</Link> / {s.zone}</div>
      <h1>{s.name}{isFct ? "" : " State"}</h1>
      <p className="lede">
        {s.lga_count} {isFct ? "area councils" : "local governments"} · {m.population ? `${(m.population / 1e6).toFixed(1)}m residents (NPC 2022 projection)` : ""}
      </p>

      <section className="section grid grid-4">
        {!isFct && (
          <div className="card stat">
            <div className="label">FAAC to the state government · 12 months</div>
            <div className="value">{naira(m.faac_12m)}</div>
            <div className="note">#{rank("faac_12m")} of 36 · {naira(m.faac_per_capita_12m, 0)} per resident · {naira(m.faac_net_12m)} after deductions</div>
          </div>
        )}
        <div className="card stat">
          <div className="label">FAAC to its {s.lga_count} {isFct ? "area councils" : "LGs"} · 12 months</div>
          <div className="value">{naira(m.lga_faac_12m)}</div>
          <div className="note">Average {naira((m.lga_faac_12m ?? 0) / s.lga_count)} per council</div>
        </div>
        <div className="card stat">
          <div className="label">Own revenue (IGR) · {m.year}</div>
          <div className="value">{naira(m.igr_year)}</div>
          <div className="note">
            #{rank("igr_year")} of 37{igrPrev?.total && igrLatest?.total ? ` · ${igrLatest.total >= igrPrev.total ? "+" : ""}${pct(igrLatest.total / igrPrev.total - 1)} vs ${igrPrev.year}` : ""}
            {m.faac_dependency !== null ? ` · ${pct(m.faac_dependency)} of revenue from FAAC` : ""}
          </div>
        </div>
        <div className="card stat">
          <div className="label">Total debt · {quarter(s.debt.domestic[s.debt.domestic.length - 1]?.as_at ?? "")}</div>
          <div className="value">{naira(m.debt_total)}</div>
          <div className="note">
            {naira(m.debt_domestic)} domestic + {usd(m.debt_external_usd)} external · {naira(m.debt_per_capita, 0)} per resident
          </div>
        </div>
      </section>

      {!isFct && (
        <section className="section card">
          <h2>What reached the state government each month</h2>
          <p className="muted small">
            Gross allocation split into what was actually paid and what was deducted at source (external-debt service, contractual
            obligations and other deductions). {m.debt_deductions_12m ? `${naira(m.debt_deductions_12m)} went straight to debt service over the last 12 months.` : ""}
          </p>
          <SeriesChart
            title={`${s.name} monthly FAAC: received vs deducted`}
            labels={faac.map((r) => month(r.m, true))}
            series={[
              { key: "net", label: "Received (net)", color: "var(--series-2)", values: faac.map((r) => r.total_net) },
              { key: "ded", label: "Deducted at source", color: "var(--series-muted)", values: faac.map((r) => (r.total_gross ?? 0) - (r.total_net ?? 0)) },
            ]}
            format="naira1"
            note={<>Latest: {month(lastFaac.m)}. Source: OAGF Table III.</>}
          />
        </section>
      )}

      <section className="section card">
        <h2>{isFct ? "Area councils" : "Local governments"}: who got what</h2>
        <p className="muted small">
          Net FAAC allocation to each council over the last 12 months ({month(nat.last12[0])}–{month(nat.last12[nat.last12.length - 1])}).
          {topLga && lowLga ? ` ${topLga.name} received the most (${naira(topLga.total_12m)}); ${lowLga.name} the least (${naira(lowLga.total_12m)}).` : ""}
          {" "}Click a council for its monthly record.
        </p>
        <LgaSection state={id} rows={lgas.map((l) => ({ id: l.id, name: l.name, total_12m: l.total_12m }))} />
        <div style={{ marginTop: 20 }}>
          <SeriesChart
            title={`All ${s.name} councils: monthly net FAAC`}
            labels={lgMonthly.map((r) => month(r.m, true))}
            series={[{ key: "lg", label: "All councils", color: "var(--series-3)", values: lgMonthly.map((r) => r.net) }]}
            format="naira1"
            height={200}
            note="All councils combined, from OAGF’s LGC summary table."
          />
        </div>
      </section>

      <section className="section grid grid-2">
        <div className="card">
          <h2>Money the state raised itself</h2>
          <SeriesChart
            title={`${s.name} internally generated revenue by year`}
            labels={s.igr.map((r) => String(r.year))}
            series={[{ key: "igr", label: "IGR", color: "var(--series-1)", values: s.igr.map((r) => r.total ?? null) }]}
            format="naira0"
            height={200}
            note={<>Source: <a href="https://microdata.nigerianstat.gov.ng/index.php/catalog/170">NBS</a> / Joint Revenue Board.</>}
          />
          {taxMix.length > 0 && (
            <>
              <h3 style={{ marginTop: 16 }}>Where IGR came from, {igrLatest.year}</h3>
              {taxMix.map((t) => (
                <div className="bar-row" key={t.k}>
                  <span>{t.label}</span>
                  <div className="track"><div className="fill" style={{ width: `${(t.v / taxMix[0].v) * 100}%` }} /></div>
                  <span className="v">{naira(t.v)}</span>
                </div>
              ))}
            </>
          )}
        </div>
        <div className="card">
          <h2>What the state owes</h2>
          <SeriesChart
            kind="line"
            title={`${s.name} domestic debt by quarter`}
            labels={domestic.map((r) => quarter(r.as_at))}
            series={[{ key: "dom", label: "Domestic debt", color: "var(--series-1)", values: domestic.map((r) => r.naira) }]}
            format="naira0"
            height={200}
            note={<>Source: <a href={domestic[domestic.length - 1]?.source}>DMO</a>, quarterly.</>}
          />
          <table className="data" style={{ marginTop: 12 }}>
            <thead><tr><th>External debt</th><th className="n">USD</th><th className="n">Naira at CBN rate</th></tr></thead>
            <tbody>
              {ext.slice(-4).map((r) => (
                <tr key={r.as_at}>
                  <td><a href={r.source}>{date(r.as_at)}</a></td>
                  <td className="n">{usd(r.usd)}</td>
                  <td className="n">{naira(r.naira)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted" style={{ marginTop: 8 }}>
            External loans are mostly World Bank, AfDB and other multilateral facilities. A weaker naira raises the naira cost even when no new loan is taken.
          </p>
        </div>
      </section>

      <section className="section grid grid-2">
        <div className="card">
          <h2>What’s being reported about the money</h2>
          <p className="muted small">Stories from Nigerian outlets that mention {s.name} alongside budgets, contracts, projects, loans or allocations.</p>
          <NewsList items={newsFor(id)} />
        </div>
        <div className="ask">
          <h2>Questions to ask</h2>
          <ol>
            {!isFct && <li>{s.name} received {naira(m.faac_12m)} in federal allocations in 12 months. Where is the {new Date().getFullYear()} budget performance report showing what it was spent on?</li>}
            <li>{s.name}’s {s.lga_count} councils were allocated {naira(m.lga_faac_12m)}. Is every council being paid directly, as the Supreme Court ordered in July 2024 — or through a state–LG joint account?</li>
            <li>Which capital projects in my LGA were funded this year, who are the contractors, and what has been paid?</li>
            {m.debt_total ? <li>The state owes {naira(m.debt_total)}. What was each loan for, and what has it delivered?</li> : null}
            {m.faac_dependency !== null && m.faac_dependency > 0.6 ? <li>{pct(m.faac_dependency)} of revenue comes from FAAC. What is the plan to raise more without overtaxing small traders?</li> : null}
          </ol>
          <ShareBox text={`${s.name} got ${naira(m.faac_12m)} from FAAC in 12 months and its councils got ${naira(m.lga_faac_12m)}. Where did it go?`} />
          {qa.length > 0 && (
            <div className="flag" style={{ marginTop: 16 }}>
              <strong>Data integrity note.</strong>
              {qa.map((q) => (
                <p key={q.month} className="small" style={{ margin: "6px 0 0" }}>
                  {month(q.month)}: {q.message} {q.source && <a href={q.source}>Source PDF</a>}
                </p>
              ))}
            </div>
          )}
          <p className="small muted" style={{ marginTop: 16 }}>
            Population {num(m.population)} (NPC 2022 projection). Months are FAAC sharing months. Sources: OAGF, DMO, NBS. <Link href="/data/">Methods</Link>.
          </p>
        </div>
      </section>
    </>
  );
}
