# Security and safety

This is a hackathon prototype. Do not rely on it for real dispatch. Use synthetic data for demonstrations. For emergencies in India see the [official national service](https://www.mha.gov.in/emergency-response-support-system-erss).

## Trust boundaries

- [Clerk](https://clerk.com/docs) authenticates requests. The database and server administrator allowlist authorize actions. Every signed-in user starts as a reporter. Only trusted server configuration or trusted direct role administration can grant admin. Never derive authorization from public metadata, a route prefix alone or a form.
- A reporter can see only their own originals, their own transcript, associated incident status and official advice. Shared summaries, linked claims, staff notes and other reporters' media are restricted. An administrator can inspect all linked evidence. Admin exports contain sensitive data. The copy button shares a limited status summary.
- Webhooks stay public to senders. Clerk verifies the original signature. Telegram uses a constant-time secret check and explicit chat allowlist. Input, upload and voice limits are applied by user or sender in PostgreSQL. These do not replace abuse monitoring, edge limits or human moderation.
- Messages, files and model results are untrusted. The agents cannot authorize actions. Only selected category, location and time information reaches retrieval. Provider processing may involve third parties. Obtain appropriate consent before enabling it.
- Keep evidence private. Each browser upload uses a separate authenticated binary request under 4 MB. Five files are allowed per report. Signatures, MIME consistency and size are checked, originals are hashed and stored under random identifiers. Authorized downloads are attachments with no-store headers. No public derivatives are produced. Original metadata may include identifying details. Signature checks do not replace malware scanning. Add scanning and content sanitization before handling real evidence.
- Admin Telegram delivery uses generic status labels only. Acknowledgement and approval are internal actions. Only a human may decide to contact actual emergency services outside this system.

## Retention

Clerk deletion removes the profile, roles, receipts, private notifications, sessions and messages. Owner and actor references on operational records become null. The immutable deleted-user ID prevents future replays. Web submission keys are hashed. Telegram sender fingerprints, chat and message references are operational identifiers and still require protection.

Daily maintenance deletes orphan uploads after one day, evidence after 30 days in batches of 50, idle conversations after 30 days, old Telegram deduplication entries after 30 days and old rate counters after one hour. Cleanup needs a valid cron secret and Blob access. Run additional passes for a backlog. Reports, incident text, AI analyses, audit log, workflow records and notification history are retained for ongoing review until an authorized operator redacts or removes them. Detached text may still identify someone. Profile deletion is not full erasure of incident content. Define a jurisdiction-specific retention period, review workflow log retention and provide redaction and deletion procedures before real use.

## Sharing, follow-ups and low bandwidth

Read [the packet threat model](SHARING.md) before enabling sharing. Public readers see only pre-approved snapshots. Review visibility follows the current report link, including after a merge or split. Staff-only decisions, comments and relationship targets do not appear in citizen dossiers. Telegram groups are visible to participants. Group prompts use predefined questions and replies are matched to the outgoing prompt, original sender and allowlisted chat.

IndexedDB saves an account-keyed text and location draft only on request. Device storage is not encrypted by Aashray. Delete local copies on shared devices. Inline report drafts and pins remain in component state until explicitly saved, submitted or discarded. Live transcripts stay in the current page until cleared or discarded. Do not capture production traces or browser storage in support requests.

## Operational limits

External delivery is at least once. A crash between Telegram accepting a message and the receipt commit can duplicate it. Review failed deliveries and inspect provider records before retrying. Search thresholds have no validated emergency meaning. Unverified reports may be critical. A cluster represents similar claims, never a confirmed danger boundary. Never infer safe passage from a route or availability from a directory listing.
