# Evidence and incident fusion

A municipal desk can receive a Telegram photo, a voice report and a forwarded copy before anyone has checked the location. Aashray puts those accounts beside each other with a record of what was grouped, what conflicts and what has actually been reviewed. The intended users include community organizations, emergency desks, campus staff and district teams. The application has no institutional authorization to dispatch responders.

## Evidence ledger

Migration [0002](../drizzle/0002_trust.sql) adds seven tables and three PostgreSQL triggers. The triggers record the current source material at initial association, append later model outputs and capture location changes. The migration also imports already-linked submissions. For a review, start with the claim, expand its report and inspect the original media. An attachment link identifies the set of files submitted with a report. It cannot prove that any particular pixel establishes the claim.

| Record | Meaning |
| --- | --- |
| `reports` and `report_evidence` | Original submission, channel, owner or sender fingerprint, Telegram message reference, file ID, private path and SHA-256 |
| `report_analyses` | Versioned extraction, triage, correlation and response, with model and file references |
| `incident_claims` | Field, value, report, incident at capture, provenance type, model version, original timestamps, location accuracy and attachment manifest |
| `claim_reviews` | Append-only reviewer decisions with timestamp, rationale, correction and optional supporting or contradictory claim ID |
| `fusion_checks` | Decision made after rechecking the model proposal against current candidate signals |
| `incident_reports` | Current report membership after a merge or split |
| `incident_events` and `audit_logs` | Public-to-case status changes and restricted human decisions |

Unknown observation time stays unknown. The matching window can use receipt time as a proxy. An extracted statement is still a claim. AI observations, inferred risks and contradiction flags require review. A human correction preserves the original. Claim status, incident verification, urgency and response state are separate.

## Why reports matched

1. PostGIS and time windows retrieve nearby cases. [Search rules](MEMORY-AND-RAG.md) explain the limits, lexical scoring and 768-dimensional Gemini embeddings.
2. Gemini proposes attach, create, link or review. The server stores the proposal, reasoning and contradictory statements. The stored candidate comparison includes distance, time, category, lexical and vector signals, same identity, repeated text and matching file hashes.
3. A short transaction rechecks spatial and semantic eligibility. A concurrently created near-identical case may match during that check. A weak match, unreliable pin or different category cannot force an automatic merge. A related event does not imply causation.
4. Reviewers can record acceptance or rejection on the Fusion tab. Merge, separate and link operations explicitly change membership or relationships. Both sides retain audit records. The ledger follows current membership without rewriting its capture history. Reassess earlier summaries after regrouping.
5. A clarification is a separately authorized continuation. Bind the new report to its parent instead of letting the model move it to a different case.

## Counting evidence

The trust panel separates originals from follow-ups. It counts distinct accounts or hashed Telegram senders and unique file digests. Normalized repeated text, a repeated file, a declared forward or a duplicate flag all suppress another potential observation. An unidentified source or a follow-up cannot add another potential source. The count is a screening aid. Witness independence remains **unknown**. Cross-account control, edited images, stripped forwarding metadata and historical duplicates can defeat these checks. Perceptual hashing and forensic authentication are outside this implementation.

## Design references

The [ERSS overview](https://www.mha.gov.in/index.php/nirbhayaerss-section) informs handoff to India's 112 service. [SACHET](https://sachet.ndma.gov.in/), [Ushahidi](https://www.ushahidi.com/features), [Sahana](https://sahanafoundation.org/) and [humanitarian information management principles](https://knowledge.base.unocha.org/wiki/spaces/imtoolbox/pages/219807814/Principles%2Bof%2BHumanitarian%2BIM) provide context for alerts, collecting reports and human review. These are research references. No partnership, API integration or endorsement is implied.
