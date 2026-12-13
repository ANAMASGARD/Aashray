import Link from "next/link";
import {
  ArrowUpRight,
  Mic,
  ScanLine,
  MessagesSquare,
  Send,
  Phone,
  ShieldCheck,
  Siren,
  ArrowRight,
  Play,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { City } from "@/components/city";
import { Button } from "@/components/ui/button";
import { category, official } from "@/lib/domain";
export default function Home() {
  return (
    <div className="site">
      <header className="site-head wrap">
        <Brand />
        <nav>
          <a href="#platform">Platform</a>
          <a href="#process">How it works</a>
          <a href="#safety">Safety</a>
        </nav>
        <div className="actions">
          <Link href="/sign-in">Sign in</Link>
          <Button asChild size="lg">
            <Link
              href={process.env.DEMO_MODE === "true" ? "/demo" : "/sign-up"}
            >
              Get started <ArrowUpRight data-icon="inline-end" />
            </Link>
          </Button>
        </div>
      </header>
      <main>
        <section className="hero wrap">
          <div>
            <div className="eyebrow">
              <span className="signal">
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>{" "}
              Emergency intelligence · India
            </div>
            <h1>From fragmented reports to trusted action.</h1>
            <p>
              Aashray transforms multilingual voice reports, photographs,
              messages and community intelligence into explainable, auditable
              emergency incident records that people and existing response
              systems can act on.
            </p>
            <p>
              Collect → Understand → Correlate → Verify → Coordinate → Handoff
            </p>
            <div className="actions">
              <Button asChild variant="destructive" size="lg">
                <Link href="/dashboard/reporter/report">
                  <Siren data-icon="inline-start" />
                  Report emergency
                </Link>
              </Button>
              <Button variant="outline" size="lg" asChild>
                <Link href="/demo">
                  <Play data-icon="inline-start" />
                  Explore demo
                </Link>
              </Button>
            </div>
            <a className="hotline" href="tel:112">
              <Phone size={15} /> In immediate danger? <strong>Call 112</strong>
            </a>
          </div>
          <City />
        </section>
        <section className="channels wrap" id="platform">
          {(
            [
              [Mic, "Voice", "Speak in Hindi or English"],
              [ScanLine, "Images", "Add photos or screenshots"],
              [MessagesSquare, "Text", "Describe what happened"],
              [Send, "Telegram", "Send a report from chat"],
            ] as const
          ).map(([Icon, label, copy]) => (
            <div key={label}>
              <Icon strokeWidth={1.65} />
              <div>
                <b>{label}</b>
                <small>{copy}</small>
              </div>
            </div>
          ))}
        </section>
        <section className="wrap steps" id="process">
          <div className="eyebrow">How it works</div>
          <h2>One incident, many perspectives.</h2>
          <div className="stepgrid">
            {[
              [
                "Capture",
                "An intake agent turns Hindi, English and Hinglish reports into a draft you can review.",
              ],
              [
                "Assess",
                "Triage highlights potential danger for administrators, even when the report is unverified.",
              ],
              [
                "Connect",
                "Time, distance and meaning help identify related reports submitted through different channels.",
              ],
              [
                "Respond",
                "Reviewers check evidence and share updates. Reporters can track progress and find verified resources.",
              ],
            ].map(([label, copy], i) => (
              <article key={label}>
                <span>0{i + 1}</span>
                <h3>{label}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
          <div className="chips">
            {category.options.slice(0, -1).map((v) => (
              <span key={v}>{v}</span>
            ))}
          </div>
        </section>
        <section className="safety wrap" id="safety">
          <ShieldCheck size={38} />
          <div>
            <h3>People make the final decisions.</h3>
            <p>
              Aashray is a prototype. AI can make mistakes. Reports may be
              processed by AI and reviewed by authorized staff. Aashray cannot
              diagnose injuries or dispatch emergency services.
            </p>
          </div>
          <a href={official}>
            India’s 112 service <ArrowRight size={16} />
          </a>
        </section>
      </main>
      <footer className="wrap">
        <Brand />
        <span>आश्रय · Bridging Crisis and Care</span>
        <a href="https://github.com/ANAMASGARD/Aashray">GitHub ↗</a>
      </footer>
    </div>
  );
}
