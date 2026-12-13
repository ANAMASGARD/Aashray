"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/brand";
import { City } from "@/components/city";
import { Button } from "@/components/ui/button";
import { assessSources } from "@/lib/trust";
import { preliminary } from "@/lib/domain";

// Scripted inputs only. Reuse the same preliminary flag and source rules as intake.
const cases = [
  {
    title: "Flood at the school",
    action: "Verify flood report",
    original: "स्कूल के पास बच्चे फंसे हैं। पानी बढ़ रहा है।",
    english:
      "Children are reportedly trapped near the school. Water is rising.",
    question: "Which entrance is blocked?",
    reply: "The east gate is blocked. The west gate is unconfirmed.",
    next: "Flag the reported obstruction for the reviewer. Confirm the number of children.",
  },
  {
    title: "Road accident",
    action: "Verify crash report",
    original: "चौराहे पर दो गाड़ियों की टक्कर हुई है।",
    english: "Two vehicles reportedly collided near the junction.",
    question: "Has anyone reported injuries?",
    reply: "The witness cannot confirm any injuries.",
    next: "Keep this case separate from the flood. Check the time and vehicle locations.",
  },
  {
    title: "Market fire",
    action: "Verify fire report",
    original: "बाज़ार में दुकान के पास आग दिख रही है।",
    english: "A witness reports a fire near a market stall.",
    question: "Which part of the market?",
    reply: "The witness identifies the north entrance.",
    next: "Record the entrance and ask whether anyone is still inside.",
  },
];

export default function Demo() {
  const [index, select] = useState(0);
  const [play, set] = useState(false);
  const [progress, move] = useState(0);
  const [verified, verify] = useState<number[]>([]);
  const [clarified, answer] = useState<number[]>([]);
  const [forwarded, include] = useState(false);
  const incident = cases[index];
  const checked = verified.includes(index);
  const original = {
    source: "telegram",
    identity: "first",
    id: "first",
    hashes: ["photo"],
    time: 0,
    meters: 18,
    fingerprint: incident.original,
    duplicate: false,
    forwarded: false,
    followup: false,
  };
  const trust = assessSources([
    original,
    ...(index === 0
      ? [
          {
            ...original,
            source: "voice",
            id: "voice",
            identity: "second",
            time: 60,
            hashes: [],
            fingerprint: "School ke paas paani badh raha hai.",
          },
        ]
      : []),
    ...(forwarded
      ? [
          {
            ...original,
            id: "copy",
            identity: "third",
            forwarded: true,
            time: 120,
          },
        ]
      : []),
  ]);
  const finished = progress >= 1;
  useEffect(() => {
    if (!play || finished) return;
    const interval = setInterval(() => move((p) => Math.min(1, p + 0.005)), 70);
    return () => clearInterval(interval);
  }, [play, finished]);
  function reset() {
    set(false);
    move(0);
  }
  return (
    <main className="wrap">
      <header className="site-head">
        <Brand />
        <Link href="/" className="actions">
          <ArrowLeft /> Back home
        </Link>
      </header>
      <section className="hero demo">
        <div className="stack">
          <div className="eyebrow">Simulation only · fictional data</div>
          <h1>Incident review</h1>
          <div className="panel stack">
            <strong>
              {preliminary(incident.original)
                ? "Preliminary critical alert"
                : "Review pending"}{" "}
              · {incident.title}
            </strong>
            <div>
              <small>
                Telegram photo caption · <span lang="hi">हिन्दी</span>
              </small>
              <p lang="hi">{incident.original}</p>
              <p>{incident.english}</p>
            </div>
            {index === 0 && (
              <small>
                Voice · “School ke paas paani badh raha hai.” Same place, one
                minute later.
              </small>
            )}
            <div className="demo-trust" role="status">
              <b>
                {trust.reports} reports · {trust.potential} possible sources
              </b>
              <small>
                {trust.copies} repeated files · Independence unknown
              </small>
            </div>
            <label className="demo-check">
              <input
                type="checkbox"
                checked={forwarded}
                onChange={(e) => include(e.target.checked)}
              />
              Include a forwarded copy of the photo
            </label>
            <details>
              <summary>Clarification and next steps</summary>
              <p>{incident.question}</p>
              {clarified.includes(index) ? (
                <p role="status">Reporter · {incident.reply}</p>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => answer([...clarified, index])}
                >
                  Simulate reporter reply
                </Button>
              )}
              <p>{incident.next}</p>
            </details>
            <Button
              aria-pressed={checked}
              onClick={() =>
                verify(
                  checked
                    ? verified.filter((n) => n !== index)
                    : [...verified, index],
                )
              }
            >
              {checked ? "Undo verification" : incident.action}
            </Button>
            <small role="status">
              Reporter history ·{" "}
              {checked ? "Verified by demo reviewer" : "Pending review"}
            </small>
          </div>
        </div>
        <div className="stack">
          <City
            progress={progress}
            selected={index}
            reportCount={trust.reports}
            onSelect={(n) => {
              select(n);
              include(false);
              reset();
            }}
          />
          <b>Simulated Rescue Tracking</b>
          <progress
            aria-label="Simulated route progress"
            value={progress}
            max="1"
          />
          <small>
            {finished ? "Simulated arrival" : Math.round(progress * 100) + "%"}{" "}
            · No real vehicle or dispatch
          </small>
          <div className="actions">
            <Button disabled={finished} onClick={() => set(!play)}>
              {play && !finished ? "Pause" : "Play simulation"}
            </Button>
            <Button variant="outline" onClick={reset}>
              Reset
            </Button>
          </div>
          <small>
            This exercise uses example translations and replies. Sign in on the
            map to use Gemini Live.
          </small>
        </div>
      </section>
    </main>
  );
}
