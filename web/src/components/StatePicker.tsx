"use client";
import { useRouter } from "next/navigation";

export default function StatePicker({ states }: { states: { id: string; name: string }[] }) {
  const router = useRouter();
  return (
    <label>
      <span className="muted small" style={{ marginRight: 6 }}>Go to</span>
      <select
        aria-label="Go to a state"
        defaultValue=""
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
    </label>
  );
}
