import { Prisma, Timbre, voices } from "gnani-adk";
import { z } from "zod";
import { need, Fault } from "./config";
import { mimeOf } from "./media";
export async function transcribe(b: Buffer, signal?: AbortSignal) {
  const apiKey = need("GNANI_API_KEY"),
    type = mimeOf(b);
  if (!type.startsWith("audio/")) throw new Fault(415, "Audio required.");
  const result = await new Prisma({ apiKey }).transcribe(
    new Blob([new Uint8Array(b)], { type }),
    {
      model: z
        .literal("prisma-v3.0")
        .default("prisma-v3.0")
        .parse(process.env.GNANI_STT_MODEL),
      options: {
        language_code: z
          .enum(["indic-auto", "hi-IN", "en-IN"])
          .default("indic-auto")
          .parse(process.env.GNANI_STT_LANGUAGE),
      },
    },
    signal,
  );
  if (result.truncated || !result.text.trim())
    throw new Fault(422, "Use a clear recording under 30 seconds.");
  return { text: result.text, language: result.language };
}
export async function speak(
  text: string,
  language?: string,
  signal?: AbortSignal,
) {
  const tts = new Timbre({ apiKey: need("GNANI_API_KEY") });
  const stream = await tts.stream(
    text,
    {
      model: z
        .literal("timbre-v3.0")
        .default("timbre-v3.0")
        .parse(process.env.GNANI_TTS_MODEL),
      voice: z
        .enum(voices["timbre-v3.0"])
        .default("Arko")
        .parse(process.env.GNANI_TTS_VOICE),
      language: language || process.env.GNANI_TTS_LANGUAGE || "en-IN",
      outputFormat: "pcm",
      audio_config: { sample_rate: 16000, num_channels: 1 },
    },
    signal,
  );
  return new Response(stream, {
    headers: {
      "Content-Type": "application/octet-stream",
      "X-Sample-Rate": "16000",
      "Cache-Control": "no-store",
    },
  });
}
