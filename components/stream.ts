export async function streamMic(
  stream: MediaStream,
  signal: AbortSignal,
  ready: (end: () => void) => void,
) {
  const context = new AudioContext({ sampleRate: 16000 });
  try {
    await context.audioWorklet.addModule("/microphone.js");
    const node = new AudioWorkletNode(context, "microphone");
    const source = context.createMediaStreamSource(stream);
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        node.port.onmessage = (e) =>
          controller.enqueue(new Uint8Array(e.data.buffer));
        source.connect(node);
        node.connect(context.destination);
        let stopped = false;
        ready(() => {
          if (stopped) return;
          stopped = true;
          node.port.onmessage = null;
          source.disconnect();
          node.disconnect();
          stream.getTracks().forEach((t) => t.stop());
          controller.close();
        });
      },
    });
    const init: RequestInit & { duplex: string } = {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body,
      duplex: "half",
      signal,
    };
    const result = await fetch("/api/voice/stream", init);
    const data = await result.json();
    if (!result.ok) throw Error(data.error);
    return String(data.text);
  } finally {
    stream.getTracks().forEach((t) => t.stop());
    await context.close();
  }
}
