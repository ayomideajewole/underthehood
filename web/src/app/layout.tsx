import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { getMeta, getStates } from "@/lib/data";
import { date } from "@/lib/format";
import StatePicker from "@/components/StatePicker";

export const metadata: Metadata = {
  title: { default: "Under The Hood — Follow Nigeria's public money", template: "%s · Under The Hood" },
  description:
    "Track what the federal government, 36 states, the FCT and 774 local governments receive, borrow and spend — straight from official OAGF, DMO and NBS records.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const meta = getMeta();
  const states = getStates().map((s) => ({ id: s.id, name: s.name }));
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="wrap">
            <Link href="/" className="brand" aria-label="Under The Hood home">
              <span className="brand-mark" aria-hidden /> Under The Hood
            </Link>
            <nav className="nav" aria-label="Main">
              <Link href="/">Overview</Link>
              <Link href="/states/">States</Link>
              <Link href="/debt/">Debt</Link>
              <Link href="/data/">Data &amp; methods</Link>
              <Link href="/about/">About</Link>
            </nav>
            <div className="nav-search">
              <StatePicker states={states} />
            </div>
          </div>
        </header>
        <main>
          <div className="wrap">{children}</div>
        </main>
        <footer className="site-footer">
          <div className="wrap">
            <p>
              Built from official records: OAGF FAAC disbursement reports, DMO debt reports and NBS revenue data.
              Data refreshed {date(meta.generated_at)}. Every figure links to its source document.
            </p>
            <p>
              Found an error? Figures are machine-read from government PDFs and reconciled against each document’s own totals —
              see <Link href="/data/">methods</Link> for known gaps.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
