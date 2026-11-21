import { faacWindow, getNational } from "@/lib/data";
import { naira } from "@/lib/format";
import { OG_SIZE, ogCard } from "@/lib/og";

export const alt = "StateOf: what Nigeria's states and local governments receive, borrow and spend";
export const size = OG_SIZE;
export const contentType = "image/png";
export const dynamic = "force-static";

export default function Image() {
  const nat = getNational();
  // Same figure as the homepage headline.
  const toSubnationals = nat.faac_monthly
    .filter((r) => nat.last12.includes(r.month))
    .reduce((a, r) => a + (r.states ?? 0) + r.derivation + (r.lgcs ?? 0), 0);
  return ogCard({
    title: naira(toSubnationals),
    lede: `went to Nigeria’s states and local governments between ${faacWindow().from} and ${faacWindow().to}. What did they do with it?`,
    cta: "Every state. Every LGA. Official figures.",
  });
}
