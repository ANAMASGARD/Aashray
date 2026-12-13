class Microphone extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (channel) {
      const pcm = Int16Array.from(
        channel,
        (x) => Math.min(1, Math.max(-1, x)) * 32767,
      );
      this.port.postMessage(pcm, [pcm.buffer]);
    }
    return true;
  }
}
registerProcessor("microphone", Microphone);
