import type { NewsItem } from "@/lib/types";
import { getStates } from "@/lib/data";
import { date } from "@/lib/format";

const TOPIC_LABEL: Record<string, string> = {
  allocation: "Allocation", debt: "Debt", budget: "Budget", projects: "Projects",
  igr: "Revenue", accountability: "Accountability", local_government: "Local govt",
};

export default function NewsList({ items, showStates = false }: { items: NewsItem[]; showStates?: boolean }) {
  if (!items.length) return <p className="muted small">No recent fiscal stories found for this place yet. The feed refreshes daily.</p>;
  const names = Object.fromEntries(getStates().map((s) => [s.id, s.name]));
  return (
    <div>
      {items.map((n) => (
        <div className="news-item" key={n.id}>
          <a href={n.url} target="_blank" rel="noopener noreferrer nofollow">{n.title}</a>
          <div className="news-meta">
            <span>{n.outlet}</span>
            <span>· {date(n.published)}</span>
            {n.topics.slice(0, 3).map((t) => (
              <span className="pill" key={t}>{TOPIC_LABEL[t] ?? t}</span>
            ))}
            {showStates && n.states.slice(0, 3).map((s) => <span key={s}>· {names[s] ?? s}</span>)}
          </div>
        </div>
      ))}
    </div>
  );
}
