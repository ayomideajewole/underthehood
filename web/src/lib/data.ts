// Build-time data access. Pages are statically exported, so these reads happen once
// per build, from the datasets the Python pipeline writes to public/data/.
import fs from "node:fs";
import path from "node:path";
import { month, span } from "./format";
import { groupStories } from "./news";
import type { Lga, Meta, National, NewsItem, StateData } from "./types";

const DATA = path.join(process.cwd(), "public", "data");
const cache = new Map<string, unknown>();

function read<T>(rel: string, fallback?: T): T {
  if (cache.has(rel)) return cache.get(rel) as T;
  const file = path.join(DATA, rel);
  if (!fs.existsSync(file)) {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing dataset ${rel}; run pipeline/build.py first`);
  }
  const value = JSON.parse(fs.readFileSync(file, "utf8")) as T;
  cache.set(rel, value);
  return value;
}

export const getStates = () => read<StateData[]>("states.json");
export const getState = (id: string) => getStates().find((s) => s.id === id);
export const getNational = () => read<National>("national.json");
export const getMeta = () => read<Meta>("meta.json");
export const getLgas = (state: string) => read<{ state: string; lgas: Lga[] }>(`lgas/${state}.json`).lgas;
/** The months every "past year" FAAC figure adds up: the latest 12 OAGF has published. Moves on
 * by itself as each new disbursement report arrives. */
export const faacWindow = () => {
  const m = getNational().last12;
  return { label: span(m), from: month(m[0]), to: month(m[m.length - 1]) };
};
export const getNews = () => read<NewsItem[]>("news.json", []);

/** Latest stories, each outlet's report of the same story grouped under one headline. */
export function newsFor(state?: string, lga?: string, limit = 12) {
  const items = state ? getNews().filter((n) => n.states.includes(state) && (!lga || n.lgas.some((l) => l.state === state && l.id === lga))) : getNews();
  return groupStories(items).slice(0, limit);
}
