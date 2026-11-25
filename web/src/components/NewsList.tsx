import type { Story } from "@/lib/news";
import { getStates } from "@/lib/data";
import { date } from "@/lib/format";

const TOPIC_LABEL: Record<string, string> = {
  allocation: "Allocation", debt: "Debt", budget: "Budget", projects: "Projects",
  igr: "Revenue", accountability: "Accountability", local_government: "Local govt",
};
const EXT = { target: "_blank", rel: "noopener noreferrer nofollow" } as const;

export default function NewsList({ stories, showStates = false }: { stories: Story[]; showStates?: boolean }) {
  if (!stories.length) return <p className="muted small">No recent fiscal stories found for this place yet. The feed refreshes daily.</p>;
  const names = Object.fromEntries(getStates().map((s) => [s.id, s.name]));
  return (
    <div>
      {stories.map(({ lead, also, states, topics }) => (
        <div className="news-item" key={lead.id}>
          <a href={lead.url} {...EXT}>{lead.title}</a>
          <div className="news-meta">
            <span>{lead.outlet}</span>
            <span>· {date(lead.published)}</span>
            {topics.slice(0, 3).map((t) => (
              <span className="pill" key={t}>{TOPIC_LABEL[t] ?? t}</span>
            ))}
            {showStates && states.slice(0, 3).map((s) => <span key={s}>· {names[s] ?? s}</span>)}
          </div>
          {also.length > 0 && (
            <div className="news-also">
              Also reported by{" "}
              {also.map((n, i) => (
                <span key={n.id}>
                  {i > 0 && (i === also.length - 1 ? " and " : ", ")}
                  <a href={n.url} {...EXT}>{n.outlet}</a>
                </span>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
