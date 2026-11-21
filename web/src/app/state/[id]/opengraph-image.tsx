import { faacWindow, getState, getStates } from "@/lib/data";
import { naira } from "@/lib/format";
import { OG_SIZE, ogCard } from "@/lib/og";

export const alt = "A state's allocations, revenue and debt on StateOf";
export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return getStates().map((s) => ({ id: s.id }));
}

/** Also used by the state's LGA pages, which sit under this segment. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const s = getState((await params).id)!;
  const m = s.metrics;
  const fct = s.id === "fct";
  const councils = fct ? "area councils" : "councils";
  const w = faacWindow().label;
  return ogCard({
    eyebrow: `${s.zone} · ${s.lga_count} ${fct ? "area councils" : "LGAs"}`,
    title: fct ? s.name : `${s.name} State`,
    stats: [
      ...(fct ? [] : [[`FAAC to the state, ${w}`, naira(m.faac_12m)] as [string, string]]),
      [`To its ${s.lga_count} ${councils}, ${w}`, naira(m.lga_faac_12m)],
      [`Raised itself in ${m.year}`, naira(m.igr_year)],
      ["Debt", naira(m.debt_total)],
    ],
    cta: "Where did it go? See the full breakdown.",
  });
}
