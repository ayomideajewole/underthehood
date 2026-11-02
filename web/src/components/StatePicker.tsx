"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Header navigation. Its selection is derived from the URL, so it always matches the page
 * however the reader got there (map click, table link, back button). */
export default function StatePicker({ states }: { states: { id: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const match = pathname?.match(/^\/state\/([^/]+)\/?(?:lga\/([^/]+))?/);
  const stateId = match?.[1] ?? "";
  const lgaId = match?.[2] ?? "";
  const [lgas, setLgas] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    if (!stateId) {
      setLgas([]);
      return;
    }
    let live = true;
    fetch(`/data/lgas/${stateId}.json`)
      .then((r) => r.json())
      .then((d: { lgas: { id: string; name: string }[] }) => live && setLgas(d.lgas.map(({ id, name }) => ({ id, name }))))
      .catch(() => live && setLgas([]));
    return () => {
      live = false;
    };
  }, [stateId]);

  return (
    <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
      <span className="muted small">Go to</span>
      <select
        aria-label="Go to a state"
        value={stateId}
        onChange={(e) => e.target.value && router.push(`/state/${e.target.value}/`)}
      >
        <option value="" disabled>
          Choose a state…
        </option>
        {states.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      {stateId && lgas.length > 0 && (
        <select
          aria-label="Go to a local government"
          value={lgaId}
          onChange={(e) => router.push(e.target.value ? `/state/${stateId}/lga/${e.target.value}/` : `/state/${stateId}/`)}
        >
          <option value="">{stateId === "fct" ? "All area councils" : "All LGAs"}</option>
          {lgas.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
