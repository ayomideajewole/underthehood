import type { Metadata } from "next";
import Link from "next/link";
import { faacWindow, getNational, getStates } from "@/lib/data";
import { month, naira, pct, ytdLabel } from "@/lib/format";

export const metadata: Metadata = {
  title: "How the money works",
  description: "Follow Nigeria's public money from the moment it's collected to the moment a state spends it, with every term on StateOf explained in real figures.",
  alternates: { canonical: "/guide/" },
};

const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Orientation for first-time readers: one walk through the money, with each term met where it happens
 * and shown with this month's real figures (so the examples never go stale). */
export default function Guide() {
  const nat = getNational();
  const w = faacWindow();
  const states = getStates().filter((s) => s.id !== "fct");
  const inWindow = <T extends { month: string }>(rows: T[]) => rows.filter((r) => nat.last12.includes(r.month));
  const mix = inWindow(nat.revenue_mix);
  const faac = inWindow(nat.faac_monthly);
  const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((a, r) => a + f(r), 0);

  const gross = sum(mix, (r) => r.gross);
  const setAside = sum(mix, (r) => r.set_aside);
  const extra = sum(mix, (r) => r.extra_to_states);
  const fg = sum(faac, (r) => r.fgn ?? 0);
  const st = sum(faac, (r) => (r.states ?? 0) + r.derivation);
  const lg = sum(faac, (r) => r.lgcs ?? 0);
  const shared = fg + st + lg;
  const per100 = (v: number) => `₦${Math.round((v / shared) * 100)}`;
  const latest = nat.revenue_mix[nat.revenue_mix.length - 1];

  const top = <K extends keyof (typeof states)[number]["metrics"]>(k: K, dir = 1) =>
    [...states].filter((s) => s.metrics[k] !== null).sort((a, b) => ((b.metrics[k] as number) - (a.metrics[k] as number)) * dir)[0];
  const deriv = top("derivation_12m");
  const igrHi = top("igr_year");
  const igrLo = top("igr_year", -1);
  const dep = top("faac_dependency");
  const dep70 = states.filter((s) => (s.metrics.faac_dependency ?? 0) >= 0.7).length;
  const dedShare = (s: (typeof states)[number]) => (s.metrics.debt_deductions_12m && s.metrics.faac_12m ? s.metrics.debt_deductions_12m / s.metrics.faac_12m : 0);
  const ded = [...states].sort((a, b) => dedShare(b) - dedShare(a))[0];
  const ratio = (s: (typeof states)[number]) => (s.metrics.debt_total && s.metrics.igr_year ? s.metrics.debt_total / s.metrics.igr_year : 0);
  const debtHi = [...states].sort((a, b) => ratio(b) - ratio(a))[0];
  const lgCount = getStates().reduce((a, s) => a + s.lga_count, 0);
  const spender = [igrHi, ...states].find((s) => s.spending.latest?.capital_budget_used != null)!;
  const sp = spender.spending.latest!;
  const year = igrHi.metrics.year;

  const steps: { id: string; title: string; body: React.ReactNode; example: React.ReactNode; terms: string[] }[] = [
    {
      id: "collected",
      title: "Nigeria collects the money",
      body: <>Oil and gas sales, company tax, customs duties and VAT all flow into one pot: the <b>Federation Account</b>. Every month a committee of federal and state officials, <b>FAAC</b>, meets to share what came in the month before.</>,
      example: <>{naira(latest.gross)} came in during {month(latest.revenue_month)} and was shared in {month(latest.month)}.</>,
      terms: ["Federation Account", "FAAC"],
    },
    {
      id: "set-asides",
      title: "Some is taken off the top",
      body: <>Before anything is shared, money is set aside: fees to the agencies that collect it, savings and special funds, and lately large security and infrastructure funds. None of it reaches a state as its own allocation.</>,
      example: <>Between {w.from} and {w.to}, {naira(setAside)} of {naira(gross)} was set aside before sharing. The homepage’s “Taken off the top” tab lists what for.</>,
      terms: ["Set-asides"],
    },
    {
      id: "shared",
      title: "The rest is shared by formula",
      body: <>The main pool, the <b>statutory allocation</b>, is split between the federal government, the states and local governments by a fixed formula set by law. <b>VAT</b> is shared separately, with states getting the largest part. Oil-producing states also get <b>13% derivation</b>: 13% of oil and gas revenue, on top of their normal share, because the oil comes from their land.</>,
      example: (
        <>
          Of every ₦100 shared between {w.from} and {w.to}, the federal government got {per100(fg)}, the 36 states {per100(st)} and the {lgCount} councils {per100(lg)}.
          {deriv?.metrics.derivation_12m ? <> {deriv.name} got {naira(deriv.metrics.derivation_12m)} in derivation alone.</> : null}
        </>
      ),
      terms: ["Statutory allocation", "VAT", "13% derivation"],
    },
    {
      id: "deductions",
      title: "Old loans are repaid before it lands",
      body: <>A state’s allocation can be cut before it arrives, to repay foreign loans and other debts it signed for. What’s announced is the <b>gross</b> allocation; what reaches the state’s account is the <b>net</b>.</>,
      example: ded && dedShare(ded) > 0 ? <>{ded.name} had {naira(ded.metrics.debt_deductions_12m)} deducted between {w.from} and {w.to}: {pct(dedShare(ded))} of its allocation, the most of any state.</> : <>Every state page shows its deductions.</>,
      terms: ["Deductions at source", "Gross and net"],
    },
    {
      id: "councils",
      title: "Councils get a share too",
      body: <>Each of the {lgCount} <b>local government councils</b> has its own allocation. For years many states paid it into a <b>joint account</b> they controlled. In 2024 the Supreme Court ruled councils must be paid directly. Each state page asks whether that is happening.</>,
      example: <>The councils were allocated {naira(lg)} between {w.from} and {w.to}, about {naira(lg / lgCount / 12)} per council per month on average. Tap a council on any state’s map to see its own figure.</>,
      terms: ["LGA / council", "Joint account"],
    },
    {
      id: "igr",
      title: "States raise their own money",
      body: <>On top of what Abuja shares, states collect their own: income tax on workers (PAYE), levies, fees and fines. This is <b>internally generated revenue</b>, or <b>IGR</b>. The less a state raises, the more it depends on FAAC; <b>FAAC dependence</b> is the share of its money that came from the shared pot.</>,
      example: <>In {year}, {igrHi.name} raised {naira(igrHi.metrics.igr_year)} itself; {igrLo.name} raised {naira(igrLo.metrics.igr_year)}. {dep70} of 36 states got 70% or more of their money from FAAC. {dep.name} was the most dependent, at {pct(dep.metrics.faac_dependency)}.</>,
      terms: ["IGR", "FAAC dependence"],
    },
    {
      id: "debt",
      title: "And they borrow",
      body: <>States borrow at home, through bank loans and bonds (<b>domestic debt</b>), and abroad, mostly from the World Bank and similar lenders, in dollars (<b>external debt</b>). Dollar loans grow in naira terms when the naira weakens, even with no new borrowing. The Debt Management Office publishes both.</>,
      example: debtHi ? <>{debtHi.name} owes {naira(debtHi.metrics.debt_total)}: {ratio(debtHi).toFixed(1)} times what it raised itself in {year}, the highest of any state.</> : null,
      terms: ["Domestic debt", "External debt"],
    },
    {
      id: "spending",
      title: "Then they spend it",
      body: <>Each year’s budget sets what a state may spend on <b>personnel</b> (salaries and pensions), <b>overheads</b> (running costs like fuel, rent and travel) and <b>capital projects</b> (roads, schools, hospitals). Every quarter, states publish a <b>Budget Implementation Report</b> showing how much they actually received and spent. A budget on track is about 25% used after three months, 50% after six and 75% after nine.</>,
      example: <>In {ytdLabel(sp.period)}, {spender.name} used {pct(sp.personnel_budget_used)} of its salary budget and {pct(sp.capital_budget_used)} of its capital budget.</>,
      terms: ["Budget Implementation Report", "Personnel", "Overheads", "Capital projects"],
    },
    {
      id: "extra",
      title: "Plus money outside the formula",
      body: <>Since 2026 the federal government has also set aside funds for states’ infrastructure and security before sharing, then paid them out to states. States record this alongside FAAC in their own reports.</>,
      example: extra > 0 ? <>{naira(extra)} went to states this way between {w.from} and {w.to}, on top of FAAC.</> : null,
      terms: ["Extra federal transfers"],
    },
  ];

  const glossary: [string, string, string][] = [
    ["13% derivation", "shared", "13% of oil and gas revenue paid to the states it comes from, on top of their normal share."],
    ["Budget Implementation Report", "spending", "A state’s quarterly report of what it planned to receive and spend this year, against what it actually has so far."],
    ["Capital projects", "spending", "Spending that builds or buys something lasting: roads, classrooms, hospitals, equipment."],
    ["Deductions at source", "deductions", "Loan repayments taken from a state’s allocation before it arrives."],
    ["Domestic debt", "debt", "What a state owes lenders in Nigeria: banks, bondholders, federal bailout loans."],
    ["External debt", "debt", "What a state owes lenders abroad, in dollars, mostly the World Bank and similar lenders."],
    ["Extra federal transfers", "extra", "Federal money paid to states outside the FAAC formula, like the 2026 infrastructure and security funds."],
    ["FAAC", "collected", "The Federation Account Allocation Committee, which shares the Federation Account every month. “FAAC” also means the money each government gets from it."],
    ["FAAC dependence", "igr", "The share of a state’s money (FAAC plus its own revenue) that came from FAAC."],
    ["Federation Account", "collected", "The single account where federal revenue from oil, taxes and duties is pooled before sharing."],
    ["Gross and net", "deductions", "Gross is the allocation announced; net is what’s left after deductions, which is what arrives."],
    ["IGR", "igr", "Internally generated revenue: taxes, levies and fees a state collects itself."],
    ["Joint account", "councils", "An account through which states received and passed on councils’ allocations, ruled against by the Supreme Court in 2024."],
    ["LGA / council", "councils", "Local government area, run by an elected council and chairman. Nigeria has 774, including the FCT’s 6 area councils."],
    ["Overheads", "spending", "Day-to-day running costs: fuel, electricity, rent, travel, supplies."],
    ["Per resident", "igr", "A figure divided by population. Nigeria hasn’t held a census since 2006, so we use official projections; treat these as rough."],
    ["Personnel", "spending", "Salaries, wages, allowances and pensions of government workers."],
    ["Set-asides", "set-asides", "Money removed from the Federation Account before sharing: collection fees, savings and special funds."],
    ["Statutory allocation", "shared", "The main share of the Federation Account, split by a fixed formula between federal, state and local governments."],
    ["VAT", "shared", "Value added tax, charged on goods and services and shared separately from the statutory allocation."],
  ];

  return (
    <>
      <div className="eyebrow">New here? Start with this</div>
      <h1>How the money works</h1>
      <p className="lede">
        Every term on StateOf has its place in one journey: money collected in Abuja, shared out, and spent by your state and council. Here it is
        step by step, with this month’s real figures.
      </p>

      <div className="split" style={{ height: 14, marginTop: 18 }} role="img" aria-label={`Of every ₦100 shared: federal ${per100(fg)}, states ${per100(st)}, councils ${per100(lg)}`}>
        <div style={{ width: `${(fg / shared) * 100}%`, background: "var(--series-1)" }} />
        <div style={{ width: `${(st / shared) * 100}%`, background: "var(--series-2)" }} />
        <div style={{ width: `${(lg / shared) * 100}%`, background: "var(--series-3)" }} />
      </div>
      <div className="legend" style={{ fontSize: "0.85rem" }}>
        <span><span className="sw" style={{ background: "var(--series-1)" }} />Federal {per100(fg)}</span>
        <span><span className="sw" style={{ background: "var(--series-2)" }} />36 states {per100(st)}</span>
        <span><span className="sw" style={{ background: "var(--series-3)" }} />{lgCount} councils {per100(lg)}</span>
        <span className="muted">of every ₦100 shared, {w.label}</span>
      </div>

      <ol className="journey">
        {steps.map((s, i) => (
          <li key={s.id} id={s.id} className="card">
            <div className="journey-n" aria-hidden>{i + 1}</div>
            <div>
              <h2>{s.title}</h2>
              <p>{s.body}</p>
              {s.example && <p className="journey-eg"><span>In real figures</span>{s.example}</p>}
              <div className="journey-terms">
                {s.terms.map((t) => <a key={t} className="pill" href={`#${slug(t)}`}>{t}</a>)}
              </div>
            </div>
          </li>
        ))}
      </ol>

      <section className="section">
        <h2>Quick reference</h2>
        <dl className="glossary">
          {glossary.map(([term, step, def]) => (
            <div key={term} id={slug(term)}>
              <dt>{term}</dt>
              <dd>{def} <a href={`#${step}`}>In context ↑</a></dd>
            </div>
          ))}
        </dl>
        <p className="small muted">Ready? <Link href="/">Pick your state on the map</Link>.</p>
      </section>
    </>
  );
}
