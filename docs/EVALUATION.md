# Reproducible evaluation

Run `npm ci` and `npm run eval` on Linux with Docker running. The command starts a temporary pgvector PostgreSQL 17 container on IPv4 loopback, installs PostGIS, applies migrations, runs [the scorer](../scripts/evaluate.ts) and stops that container. The default run needs network access for installation. An explicit `TEST_DATABASE_URL` can point to a disposable migrated or empty `aashray_test` database on 127.0.0.1 with a port. That alternative retains its test rows. Never point it at shared data.

## Measured replay on 13 December 2026

Ten fictional submissions represent five incidents. The set includes duplicate Telegram media, forwarded text, school flooding with a disputed blocked gate, a road accident at the same location, missing and inaccurate coordinates, critical low-evidence language and Hindi, Hinglish and English. Source classification also gets five small fixtures including an unidentified sender. Model outputs and embedding vectors are controlled fixtures. The service executes real intake, SQL retrieval, fusion, provenance and packet preview code. No external generation, transcription or delivery is timed.

| Measure | Result | Interpretation |
| --- | ---: | --- |
| Median / p95 | 31 / 108 ms | Local wall time per submission through redacted preview, median of middle pair and nearest-rank p95 |
| Required-field presence | 50/50 | Category, urgency, original language, first claim and summary in supplied fixtures |
| Unsupported claim strings | 1/11 | One deliberately injected non-verbatim claim detected by a substring check |
| Pairwise cluster precision / recall | 11/11 and 11/11 | Compare all 45 pairs with scenario IDs |
| False merges | 0/34 | Pairs from different incidents |
| Potential-source precision | 2/2 | Two expected distinct candidates in a five-source fixture |
| Urgent false negatives | 0/7 | High or critical fixture urgency or a preliminary keyword alert |
| Provenance coverage | 100% | Captured rows with source, report, claim ID and submission time |
| Scripted corrections | 1/10 | One deliberately applied human correction |
| Default redaction | 10/10 | Raw statement, internal identifiers and precise latitude absent |

A baseline that gives every report its own summary has zero recall on the eleven positive pairs. Precision is undefined because it proposes no pairs. Results from a small deterministic replay do not measure Gemini accuracy, independent witness credibility, production latency or the frequency of human corrections. The string check cannot validate paraphrases or translation quality.

## Separate checks

- `npm run test:isolated` checks permissions, immutable corrections, stale resources, conflicting accounts, concurrency, retry handling, clarification ownership, reassessment, link consent, access after expiry and revocation, and evidence-scoped handoff.
- [Testing](TESTING.md) documents the opt-in live Gemini exercise. A fresh run completed all four real model stages on a fictional bilingual Telegram update with a fake delivery transport. No actual emergency chat was used.
- [Voice](VOICE-SETUP.md) describes the two-language Gemini Live speech smoke test. It is separate from the fixture replay.
