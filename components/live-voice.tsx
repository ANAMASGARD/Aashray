"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Radio, Volume2 } from "lucide-react";
import type { Session, LiveServerMessage } from "@google/genai";
import { api } from "./client";
import { Report } from "./report";
import type { Assistance } from "./assistance";
import { Button } from "./ui/button";
import Voice from "./voice";

type Turn = { speaker: "You" | "Aashray"; text: string };
type Controls = { close: () => void; mute: (v: boolean) => void };

function conversation(
  phase: (s: string) => void,
  caption: (speaker: Turn["speaker"], s: string) => void,
  done: (failure?: string) => void,
): Controls {
  const output = new AudioContext({ sampleRate: 24000 });
  const input = new AudioContext({ sampleRate: 16000 });
  let stream: MediaStream | undefined,
    session: Session | undefined,
    node: AudioWorkletNode | undefined;
  const queue = new Set<AudioBufferSourceNode>();
  const abort = new AbortController();
  let stopped = false,
    next = 0,
    muted = false,
    listening = false;
  const timeout = setTimeout(
    () => end("Connection timed out. Try again."),
    25000,
  );
  const cutoff = setTimeout(
    () => end("Session ended after nine minutes. Review your draft."),
    540000,
  );
  function interrupt() {
    for (const source of queue) source.stop();
    queue.clear();
    next = 0;
  }
  function end(failure?: string) {
    if (stopped) return;
    stopped = true;
    abort.abort();
    clearTimeout(timeout);
    clearTimeout(cutoff);
    interrupt();
    if (node) {
      node.port.onmessage = null;
      node.disconnect();
    }
    stream?.getTracks().forEach((t) => t.stop());
    session?.close();
    void output.close();
    void input.close();
    done(failure);
  }
  function ready() {
    if (stopped || !listening || !session || !stream || node) return;
    clearTimeout(timeout);
    node = new AudioWorkletNode(input, "microphone");
    let buffer = new Int16Array(1024),
      offset = 0;
    node.port.onmessage = ({ data }: { data: Int16Array }) => {
      if (stopped || muted || !session) {
        offset = 0;
        return;
      }
      for (const sample of data) {
        buffer[offset++] = sample;
        if (offset === buffer.length) {
          try {
            session.sendRealtimeInput({
              audio: {
                data: btoa(
                  String.fromCharCode(...new Uint8Array(buffer.buffer)),
                ),
                mimeType: "audio/pcm;rate=16000",
              },
            });
          } catch {
            end("Voice connection lost. Review what was captured.");
            return;
          }
          offset = 0;
          buffer = new Int16Array(1024);
        }
      }
    };
    input.createMediaStreamSource(stream).connect(node);
    node.connect(input.destination);
    phase("Listening");
  }
  function receive(m: LiveServerMessage) {
    if (stopped) return;
    if (m.setupComplete) {
      listening = true;
      ready();
    }
    const c = m.serverContent;
    if (!c) return;
    if (c.interrupted) {
      interrupt();
      phase("Listening");
    }
    if (c.inputTranscription?.text) caption("You", c.inputTranscription.text);
    if (c.outputTranscription?.text)
      caption("Aashray", c.outputTranscription.text);
    for (const part of c.modelTurn?.parts ?? []) {
      const audio = part.inlineData;
      if (
        !audio?.mimeType?.startsWith("audio/pcm") ||
        !audio.data ||
        c.interrupted
      )
        continue;
      const bytes = Uint8Array.from(atob(audio.data), (c) => c.charCodeAt(0));
      const pcm = new Int16Array(bytes.buffer);
      const clip = output.createBuffer(1, pcm.length, 24000);
      clip.copyToChannel(
        Float32Array.from(pcm, (x) => x / 32768),
        0,
      );
      const source = output.createBufferSource();
      source.buffer = clip;
      source.connect(output.destination);
      queue.add(source);
      phase("Speaking");
      source.onended = () => {
        queue.delete(source);
        if (!stopped && !queue.size) phase("Listening");
      };
      const start = Math.max(output.currentTime + 0.015, next);
      source.start(start);
      next = start + clip.duration;
    }
  }
  async function start() {
    try {
      phase("Waiting for microphone");
      const capture = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (stopped) {
        capture.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = capture;
      stream.getAudioTracks()[0].onended = () =>
        end("Microphone disconnected.");
      phase("Connecting");
      const [{ GoogleGenAI }, auth] = await Promise.all([
        import("@google/genai"),
        api<{ model: string; token: string }>(
          "voice/live",
          {},
          "POST",
          abort.signal,
        ),
        input.audioWorklet.addModule("/microphone.js"),
        input.resume(),
        output.resume(),
      ]);
      if (stopped) return;
      const ai = new GoogleGenAI({
        apiKey: auth.token,
        httpOptions: { apiVersion: "v1alpha" },
      });
      session = await ai.live.connect({
        model: auth.model,
        callbacks: {
          onmessage: receive,
          onerror: () =>
            end(
              "Gemini Live could not connect. Retry or switch to turn-based reporting.",
            ),
          onclose: () =>
            end("Voice connection closed. Review what was captured."),
        },
      });
      if (stopped) session.close();
      else ready();
    } catch (e) {
      end(
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "Allow microphone access to use Live."
          : "Cannot start Live. Check your microphone and connection, or switch to turn-based reporting.",
      );
    }
  }
  void start();
  return {
    close: () => end(),
    mute: (v) => {
      muted = v;
      stream?.getAudioTracks().forEach((t) => (t.enabled = !v));
      if (v) session?.sendRealtimeInput({ audioStreamEnd: true });
    },
  };
}

export default function LiveVoice({
  user,
  autoStart = false,
  map,
  onSaved,
  onTranscript,
}: {
  user: string;
  autoStart?: boolean;
  map?: Assistance;
  onSaved?: () => void;
  onTranscript?: (text: string) => void;
}) {
  const [fallback, switchMode] = useState(false),
    [state, phase] = useState("Ready"),
    [muted, mute] = useState(false),
    [turns, set] = useState<Turn[]>([]),
    [error, warn] = useState(""),
    [draft, review] = useState<string>();
  const control = useRef<Controls | null>(null);
  const active = state !== "Ready";
  function start() {
    if (control.current) return;
    warn("");
    mute(false);
    review(undefined);
    try {
      control.current = conversation(
        phase,
        (speaker, text) =>
          set((prev) => {
            const last = prev.at(-1);
            return last?.speaker === speaker
              ? [...prev.slice(0, -1), { speaker, text: last.text + text }]
              : [...prev, { speaker, text }];
          }),
        (message) => {
          control.current = null;
          phase("Ready");
          warn(message ?? "");
        },
      );
    } catch {
      warn("Live voice requires a supported browser with microphone access.");
    }
  }
  useEffect(() => {
    const timer = autoStart ? setTimeout(start, 0) : undefined;
    const stop = () => control.current?.close();
    window.addEventListener("pagehide", stop);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [autoStart]);
  if (fallback)
    return (
      <>
        <Button variant="outline" onClick={() => switchMode(false)}>
          Use Gemini Live
        </Button>
        <Voice user={user} map={map} onSaved={onSaved} />
      </>
    );
  const transcript = turns
    .filter((t) => t.speaker === "You")
    .map((t) => t.text.trim())
    .join("\n");
  return (
    <>
      <section hidden={!!draft} className="panel stack live-panel">
        <div className="between">
          <h3>Gemini Live</h3>
          <b role="status">{muted && active ? "Mic muted" : state}</b>
        </div>
        <div
          className="live-stage"
          data-active={state === "Listening" || state === "Speaking"}
        >
          {state === "Speaking" ? <Volume2 /> : <Radio />}
          <h3>
            {state === "Listening"
              ? "Tell me what happened"
              : state === "Speaking"
                ? "Aashray is speaking"
                : "Start a voice report"}
          </h3>
          <p>हिंदी, English or Hinglish · You can interrupt at any time.</p>
        </div>
        <small>
          During Live, audio goes to Google. Review your words before
          submitting. This assistant cannot dispatch responders.
        </small>
        <div className="actions">
          {!active ? (
            <Button variant="destructive" size="lg" onClick={start}>
              <Mic />
              {turns.length ? "Reconnect" : "Start Gemini Live"}
            </Button>
          ) : (
            <>
              <Button
                variant="destructive"
                onClick={() => control.current?.close()}
              >
                <PhoneOff />
                End conversation
              </Button>
              <Button
                disabled={state !== "Listening" && state !== "Speaking"}
                variant="outline"
                onClick={() => {
                  control.current?.mute(!muted);
                  mute(!muted);
                }}
              >
                {muted ? <Mic /> : <MicOff />}
                {muted ? "Unmute microphone" : "Mute microphone"}
              </Button>
            </>
          )}
          {!active && !onTranscript && (
            <Button variant="outline" onClick={() => switchMode(true)}>
              Use turn-based voice
            </Button>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        {turns.map((t, i) => (
          <div className="record" key={i}>
            <b>{t.speaker}</b>
            <p lang={/[\u0900-\u097F]/.test(t.text) ? "hi" : "en"}>{t.text}</p>
          </div>
        ))}
        {!active && turns.length > 0 && (
          <div className="actions">
            <Button
              disabled={!transcript}
              onClick={() =>
                onTranscript ? onTranscript(transcript) : review(transcript)
              }
            >
              Review report draft
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                set([]);
                review(undefined);
              }}
            >
              Clear transcript
            </Button>
          </div>
        )}
      </section>
      {draft && (
        <>
          <Button variant="outline" onClick={() => review(undefined)}>
            Back to transcript
          </Button>
          <Report
            key={draft}
            user={user}
            map={map}
            initial={draft}
            submitted={() => {
              onSaved?.();
              set([]);
              review(undefined);
            }}
          />
        </>
      )}
    </>
  );
}
