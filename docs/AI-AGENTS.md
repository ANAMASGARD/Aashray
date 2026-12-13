# How Aashray uses Gemini

**Conversation** · [Gemini Live](VOICE-SETUP.md) handles direct two-way speech. It has no case tools, database permissions or external actions. The user reviews the transcript before intake. The alternative HTTP voice conversation uses the intake role with a dialogue schema. Telegram audio can be transcribed by Gnani before Gemini extraction.

**After confirmation** · The server writes one report plus a durable outbox job. A workflow orchestrates four roles. Gemini supplies proposed structured data, PostgreSQL holds the history and deterministic code makes access, sharing and state-transition decisions.

Set `GOOGLE_API_KEY` from [Google AI Studio](https://aistudio.google.com/apikey). The default models are `gemini-3.8-live` for speech-to-speech conversation, `gemini-3.5-flash-lite` for reasoning and turn-based voice, and `gemini-embedding-2` for retrieval. Check [model access](https://ai.google.dev/gemini-api/docs/models) and quotas for your account before a demo. The integration uses the Gemini Developer API. Keep Vertex AI disabled.

Four [ADK TypeScript](https://github.com/google/adk-js) LlmAgents run through Runner with different prompts and Zod output contracts. The backend supplies bounded evidence and read-only tools.

| Agent | Inputs and tools | Result |
| --- | --- | --- |
| Intake | Text, image, PDF and audio parts, supplied location and time | Claims, language, observations, missing facts, hazards and draft. Voice turns use a shorter conversational schema |
| Triage | Intake, reporter category and official guidance lookup | Urgency, category, uncertainty and attention flag |
| Correlation | Nearby candidates, evidence hashes and candidate inspection | Proposed attach, create, link or review with reason |
| Response | Linked claims, official knowledge, verified resources and current summary | English and Hindi draft summaries, reviewer note and proposed actions |

The application limits model calls per turn, parses responses with Zod and retries malformed output once at the invocation layer. Workflow steps may also retry. The database retains model, version, timestamps and evidence IDs. Persisted voice events exclude binary parts. The authenticated session key combines app, owner and session ID.

A model never gets authority to submit a report, write SQL, verify claims, control external delivery or authorize dispatch. Coordinates come from user input. Published safety guidance comes from reviewed documents. AI interpretations are presented as unverified. System instructions and narrow tools reduce prompt-injection exposure. Human review is still necessary.

Missing Gemini credentials route reports to manual review without fabricated AI output. Errors after a configured provider fails are visible under AI workflows. Review the original report even when analysis failed. After correcting settings, retry failed reports and check the incident link and classification manually.
