"use client";
import { geoMercator, geoPath } from "d3-geo";
import type { FeatureCollection, Geometry } from "geojson";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

type Props = {
  geoUrl: string;
  values: Record<string, number | null>;
  names: Record<string, string>;
  format: (v: number) => string;
  href?: (id: string) => string;
  label: string;
  height?: number;
  /** When provided, hovering previews a place here instead of showing a tooltip. */
  onHover?: (id: string | null) => void;
  /** Touch devices have no hover: the first tap calls this, and the panel offers the link. */
  onPick?: (id: string) => void;
  selected?: string | null;
};

const BINS = 7;

export default function ChoroplethMap({ geoUrl, values, names, format, href, label, height = 420, onHover, onPick, selected }: Props) {
  const [touch, setTouch] = useState(false);
  const [geo, setGeo] = useState<FeatureCollection<Geometry, { id?: string | null; name?: string }> | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const router = useRouter();

  useEffect(() => {
    let live = true;
    fetch(geoUrl)
      .then((r) => r.json())
      .then((d) => live && setGeo(d))
      .catch(() => live && setGeo(null));
    return () => {
      live = false;
    };
  }, [geoUrl]);

  // Quantile breaks: each colour class holds roughly the same number of places,
  // so Lagos alone cannot wash every other state out to the lightest step.
  const breaks = useMemo(() => {
    const v = Object.values(values).filter((x): x is number => x !== null && x !== undefined).sort((a, b) => a - b);
    if (!v.length) return [];
    return Array.from({ length: BINS - 1 }, (_, i) => v[Math.floor(((i + 1) / BINS) * v.length)]);
  }, [values]);
  const bin = (v: number | null | undefined) => (v === null || v === undefined ? -1 : breaks.filter((b) => v >= b).length);

  const W = 600;
  const H = height;
  const path = useMemo(() => {
    if (!geo) return null;
    return geoPath(geoMercator().fitSize([W, H], geo));
  }, [geo, H]);

  const featureId = (f: { id?: string | number; properties: { id?: string | null } }) => String(f.properties.id ?? f.id ?? "");

  return (
    <div className="chart map" style={{ minHeight: 120 }}>
      {!geo && <div className="muted small" style={{ height: H / 2 }}>Loading map…</div>}
      {geo && path && (
        <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={label}>
          {geo.features.map((f, i) => {
            const id = featureId(f as never);
            const v = values[id];
            const b = bin(v);
            const name = names[id] ?? f.properties.name ?? id;
            return (
              <path
                key={id + i}
                d={path(f) ?? undefined}
                fill={b < 0 ? "var(--seq-none)" : `var(--seq-${b})`}
                tabIndex={href && id ? 0 : -1}
                style={selected === id ? { stroke: "var(--text-primary)", strokeWidth: 2 } : undefined}
                aria-label={`${name}: ${v === null || v === undefined ? "no data" : format(v)}`}
                onPointerDown={(e) => setTouch(e.pointerType !== "mouse")}
                onPointerMove={(e) => {
                  if (e.pointerType !== "mouse") return;
                  if (onHover) return onHover(id);
                  const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                  setHover({ id, x: e.clientX - r.left, y: e.clientY - r.top });
                }}
                onPointerLeave={() => (onHover ? onHover(null) : setHover(null))}
                onFocus={(e) => {
                  if (onHover) return onHover(id);
                  const bb = (e.currentTarget as SVGPathElement).getBBox();
                  setHover({ id, x: (bb.x + bb.width / 2) * 0.9, y: bb.y });
                }}
                onBlur={() => (onHover ? onHover(null) : setHover(null))}
                onClick={() => {
                  if (!id) return;
                  if (touch && onPick) return onPick(id);
                  if (href) router.push(href(id));
                }}
                onKeyDown={(e) => e.key === "Enter" && href && id && router.push(href(id))}
              />
            );
          })}
        </svg>
      )}
      {hover && (
        <div className="tooltip" style={{ left: Math.max(0, hover.x - 70), top: Math.max(0, hover.y - 64) }} role="status">
          <div className="t-title">{names[hover.id] ?? hover.id}</div>
          <div className="t-row">
            <strong>{values[hover.id] === null || values[hover.id] === undefined ? "No data" : format(values[hover.id] as number)}</strong>
          </div>
        </div>
      )}
      {breaks.length > 0 && (
        <div className="scale" aria-label="Colour scale">
          <span>{format(Math.min(...(Object.values(values).filter((x) => x !== null) as number[])))}</span>
          <span className="bins">
            {Array.from({ length: BINS }, (_, i) => (
              <span key={i} style={{ background: `var(--seq-${i})` }} />
            ))}
          </span>
          <span>{format(Math.max(...(Object.values(values).filter((x) => x !== null) as number[])))}</span>
          <span style={{ marginLeft: 8 }}>
            <span style={{ display: "inline-block", width: 10, height: 8, background: "var(--seq-none)", marginRight: 4 }} />
            no data
          </span>
          <span>· equal-count classes</span>
        </div>
      )}
    </div>
  );
}
