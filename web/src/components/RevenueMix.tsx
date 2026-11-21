import SeriesChart from "./SeriesChart";
import { faacWindow, getNational } from "@/lib/data";
import { month, naira, pct } from "@/lib/format";

function load() {
  const nat = getNational();
  const mix = nat.revenue_mix.slice(-24);
  const last = nat.revenue_mix.filter((r) => nat.last12.includes(r.month));
  const sum = (f: (r: (typeof last)[number]) => number) => last.reduce((a, r) => a + f(r), 0);
  return {
    mix, last,
    gross: sum((r) => r.gross),
    vat: sum((r) => r.vat),
    mineral: sum((r) => r.mineral_est ?? 0),
    otherStat: sum((r) => r.statutory - (r.mineral_est ?? 0)),
    streams: sum((r) => r.other_streams),
    setAside: sum((r) => r.set_aside),
    collection: sum((r) => r.collection),
    shared: sum((r) => r.governments),
  };
}

/** Where the Federation Account's gross revenue comes from. */
export function RevenueSources() {
  const d = load();
  return (
    <>
      <p className="summary-line">
        It isn’t all oil. Of {naira(d.gross)} collected between {faacWindow().from} and {faacWindow().to}, VAT was <strong>{pct(d.vat / d.gross)}</strong>, oil, gas &amp; minerals an
        estimated <strong>{pct(d.mineral / d.gross)}</strong>, and company tax, customs and other taxes <strong>{pct(d.otherStat / d.gross)}</strong>.
      </p>
      <SeriesChart
        title="Federation Account gross revenue by source, monthly"
        labels={d.mix.map((r) => month(r.month, true))}
        series={[
          { key: "oil", label: "Oil, gas & minerals (est.)", color: "var(--series-1)", values: d.mix.map((r) => r.mineral_est) },
          { key: "nonoil", label: "Other taxes & duties", color: "var(--series-2)", values: d.mix.map((r) => r.statutory - (r.mineral_est ?? 0)) },
          { key: "vat", label: "VAT", color: "var(--series-3)", values: d.mix.map((r) => r.vat) },
          { key: "other", label: "One-off streams (EMTL, exchange gain, augmentation)", color: "var(--series-4)", values: d.mix.map((r) => r.other_streams) },
        ]}
        format="naira0"
        height={220}
        note="Oil estimate = 13% derivation fund ÷ 0.13. Source: OAGF Table I."
      />
    </>
  );
}

/** What is removed from the pool before the sharing formula applies. */
export function OffTheTop() {
  const d = load();
  const items = new Map<string, number>();
  for (const r of d.last) for (const it of r.set_aside_items) items.set(it.label, (items.get(it.label) ?? 0) + it.amount);
  const top = [...items.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  return (
    <>
      <p className="summary-line">
        Before anyone got a share, <strong>{naira(d.setAside + d.collection)}</strong> ({pct((d.setAside + d.collection) / d.gross)}) was taken off
        the top: {naira(d.collection)} as cost of collection and {naira(d.setAside)} moved into savings, special funds and refunds.
      </p>
      <div className="grid grid-2" style={{ alignItems: "start" }}>
        <SeriesChart
          title="Where gross revenue went each month"
          labels={d.mix.map((r) => month(r.month, true))}
          series={[
            { key: "gov", label: "Shared to governments", color: "var(--series-1)", values: d.mix.map((r) => r.governments) },
            { key: "extra", label: "Extra to states", color: "var(--series-2)", values: d.mix.map((r) => r.extra_to_states) },
            { key: "aside", label: "Set aside & refunds", color: "var(--series-3)", values: d.mix.map((r) => r.set_aside) },
            { key: "coll", label: "Cost of collection", color: "var(--series-4)", values: d.mix.map((r) => r.collection) },
          ]}
          format="naira0"
          height={200}
        />
        <div>
          <table className="data">
            <thead><tr><th>Largest set-asides, {faacWindow().label}</th><th className="n">Amount</th></tr></thead>
            <tbody>
              {top.map(([label, amt]) => (
                <tr key={label}><td style={{ whiteSpace: "normal" }}>{label}</td><td className="n">{naira(amt)}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="small muted" style={{ marginTop: 6 }}>
            Some returns later (the Non-Oil Excess account funds monthly “augmentation” top-ups), but FAAC decides it before the constitutional formula applies.
          </p>
        </div>
      </div>
    </>
  );
}
