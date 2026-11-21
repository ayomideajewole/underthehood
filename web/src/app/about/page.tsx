import type { Metadata } from "next";

export const metadata: Metadata = { title: "About", alternates: { canonical: "/about/" } };

export default function About() {
  return (
    <div className="prose">
      <h1>About StateOf</h1>
      <p className="lede">
        Most Nigerians know the President’s name and the federal budget headline. Far fewer know what their governor or council chairman
        receives each month — even though that money pays for the clinics, classrooms and roads closest to them.
      </p>
      <h2>What we do</h2>
      <ul>
        <li>Read every monthly FAAC report, quarterly debt report and state revenue release, automatically.</li>
        <li>Show the figures for every state and every one of the 774 local governments, in plain language.</li>
        <li>Collect news about budgets, contracts and projects in each place, so the money can be followed to what it bought.</li>
        <li>Flag where official documents contradict themselves.</li>
      </ul>
      <h2>What we don’t do</h2>
      <p>We don’t take sides. Every figure comes from an official government source, named under each chart and listed at the foot of every page.</p>
      <h2>Get involved</h2>
      <ul>
        <li>Journalists and researchers: the figures are free to reuse, with credit to the original agencies.</li>
        <li>Civil society groups: we want state budget performance reports and LG budgets — send links or files.</li>
        <li>Spotted an error? Tell us; we correct publicly.</li>
      </ul>
    </div>
  );
}
