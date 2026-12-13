"use client";
import { useState, useRef, useEffect } from "react";
import { streamMic } from "./stream";
import { Mic, Square, VolumeX, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { api, request, useData } from "./client";
import { Report } from "./report";
import type { Assistance } from "./assistance";
import type { ReportForm } from "@/lib/domain";

export async function wav(file: Blob) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  try {
    const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
    if (decoded.duration > 30) throw Error("Keep recordings under 30 seconds.");
    const samples = decoded.getChannelData(0),
      data = new ArrayBuffer(44 + samples.length * 2),
      v = new DataView(data);
    const put = (i: number, s: string) =>
      [...s].forEach((c, j) => v.setUint8(i + j, c.charCodeAt(0)));
    put(0, "RIFF");
    v.setUint32(4, data.byteLength - 8, true);
    put(8, "WAVEfmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, ctx.sampleRate, true);
    v.setUint32(28, ctx.sampleRate * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    put(36, "data");
    v.setUint32(40, data.byteLength - 44, true);
    samples.forEach((s, i) =>
      v.setInt16(44 + 2 * i, Math.max(-1, Math.min(1, s)) * 32767, true),
    );
    return new Blob([data], { type: "audio/wav" });
  } finally {
    await ctx.close();
  }
}
type Turn = {
  speaker: string;
  text: string;
  draft?: string;
  category?: ReportForm["category"];
  language?: string;
};
export default function Voice({
  user,
  map,
  onSaved,
}: {
  user: string;
  map?: Assistance;
  onSaved?: () => void;
}) {
  const key = "aashray.voice." + user;
  const [session, setSession] = useState(
    () => localStorage.getItem(key) ?? crypto.randomUUID(),
  );
  useEffect(() => {
    localStorage.setItem(key, session);
  }, [key, session]);
  const transcript = useData<Turn[]>("voice/sessions/" + session);
  const [text, set] = useState(""),
    [busy, status] = useState(""),
    [mute, silence] = useState(false),
    [review, confirm] = useState(false),
    [error, fail] = useState("");
  const [streaming, toggle] = useState(false),
    finish = useRef<(() => void) | null>(null);
  const recorder = useRef<MediaRecorder | null>(null),
    audio = useRef<AudioContext | null>(null),
    abort = useRef<AbortController | null>(null),
    timer = useRef<number>(0);
  const turns = transcript.data ?? [],
    draft = turns.findLast((x) => x.draft);
  function stop() {
    clearTimeout(timer.current);
    finish.current = null;
    abort.current?.abort();
    if (recorder.current) {
      recorder.current.onstop = null;
      recorder.current.stream.getTracks().forEach((t) => t.stop());
      recorder.current = null;
    }
    if (audio.current) {
      void audio.current.close();
      audio.current = null;
    }
  }
  useEffect(() => () => stop(), []);
  function start(label: string) {
    stop();
    status(label);
    fail("");
    const c = new AbortController();
    abort.current = c;
    return c.signal;
  }
  async function listen(file: Blob) {
    const signal = start("Transcribing…");
    try {
      const recording = await wav(file);
      const result = await api<{ text: string }>(
        "voice/transcribe",
        recording,
        "POST",
        signal,
      );
      set(result.text);
    } catch (e) {
      if (!signal.aborted) fail(String(e));
    } finally {
      if (!signal.aborted) status("");
    }
  }
  async function mic() {
    const signal = start("Requesting microphone…");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (signal.aborted) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      if (streaming) {
        try {
          const result = await streamMic(stream, signal, (end) => {
            finish.current = () => {
              end();
              status("Transcribing…");
            };
            status("Recording");
            timer.current = window.setTimeout(() => finish.current?.(), 28000);
          });
          if (!signal.aborted) set(result);
        } catch (e) {
          if (!signal.aborted)
            fail(String(e) + ". Disable streaming for turn recording.");
        } finally {
          if (!signal.aborted) {
            clearTimeout(timer.current);
            status("");
            finish.current = null;
          }
        }
        return;
      }
      const r = new MediaRecorder(stream),
        chunks: Blob[] = [];
      recorder.current = r;
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        void listen(new Blob(chunks, { type: r.mimeType }));
      };
      r.start();
      status("Recording");
      timer.current = window.setTimeout(() => {
        if (r.state === "recording") r.stop();
      }, 28000);
    } catch {
      stop();
      status("");
      fail("Microphone unavailable. Check permission or type below.");
    }
  }
  async function send() {
    const signal = start("Preparing reply…");
    try {
      const result = await api<{ reply: string; language: string }>(
        "voice/respond",
        { session, text },
        "POST",
        signal,
      );
      set("");
      await transcript.refetch();
      if (!mute && !signal.aborted) {
        const preference = localStorage.getItem("language");
        const res = await request(
          "voice/synthesize",
          {
            text: result.reply,
            language:
              preference && preference !== "auto"
                ? preference
                : result.language,
          },
          "POST",
          signal,
        );
        if (!res.body || signal.aborted) return;
        const ctx = new AudioContext(),
          reader = res.body.getReader();
        audio.current = ctx;
        if (ctx.state === "suspended") {
          toast.info("Playback blocked. Read the reply above.");
          await reader.cancel();
          return;
        }
        let next = ctx.currentTime,
          carry = new Uint8Array(0);
        for (;;) {
          const { value, done } = await reader.read();
          if (done || signal.aborted) break;
          const bytes = new Uint8Array(carry.length + value.length);
          bytes.set(carry);
          bytes.set(value, carry.length);
          const samples = new Int16Array(
            bytes.buffer,
            0,
            Math.floor(bytes.length / 2),
          );
          carry = bytes.slice(samples.byteLength);
          if (!samples.length) continue;
          const chunk = ctx.createBuffer(1, samples.length, 16000);
          const channel = chunk.getChannelData(0);
          for (let i = 0; i < samples.length; i++)
            channel[i] = samples[i] / 32768;
          const source = ctx.createBufferSource();
          source.buffer = chunk;
          source.connect(ctx.destination);
          next = Math.max(next, ctx.currentTime + 0.015);
          source.start(next);
          next += chunk.duration;
        }
      }
    } catch (e) {
      if (!signal.aborted) {
        fail(String(e));
        void transcript.refetch();
      }
    } finally {
      if (!signal.aborted) status("");
    }
  }
  function reset() {
    stop();
    status("");
    setSession(crypto.randomUUID());
    set("");
    confirm(false);
    fail("");
  }
  return (
    <>
      <section className="panel stack">
        <div className="between">
          <h3>English · हिंदी · Hinglish</h3>
          <Button variant="outline" onClick={reset}>
            New session
          </Button>
        </div>
        <small>
          Tap to speak for up to 28 seconds. Check the transcript, then send it.
          Nothing is filed until you confirm.
        </small>
        <ol className="stack" aria-live="polite">
          {turns.map((t, i) => (
            <li key={i}>
              <small>{t.speaker}</small>
              {t.text}
            </li>
          ))}
        </ol>
        <Textarea
          aria-label="Voice transcript or typed message"
          value={text}
          onChange={(e) => set(e.target.value)}
          placeholder="Speak or type here…"
        />
        <div className="actions">
          <Button
            disabled={!!busy && busy !== "Recording"}
            onClick={() =>
              busy === "Recording"
                ? streaming
                  ? finish.current?.()
                  : recorder.current?.stop()
                : mic()
            }
          >
            <Mic />
            {busy === "Recording" ? "Finish recording" : "Tap to talk"}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              stop();
              status("");
            }}
          >
            <Square />
            Stop
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              if (audio.current) {
                void audio.current.close();
                audio.current = null;
                abort.current?.abort();
                status("");
              }
              silence(!mute);
            }}
          >
            {mute ? <VolumeX /> : <Volume2 />}
            {mute ? "Unmute" : "Mute"}
          </Button>
          <Button disabled={!!busy || !text.trim()} onClick={send}>
            Send
          </Button>
        </div>
        <label>
          <input
            type="checkbox"
            disabled={!!busy}
            checked={streaming}
            onChange={(e) => toggle(e.target.checked)}
          />{" "}
          Stream microphone to Prisma during a turn (requires streaming uploads)
        </label>
        <input
          aria-label="Transcribe recording"
          type="file"
          accept="audio/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f && f.size <= 4000000) void listen(f);
            else fail("Choose a recording under 4 MB.");
          }}
        />
        <small role="status">
          {busy || error || transcript.error?.message}
        </small>
        <Button
          variant="outline"
          disabled={!draft && !text.trim()}
          onClick={() => confirm(!review)}
        >
          Review report draft
        </Button>
      </section>
      {review && (
        <Report
          key={draft?.draft ?? text}
          initial={draft?.draft ?? text}
          category={draft?.category}
          user={user}
          map={map}
          submitted={() => {
            reset();
            onSaved?.();
          }}
        />
      )}
    </>
  );
}
