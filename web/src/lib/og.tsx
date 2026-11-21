import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/** Link-preview cards (WhatsApp, X, Facebook, Slack): 1200×630, drawn once at build time. */
export const OG_SIZE = { width: 1200, height: 630 };

const font = (w: number) => readFileSync(join(process.cwd(), "src/app/fonts", `Archivo-${w}.ttf`));
const INK = "#11142a", PAPER = "#eef0f8", SOFT = "#9aa8ff", GOLD = "#ffd84d", MUTED = "#b8bdd6";

function Mark() {
  // The logo mark: the FAAC split as three bars (federal / states / councils).
  return (
    <div style={{ display: "flex", width: 44, height: 44, borderRadius: 9, overflow: "hidden" }}>
      <div style={{ width: 13, background: SOFT }} />
      <div style={{ width: 4, background: INK }} />
      <div style={{ width: 16, background: GOLD }} />
      <div style={{ width: 2, background: INK }} />
      <div style={{ width: 9, background: PAPER }} />
    </div>
  );
}

export function ogCard({ eyebrow, title, lede, stats, cta }: {
  eyebrow?: string;
  title: string;
  lede?: string;
  stats?: [string, string][];
  cta: string;
}) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", padding: "56px 64px", background: `radial-gradient(900px 600px at 30% 20%, #1f2a6b 0%, ${INK} 75%)`, color: PAPER, fontFamily: "Archivo" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <Mark />
          <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: -0.5 }}>StateOf</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center" }}>
          {eyebrow && <div style={{ fontSize: 24, fontWeight: 600, color: SOFT, letterSpacing: 3, textTransform: "uppercase" }}>{eyebrow}</div>}
          <div style={{ fontSize: stats ? 76 : 104, fontWeight: 800, letterSpacing: -2, lineHeight: 1.02, color: stats ? PAPER : GOLD, marginTop: 6 }}>{title}</div>
          {lede && <div style={{ fontSize: 38, fontWeight: 600, lineHeight: 1.25, marginTop: 18, maxWidth: 980 }}>{lede}</div>}
          {stats && (
            <div style={{ display: "flex", flexWrap: "wrap", marginTop: 34, rowGap: 26 }}>
              {stats.map(([label, value]) => (
                <div key={label} style={{ display: "flex", flexDirection: "column", width: 536 }}>
                  <div style={{ fontSize: 24, fontWeight: 600, color: MUTED }}>{label}</div>
                  <div style={{ fontSize: 52, fontWeight: 800, color: GOLD, letterSpacing: -1 }}>{value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", fontSize: 28, fontWeight: 600 }}>
          <div>{cta}</div>
          <div style={{ color: GOLD, fontWeight: 800 }}>stateof.ng</div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: "Archivo", data: font(600), weight: 600 }, { name: "Archivo", data: font(800), weight: 800 }] },
  );
}
