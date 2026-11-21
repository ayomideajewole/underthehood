import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { getMeta, getStates } from "@/lib/data";
import { date } from "@/lib/format";
import { SITE } from "@/lib/site";
import StatePicker from "@/components/StatePicker";
import { MenuButton, SiteNav } from "@/components/SiteNav";

// Display face for figures and headings. latin-ext carries the naira sign (U+20A6).
const archivo = Archivo({ subsets: ["latin", "latin-ext"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "StateOf — Every government in Nigeria, in plain numbers", template: "%s · StateOf" },
  description:
    "What the federal government, 36 states, the FCT and 774 local governments receive, borrow and spend — straight from official OAGF, DMO and NBS records.",
  openGraph: { siteName: "StateOf", type: "website", locale: "en_NG" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#151a30" },
  ],
};

const SOURCES: [string, string][] = [
  ["Office of the Accountant-General of the Federation", "Monthly FAAC allocations to the federal government, states and local governments"],
  ["Debt Management Office", "Domestic and external debt of each state and the federal government"],
  ["National Bureau of Statistics", "Internally generated revenue of each state"],
  ["State governments", "Quarterly budget implementation reports (wage bill and spending)"],
  ["National Population Commission", "Population projections used for per-resident figures"],
  ["GRID3 Nigeria", "State and local government boundaries"],
];

function Brand() {
  return (
    <Link href="/" className="brand" aria-label="StateOf home">
      <picture>
        <source media="(min-width: 900px) and (prefers-color-scheme: dark)" srcSet="/brand/stateof-wordmark-on-dark.svg" />
        <source media="(min-width: 900px)" srcSet="/brand/stateof-wordmark.svg" />
        <source media="(prefers-color-scheme: dark)" srcSet="/brand/stateof-mark-on-dark.svg" />
        <img src="/brand/stateof-mark.svg" alt="StateOf" />
      </picture>
    </Link>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const meta = getMeta();
  const states = getStates().map((s) => ({ id: s.id, name: s.name }));
  return (
    <html lang="en" className={archivo.variable}>
      <body>
        <header className="site-header">
          <div className="wrap" style={{ flexWrap: "wrap" }}>
            <Brand />
            <SiteNav />
            <div className="nav-search">
              <StatePicker states={states} />
            </div>
            <MenuButton />
          </div>
        </header>
        <main>
          <div className="wrap">{children}</div>
        </main>
        <footer className="site-footer">
          <div className="wrap">
            <Brand />
            <p className="footer-lede">Every figure on StateOf comes from official government sources:</p>
            <ul className="footer-sources">
              {SOURCES.map(([who, what]) => (
                <li key={who}><strong>{who}</strong>{what}</li>
              ))}
            </ul>
            <p>
              Figures are read from each source’s published reports and checked against the totals printed in them. Data refreshed{" "}
              {date(meta.generated_at)}.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
