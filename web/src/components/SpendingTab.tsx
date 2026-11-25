import SeriesChart from "./SeriesChart";
import type { StateData } from "@/lib/types";
import { naira, pct, ytdLabel } from "@/lib/format";

type Line = { key: string; label: string };

// Income and spending read differently ("expected / received" vs "budget / spent"), so they get separate tables.
const MONEY_IN: Line[] = [
  { key: "faac", label: "FAAC and other federal transfers" },
  { key: "igr", label: "Own revenue (IGR)" },
];
const MONEY_OUT: Line[] = [
  { key: "personnel", label: "Personnel (salaries, wages, pensions)" },
  { key: "overhead", label: "Overheads (running costs)" },
  { key: "capital", label: "Capital projects" },
  { key: "total_expenditure", label: "Total spending" },
];

function YearTable({ title, lines, rows, cols }: {
  title: string;
  lines: Line[];
  rows: Record<string, { approved: number | null; ytd: number }>;
  cols: [string, string, string];
}) {
  const shown = lines.filter((l) => rows[l.key]);
  if (!shown.length) return null;
  return (
    <div className="table-scroll" style={{ maxHeight: "none", marginBottom: 12 }}>
    <table className="data">
      <caption style={{ textAlign: "left", fontWeight: 600, padding: "4px 0 6px" }}>{title}</caption>
      <thead><tr><th />{cols.map((c) => <th key={c} className="n" style={{ whiteSpace: "normal" }}>{c}</th>)}</tr></thead>
      <tbody>
        {shown.map((l) => {
          const r = rows[l.key];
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
    </div>
  );
}

/** What a state actually spent, from its own quarterly Budget Implementation Report. */
export default function SpendingTab({ s }: { s: StateData }) {
  const sp = s.spending;
  if (!sp.tracked)
    return (
      <p className="muted">
        We read the quarterly Budget Implementation Reports of the 36 state governments. The FCT Administration’s spending isn’t
        covered yet.
      </p>
    );
  const L = sp.latest;
  if (!L)
    return (
      <p className="muted">
        {s.name} hasn’t published a Budget Implementation Report we can show yet.
      </p>
    );
  const readable = sp.reports.filter((r) => !r.unreadable);
  const latest = readable[readable.length - 1];
  const sameYear = readable.filter((r) => r.period.slice(0, 4) === L.period.slice(0, 4));
  const endMonth = ["March", "June", "September", "December"][L.months / 3 - 1];
  return (
    <>
      <p className="summary-line">
        In {ytdLabel(L.period)}, {s.name} spent <strong>{naira(L.personnel_ytd)}</strong> on personnel
        {L.personnel_budget_used !== null ? ` (${pct(L.personnel_budget_used)} of the year’s ${naira(L.personnel_budget)} budget)` : ""}.
        That is {pct(L.personnel_share_of_spend)} of everything it spent
        {L.personnel_vs_faac !== null ? `, and equal to ${pct(L.personnel_vs_faac)} of the FAAC and other federal transfers it received` : ""}.
        {L.capital_budget_used !== null ? ` Capital projects: ${naira(L.capital_ytd)} spent, ${pct(L.capital_budget_used)} of the ${naira(L.capital_budget)} capital budget.` : ""}
      </p>
      <div className="grid grid-2" style={{ alignItems: "start" }}>
        <div>
          <YearTable title={`Money in · ${ytdLabel(L.period)}`} lines={MONEY_IN} rows={latest.rows}
            cols={["Expected this year", "Received so far", "% received"]} />
          <YearTable title={`Money out · ${ytdLabel(L.period)}`} lines={MONEY_OUT} rows={latest.rows}
            cols={["Budget this year", "Spent so far", "% used"]} />
          <p className="small muted" style={{ marginTop: 0 }}>
            By the end of {endMonth}, a state on track would have received and spent about {pct(L.months / 12)} of its yearly figures.{" "}
            Source: {s.name}’s Budget Implementation Report, {ytdLabel(L.period)}.{" "}
            <a href="/guide/#spending">What these terms mean</a>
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
