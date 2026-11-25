"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const LINKS = [
  { href: "/", label: "Overview" },
  { href: "/states/", label: "States" },
  { href: "/spending/", label: "Spending" },
  { href: "/debt/", label: "Debt" },
  { href: "/guide/", label: "How it works" },
  { href: "/about/", label: "About" },
];

/** Main sections: inline from 900px, behind a Menu button on phones. */
export function SiteNav() {
  const pathname = usePathname() ?? "/";
  const current = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href) || (href === "/states/" && pathname.startsWith("/state/")));
  return (
    <nav className="nav" aria-label="Main">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} aria-current={current(l.href) ? "page" : undefined}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

export function MenuButton() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  return (
    <>
      <button className="menu-btn" aria-expanded={open} aria-controls="menu-sheet" onClick={() => setOpen((o) => !o)}>
        {open ? "Close" : "Menu"}
      </button>
      {open && (
        <div id="menu-sheet" className="menu-sheet" style={{ flexBasis: "100%" }}>
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={pathname === l.href ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
