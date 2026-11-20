import SeriesChart from "./SeriesChart";
import type { StateData } from "@/lib/types";
import { naira, pct, ytdLabel } from "@/lib/format";

const LINES: { key: string; label: string }[] = [
  { key: "personnel", label: "Personnel (salaries, wages, pensions)" },
  { key: "overhead", label: "Overheads (running costs)" },
  { key: "capital", label: "Capital projects" },
  { key: "total_expenditure", label: "Total spending" },
  { key: "faac", label: "FAAC received" },
  { key: "igr", label: "Own revenue (IGR) collected" },
];

/** What a state actually spent, from its own quarterly Budget Implementation Report. */
export default function SpendingTab({ s }: { s: StateData }) {
  const sp = s.spending;
  if (!sp.tracked)
    return (
      <p className="muted">
        {s.name} isn’t in the spending pilot yet. We read quarterly Budget Implementation Reports for a first group of states
        and are adding more; if {s.name} publishes its reports, it can be added in one line.
      </p>
    );
  const L = sp.latest;
  if (!L)
    return <p className="muted">We couldn’t find a readable Budget Implementation Report for {s.name} on its official website.</p>;
  const readable = sp.reports.filter((r) => !r.unreadable);
  const latest = readable[readable.length - 1];
  const sameYear = readable.filter((r) => r.period.slice(0, 4) === L.period.slice(0, 4));
  const images = sp.reports.filter((r) => r.unreadable);
  const endMonth = ["March", "June", "September", "December"][L.months / 3 - 1];
  return (
    <>
      <p className="summary-line">
        In {ytdLabel(L.period)}, {s.name} spent <strong>{naira(L.personnel_ytd)}</strong> on personnel
        {L.personnel_budget_used !== null ? ` (${pct(L.personnel_budget_used)} of the year’s ${naira(L.personnel_budget)} budget)` : ""}.
        That is {pct(L.personnel_share_of_spend)} of everything it spent
        {L.personnel_vs_faac !== null ? `, and equal to ${pct(L.personnel_vs_faac)} of the FAAC it received` : ""}.
        {L.capital_budget_used !== null ? ` Capital projects: ${naira(L.capital_ytd)} spent, ${pct(L.capital_budget_used)} of the ${naira(L.capital_budget)} capital budget.` : ""}
      </p>
      <div className="grid grid-2" style={{ alignItems: "start" }}>
        <div>
          <table className="data">
            <thead><tr><th>{ytdLabel(L.period)}</th><th className="n">Budget (year)</th><th className="n">Actual so far</th><th className="n">Used</th></tr></thead>
            <tbody>
              {LINES.filter((l) => latest.rows[l.key]).map((l) => {
                const r = latest.rows[l.key];
                return (
                  <tr key={l.key}>
                    <td style={{ whiteSpace: "normal" }}>{l.label}</td>
                    <td className="n">{naira(r.approved)}</td>
                    <td className="n">{naira(r.ytd)}</td>
                    <td className="n">{r.approved ? pct(r.ytd / r.approved) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="small muted" style={{ marginTop: 6 }}>
            By the end of {endMonth}, a budget on track would be about {pct(L.months / 12)} used.{" "}
            Source: {L.source ? `${s.name} ${L.period} Budget Implementation Report` : "state Budget Implementation Report"}.
            {L.notes.length > 0 && <> Note: {L.notes.join("; ")}.</>}
            {images.length > 0 && (
              <> Also published but not machine-readable (table is an image): {images.map((r, i) => (
                <span key={r.period}>{i > 0 && ", "}{r.period}</span>
              ))}.</>
            )}
          </p>
        </div>
        {sameYear.length > 1 ? (
          <SeriesChart
            title={`${s.name} spending per quarter, ${L.period.slice(0, 4)}`}
            labels={sameYear.map((r) => r.period.replace("-", " "))}
            series={[
              { key: "pers", label: "Personnel", color: "var(--series-1)", values: sameYear.map((r) => r.rows.personnel?.quarter ?? null) },
              { key: "ovh", label: "Overheads", color: "var(--series-2)", values: sameYear.map((r) => r.rows.overhead?.quarter ?? null) },
              { key: "cap", label: "Capital", color: "var(--series-3)", values: sameYear.map((r) => r.rows.capital?.quarter ?? null) },
            ]}
            format="naira1"
            height={200}
            note="Actual spending in each quarter, from the state’s reports."
          />
        ) : (
          <p className="small muted">Earlier quarters of {L.period.slice(0, 4)} will appear here as reports are collected.</p>
        )}
      </div>
    </>
  );
}
