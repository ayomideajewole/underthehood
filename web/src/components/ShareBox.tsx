"use client";
import { useEffect, useState } from "react";

/** Share a figure on the channels Nigerians actually use: WhatsApp first, then X. */
export default function ShareBox({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(window.location.href), []);
  const msg = `${text} ${url}`;
  return (
    <div className="controls" style={{ marginTop: 12 }}>
      <a className="cta" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer">
        Share on WhatsApp
      </a>
      <a className="pill" href={`https://x.com/intent/post?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer">
        Post on X
      </a>
      <button
        className="pill"
        style={{ cursor: "pointer" }}
        onClick={() => navigator.clipboard?.writeText(msg).then(() => setCopied(true))}
      >
        {copied ? "Copied" : "Copy text"}
      </button>
    </div>
  );
}
