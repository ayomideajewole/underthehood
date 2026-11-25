import type { MetadataRoute } from "next";
import { getLgas, getMeta, getStates } from "@/lib/data";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";

/** Every page, so search engines find all 37 state and 774 council pages. */
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = getMeta().generated_at;
  const page = (path: string) => ({ url: `${SITE}${path}`, lastModified });
  return [
    ...["/", "/guide/", "/states/", "/spending/", "/debt/", "/about/"].map(page),
    ...getStates().flatMap((s) => [page(`/state/${s.id}/`), ...getLgas(s.id).map((l) => page(`/state/${s.id}/lga/${l.id}/`))]),
  ];
}
