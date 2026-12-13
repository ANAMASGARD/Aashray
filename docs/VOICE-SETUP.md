# Voice setup

## Gemini Live

The default experience uses [Google Live](https://ai.google.dev/gemini-api/docs/live) in the reporting panel beside the globe. **Start voice report** opens the conversation in place. The standalone voice page also remains available from the sidebar. Use HTTPS or localhost and allow microphone access. Only `GOOGLE_API_KEY` is required for Live. `GEMINI_LIVE_MODEL` defaults to `gemini-3.8-live`. An optional override must support native speech and ephemeral authorization.

`POST /api/voice/live` checks Clerk identity and rate limits. The server issues a [single-use, model-constrained token](https://ai.google.dev/gemini-api/docs/ephemeral-tokens). The browser must connect within one minute. The credential expires after ten minutes. Local capture stops at nine minutes. Do not log network traces containing tokens.

The microphone worklet feeds 16 kHz mono PCM directly into the Google session. The browser schedules 24 kHz replies, clears queued sound on interruption and renders separate speaker transcripts. Mute suspends microphone transmission. End closes the microphone, connection and playback. Reconnect starts a new Google conversation. The local transcript remains until cleared or the page is discarded. Only the user's transcribed words prefill the editable report. Check critical details manually. Neither the Live session nor its audio can create a report or dispatch anyone.

**Browser check** · Two synthetic spoken turns in one Chromium session switched from English to Hindi. Both produced transcribed input, transcribed responses and scheduled PCM playback. A separate robotic speech fixture did not trigger a reply. Physical microphone performance, noisy environments and interruption timing require device testing.

## Optional turn-based mode

Install from the single npm lockfile. [gnani-adk](https://github.com/ANAMASGARD/gnani-adk-js/blob/main/docs/guide.md) 0.1.2 accepts Google ADK 2.5.0 or 2.6.0. Aashray pins 2.6.0. Provide both a Gnani key and a Gemini developer key. Use `prisma-v3.0`, `timbre-v3.0` and a supported voice such as `Arko`. Set the recognition language to `indic-auto`, `hi-IN` or `en-IN`. The streaming option uses automatic mixed-language detection. Gemini handles reasoning. No Evon or combined GnaniVoice path is used.

Open the voice dashboard over HTTPS or localhost, grant microphone permission, tap to start and tap to finish. A recorded turn stops after 28 seconds. The browser converts captured audio to mono 16 kHz WAV. Check the final transcript before sending. Type instead if microphone access or Gnani is unavailable. The assistant asks for missing details. Review the draft and choose **Confirm and submit report** to enter the incident pipeline.

The optional microphone mode uses AudioWorklet, an HTTP streaming upload and a server-side Prisma connection, ending each turn with commit. The browser receives finalized text after the upload. Proxy buffering and browser support vary. No continuous WebSocket server is required. [Vercel supports WebSockets](https://vercel.com/changelog/websocket-support-is-now-generally-available) within function limits. This implementation keeps short HTTP turns for the existing App Router deployment. [Function limits](https://vercel.com/docs/functions/limitations) still apply.

Timbre streams mono PCM at 16 kHz for Web Audio playback. Stop interrupts requests and playback. Mute keeps the text conversation. Browser autoplay policy may require interaction. New session starts a fresh conversation. The previous session stays private until cleanup. Test Hindi, English, Hinglish, interruption and reconnect with the actual provider before a live demonstration.
