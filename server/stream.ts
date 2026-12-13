import { Prisma } from "gnani-adk";
import { need, Fault } from "./config";
export async function streamingTranscript(request: Request) {
  if (!request.body) throw new Fault(400, "Missing microphone input.");
  const timeout = AbortSignal.any([request.signal, AbortSignal.timeout(45000)]);
  const session = await new Prisma({ apiKey: need("GNANI_API_KEY") }).connect({
    model: "prisma-v3.0",
    sampleRate: 16000,
    options: { language_code: "indic-auto", format: "codemix" },
    abortSignal: timeout,
  });
  const reader = request.body.getReader(),
    events = session.events.getReader();
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 960000)
        throw new Fault(413, "Voice turns are limited to 30 seconds.");
      await session.sendAudio(value);
    }
    await session.commit();
    const finals: string[] = [];
    // Wait briefly for additional finalized segments after the first.
    for (;;) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const event = await Promise.race([
        events.read(),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), finals.length ? 1200 : 10000);
        }),
      ]).finally(() => clearTimeout(timer));
      if (!event || event.done) break;
      const e = event.value;
      if (e.type === "error")
        throw new Fault(502, "Gnani streaming failed. Use turn recording.");
      if (e.type === "transcript" && e.is_final && e.text.trim())
        finals.push(e.text);
    }
    if (!finals.length)
      throw new Fault(
        422,
        "No final transcript. Use turn recording or type below.",
      );
    return { text: finals.join(" ") };
  } finally {
    session.close();
    await reader.cancel().catch(() => {});
  }
}
