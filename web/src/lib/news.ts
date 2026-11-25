import type { NewsItem } from "./types";

/** One story, however many outlets ran it: the earliest report leads, the rest are listed under it. */
export type Story = { lead: NewsItem; also: NewsItem[]; states: string[]; topics: string[] };

const STOP = new Set(
  ("the a an and or of to in on for with from by at as is are was were be has have had its it this that over after " +
    "says said say state states govt government governor gov new seeks presents into amid").split(" "),
);
const WINDOW_MS = 4 * 24 * 3600 * 1000;

const UNIT: Record<string, number> = { m: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9, tn: 1e12, trn: 1e12, tr: 1e12, trillion: 1e12 };

function tokens(title: string) {
  const t = title
    .toLowerCase()
    .replace(/[‘’']/g, "")
    // Outlets write the same figure differently (₦1.23tn, N1.2trn, ₦1.2 trillion): compare amounts by value,
    // to two significant figures.
    .replace(/(?:₦|\bn|\$)?\s?(\d[\d,]*(?:\.\d+)?)\s?(million|billion|trillion|trn|tn|tr|bn|b|m)\b/g, (_, num: string, unit: string) =>
      ` amt${Number((parseFloat(num.replace(/,/g, "")) * UNIT[unit]).toPrecision(2))} `);
  const words = t.match(/[a-z0-9]+(?:\.\d+)?[a-z]*/g) ?? [];
  return new Set(words.filter((w) => !STOP.has(w) && w.length > 1).map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w)));
}

const isAmount = (w: string) => w.startsWith("amt");

function sameStory(a: { t: Set<string>; n: NewsItem }, b: { t: Set<string>; n: NewsItem }) {
  const sameState = a.n.states.some((s) => b.n.states.includes(s)) || (!a.n.states.length && !b.n.states.length);
  if (!sameState) return false;
  let shared = 0;
  let amount = false;
  for (const w of a.t) if (b.t.has(w)) {
    shared++;
    amount ||= isAmount(w);
  }
  const jaccard = shared / (a.t.size + b.t.size - shared || 1);
  // A naira figure in both headlines is strong evidence, but different stories about the same loan or
  // budget share it too, so the wording must still overlap.
  return jaccard >= 0.4 || (amount && jaccard >= 0.3);
}

/** Groups reports of the same story (items newest first in, stories newest first out). */
export function groupStories(items: NewsItem[]): Story[] {
  const xs = items.map((n) => ({ n, t: tokens(n.title), at: Date.parse(n.published) })).sort((a, b) => b.at - a.at);
  // Each report joins the story whose lead it matches (not any member), so A~B and B~C can't chain
  // unrelated A and C together.
  const groups: (typeof xs)[] = [];
  for (const x of xs) {
    const g = groups.find((g) => g[0].at - x.at <= WINDOW_MS && sameStory(g[0], x));
    if (g) g.push(x);
    else groups.push([x]);
  }
  return groups
    .map((g) => {
      const byTime = [...g].sort((a, b) => a.at - b.at);
      const seen = new Set([byTime[0].n.outlet]);
      return {
        lead: byTime[0].n,
        // One link per outlet: some republish the same story under a new headline.
        also: byTime.slice(1).map((x) => x.n).filter((n) => !seen.has(n.outlet) && seen.add(n.outlet)),
        states: [...new Set(g.flatMap((x) => x.n.states))],
        topics: [...new Set(g.flatMap((x) => x.n.topics))],
        latest: Math.max(...g.map((x) => x.at)),
      };
    })
    .sort((a, b) => b.latest - a.latest)
    .map(({ latest: _, ...s }) => s);
}
