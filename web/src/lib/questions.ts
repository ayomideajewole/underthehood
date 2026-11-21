import type { StateData as State } from "./types";
import { naira, pct } from "./format";

export type Question = { q: string; why: string };

type Candidate = Question & { score: number };

/** Questions a resident could put to their state government, picked from what stands out in its own numbers.
 * Each candidate fires only past a threshold and carries a severity score (1 = just over the line), so the
 * state's sharpest problems come first. The council question is always asked: it applies everywhere. */
/** `period` names the FAAC months behind the allocation figures, e.g. "Sep 2025–Aug 2026". */
export function questionsFor(s: State, all: State[], period: string, max = 4): Question[] {
  const m = s.metrics;
  const isFct = s.id === "fct";
  const peers = all.filter((x) => x.id !== "fct");
  const rankBy = (f: (x: State) => number | null, pool = peers) => {
    const sorted = pool.filter((x) => f(x) !== null).sort((a, b) => (f(b) as number) - (f(a) as number));
    return { rank: sorted.findIndex((x) => x.id === s.id) + 1, of: sorted.length };
  };
  const debtToIgr = (x: State) => (x.metrics.debt_total && x.metrics.igr_year ? x.metrics.debt_total / x.metrics.igr_year : null);
  const c: Candidate[] = [];

  const ratio = debtToIgr(s);
  const igrRank = rankBy((x) => x.metrics.igr_year, all);
  if (ratio !== null && ratio >= 4) {
    const r = rankBy(debtToIgr);
    c.push({
      score: ratio / 4,
      q: `We owe ${naira(m.debt_total)}, which is ${ratio.toFixed(1)} times what the state raised itself in ${m.year}. How will it be repaid without cutting services?`,
      why: `Debt vs own revenue: #${r.rank} of ${r.of} states`,
    });
  } else if (ratio !== null && ratio >= 0.6 && igrRank.rank <= 10) {
    c.push({
      score: 1.2 + ratio / 4,
      q: `We raise ${naira(m.igr_year)} a year ourselves, yet we owe ${naira(m.debt_total)}. With revenue this strong, why borrow, and what did the loans build?`,
      why: `Own revenue #${igrRank.rank} of ${igrRank.of}, but debt is ${ratio < 1 ? `${pct(ratio)} of` : `${ratio.toFixed(1)}×`} it`,
    });
  }

  if (!isFct && m.faac_dependency !== null && m.faac_dependency >= 0.8) {
    const r = rankBy((x) => x.metrics.faac_dependency);
    c.push({
      score: 1 + (m.faac_dependency - 0.8) * 10,
      q: `₦${Math.round(m.faac_dependency * 100)} of every ₦100 the state had in ${m.year} came from FAAC. What is the plan to raise more of our own revenue?`,
      why: `FAAC dependence: #${r.rank} of ${r.of} states`,
    });
  }

  const dom = s.debt.domestic;
  const now = dom[dom.length - 1];
  const yearAgo = dom[dom.length - 5];
  if (now && yearAgo?.naira && now.naira / yearAgo.naira - 1 >= 0.25) {
    const g = now.naira / yearAgo.naira - 1;
    c.push({
      score: g / 0.25,
      q: `Domestic debt grew ${pct(g)} in a year, to ${naira(now.naira)}. What was the new borrowing for, and did the ${isFct ? "National Assembly" : "House of Assembly"} approve it?`,
      why: `Up from ${naira(yearAgo.naira)} four quarters earlier`,
    });
  }

  const ded = m.debt_deductions_12m && m.faac_12m ? m.debt_deductions_12m / m.faac_12m : null;
  if (ded !== null && ded >= 0.08) {
    c.push({
      score: ded / 0.08,
      q: `${naira(m.debt_deductions_12m)}, ${pct(ded)} of our allocation, was taken before it reached us to repay old loans. Which loans are these, and when do the deductions end?`,
      why: `Deducted at source by FAAC, ${period}`,
    });
  }

  const deriv = m.derivation_12m && m.faac_12m ? m.derivation_12m / m.faac_12m : null;
  if (deriv !== null && deriv >= 0.1) {
    c.push({
      score: deriv / 0.1,
      q: `${naira(m.derivation_12m)} came to the state as 13% oil derivation. How much of it reached the oil-producing communities it is meant for?`,
      why: `${pct(deriv)} of the state’s FAAC is derivation`,
    });
  }

  const igr = s.igr;
  const igrNow = igr[igr.length - 1]?.total;
  const igrPrev = igr[igr.length - 2]?.total;
  if (igrNow && igrPrev && igrNow < igrPrev) {
    const fall = 1 - igrNow / igrPrev;
    const rose = all.filter((x) => (x.igr[x.igr.length - 1]?.total ?? 0) > (x.igr[x.igr.length - 2]?.total ?? Infinity)).length;
    c.push({
      score: 1 + fall * 5,
      q: `Own revenue fell ${pct(fall)} in ${m.year}${rose > all.length / 2 ? ", while most states’ rose" : ""}. What went wrong?`,
      why: `${naira(igrPrev)} → ${naira(igrNow)}`,
    });
  }

  if (igrNow && igrPrev && igrNow / igrPrev - 1 >= 0.2) {
    // Good news still deserves a question; scored below 1 so it only fills a slot no red flag claimed.
    const g = igrNow / igrPrev - 1;
    c.push({
      score: Math.min(0.9, g),
      q: `Own revenue rose ${pct(g)} in ${m.year}, to ${naira(igrNow)}. What did the extra money pay for?`,
      why: `Up from ${naira(igrPrev)} in ${m.year - 1}`,
    });
  }

  const sp = s.spending.latest;
  if (sp?.personnel_vs_faac != null && sp.personnel_vs_faac >= 0.35) {
    c.push({
      score: sp.personnel_vs_faac / 0.35,
      q: `Salaries took the equivalent of ${pct(sp.personnel_vs_faac)} of what the state received from FAAC and other federal transfers. How many people are on the payroll, and when was it last audited?`,
      why: `From the state’s own budget implementation report`,
    });
  }

  const picked: Question[] = c.sort((a, b) => b.score - a.score).slice(0, max - 1).map(({ q, why }) => ({ q, why }));

  // Fewer red flags than slots: fill with questions that hold for any state, most specific first.
  const fallbacks: (Question | null)[] = [
    !isFct && !sp
      ? { q: `We got ${naira(m.faac_12m)} from FAAC in ${period}. Where is the budget performance report showing what it bought?`, why: "No quarterly spending report found yet" }
      : null,
    m.debt_total && !picked.some((x) => /loan|borrow/.test(x.q))
      ? { q: `What was each loan in the ${naira(m.debt_total)} debt for, and what has it delivered?`, why: "Debt Management Office figures" }
      : null,
    { q: "Which projects in my LGA were funded this year, who are the contractors, and what has been paid?", why: "Contracts are rarely published" },
  ];
  for (const f of fallbacks) if (f && picked.length < max - 1) picked.push(f);

  picked.push({
    q: `Are all ${s.lga_count} ${isFct ? "area councils" : "councils"} paid directly, as the Supreme Court ordered in 2024, or through a joint account?`,
    why: `${naira(m.lga_faac_12m)} was allocated to them, ${period}`,
  });
  return picked;
}
