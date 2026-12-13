"use client";
import { useState, useEffect } from "react";
import { Brand } from "@/components/brand";
import { City } from "@/components/city";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
export default function Demo() {
  const [play, set] = useState(false),
    [progress, move] = useState(0),
    [verified, verify] = useState(false);
  useEffect(() => {
    if (!play) return;
    const interval = setInterval(() => move((p) => Math.min(1, p + 0.005)), 70);
    return () => clearInterval(interval);
  }, [play]);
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
          <h2>Incident review</h2>
          <div className="panel stack">
            <strong>Preliminary critical alert · Flooding</strong>
            <p>
              Telegram photo and voice report near River crossing. Simulated AI
              matched two reports. A road accident remains separate.
            </p>
            <Button onClick={() => verify(!verified)}>
              {verified ? "Undo verification" : "Verify flood report"}
            </Button>
            <small>
              Reporter history · Flooding •{" "}
              {verified ? "Verified by demo reviewer" : "Pending review"}
            </small>
          </div>
          <b>Simulated Rescue Tracking</b>
          <progress value={progress} max="1" />
          <small>
            {progress >= 1
              ? "Simulated arrival"
              : Math.round(progress * 100) + "%"}{" "}
            · No real vehicle or dispatch
          </small>
          <div className="actions">
            <Button disabled={progress >= 1} onClick={() => set(!play)}>
              {play ? "Pause" : "Play simulation"}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                set(false);
                move(0);
              }}
            >
              Reset
            </Button>
          </div>
        </div>
        <City progress={progress} />
      </section>
    </main>
  );
}
