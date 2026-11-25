import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SeriesChart from "@/components/SeriesChart";
import NewsList from "@/components/NewsList";
import ShareBox from "@/components/ShareBox";
import { faacWindow, getLgas, getNational, getState, getStates, newsFor } from "@/lib/data";
import { month, naira, pct } from "@/lib/format";

export function generateStaticParams() {
  return getStates().flatMap((s) => getLgas(s.id).map((l) => ({ id: s.id, lga: l.id })));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string; lga: string }> }): Promise<Metadata> {
  const { id, lga } = await params;
  const s = getState(id);
  const l = getLgas(id).find((x) => x.id === lga);
  if (!s || !l) return {};
  return {
    title: `${l.name} LGA, ${s.name} — FAAC allocations`,
    description: `${l.name} local government in ${s.name} was allocated ${naira(l.total_12m)} from the Federation Account between ${faacWindow().from} and ${faacWindow().to}.`,
    alternates: { canonical: `/state/${s.id}/lga/${l.id}/` },
  };
}

export default async function LgaPage({ params }: { params: Promise<{ id: string; lga: string }> }) {
  const { id, lga } = await params;
  const s = getState(id);
  const lgas = getLgas(id);
  const l = lgas.find((x) => x.id === lga);
  if (!s || !l) notFound();
  const nat = getNational();
  const sorted = [...lgas].sort((a, b) => b.total_12m - a.total_12m);
  const rank = sorted.findIndex((x) => x.id === lga) + 1;
  const stateAvg = lgas.reduce((a, x) => a + x.total_12m, 0) / lgas.length;
  const all = getStates().flatMap((st) => getLgas(st.id));
  const natRank = [...all].sort((a, b) => b.total_12m - a.total_12m).findIndex((x) => x.id === lga && lgas.includes(x)) + 1;
  const monthly = l.monthly.slice(-24);
  const total24 = monthly.reduce((a, x) => a + x.net, 0);
  const flagged = monthly.filter((x) => !x.ok);
  const perMonth = l.total_12m / 12;

  return (
    <>
      <div className="breadcrumb">
        <Link href="/states/">States</Link> / <Link href={`/state/${id}/`}>{s.name}</Link> / Local government
      </div>
      <h1>{l.name}</h1>
      <p className="lede">Local government area in {s.name} State · {s.zone}</p>

      <section className="section grid grid-4">
        <div className="card stat">
          <div className="label">Allocated · {faacWindow().label}</div>
          <div className="value">{naira(l.total_12m)}</div>
          <div className="note">About {naira(perMonth)} every month</div>
        </div>
        <div className="card stat">
          <div className="label">Rank in {s.name}</div>
          <div className="value">{rank} of {lgas.length}</div>
          <div className="note">{l.total_12m >= stateAvg ? "+" : ""}{pct(l.total_12m / stateAvg - 1)} vs state council average</div>
        </div>
        <div className="card stat">
          <div className="label">Rank nationally</div>
          <div className="value">{natRank} of 774</div>
          <div className="note">By net allocation, {faacWindow().label}</div>
        </div>
        <div className="card stat">
          <div className="label">Allocated · last {monthly.length} months</div>
          <div className="value">{naira(total24)}</div>
          <div className="note">Since {month(monthly[0].m)}</div>
        </div>
      </section>

      <section className="section card">
        <h2>Monthly allocation to {l.name}</h2>
        <SeriesChart
          title={`${l.name} monthly net FAAC allocation`}
          labels={monthly.map((x) => month(x.m, true))}
          series={[{ key: "net", label: "Net allocation", color: "var(--series-3)", values: monthly.map((x) => x.net) }]}
          format="naira0"
          note={<>Net statutory + VAT + ecology share, after deductions. Source: OAGF monthly LGC distribution table.</>}
        />
        {flagged.length > 0 && (
          <p className="flag small" style={{ marginTop: 12 }}>
            <strong>Caution:</strong> in {flagged.map((x) => month(x.m)).join(", ")}, OAGF’s council rows for {s.name} don’t add up to its own
            state total, so individual council figures for that month may be understated.
          </p>
        )}
      </section>

      <section className="section grid grid-2">
        <div className="ask">
          <h2>What {naira(perMonth)} a month could pay for</h2>
          <p>That is what {l.name} is allocated, on average, every month. Ask your chairman and councillors:</p>
          <ol>
            <li>Has {l.name} received this money directly, or did it pass through the {s.name} State–LG joint account? How much actually arrived?</li>
            <li>Where is the council’s approved {nat.last12[nat.last12.length - 1].slice(0, 4)} budget and its latest audited account?</li>
            <li>Which roads, health centres, schools or boreholes were built or repaired in the last 12 months, and at what cost?</li>
            <li>How much goes to salaries and how much to capital projects?</li>
          </ol>
          <ShareBox text={`${l.name} LGA (${s.name}) was allocated ${naira(l.total_12m)} between ${faacWindow().from} and ${faacWindow().to}, about ${naira(perMonth)} a month. What has it delivered?`} />
        </div>
        <div className="card">
          <h2>News mentioning {l.name}</h2>
          <NewsList stories={newsFor(id, lga)} />
          <p className="small muted" style={{ marginTop: 12 }}>
            Councils in {s.name}:{" "}
            {sorted.slice(0, 8).filter((x) => x.id !== lga).map((x, i) => (
              <span key={x.id}>{i > 0 && ", "}<Link href={`/state/${id}/lga/${x.id}/`}>{x.name}</Link></span>
            ))}
            {" "}· <Link href={`/state/${id}/`}>all {lgas.length}</Link>
          </p>
        </div>
      </section>
    </>
  );
}
