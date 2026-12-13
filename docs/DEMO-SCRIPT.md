# Demonstration

## No-login walkthrough

Open [the simulation](https://aashray-ai.vercel.app/demo). Read the two accounts, include the forwarded copy and compare counts. Expand **Clarification and next steps**, read the answer, verify the fictional case and observe the status change. Play, pause and reset the route. Use the browser’s keyboard focus to repeat the controls. This scripted view calls neither a model nor a responder.

## Repeatable four-submission case

Use a Linux workstation with Node 24+, Docker, npm and network access to install the test database packages. Close any existing fixture server on 3101. Run from the repository root.

```sh
npm ci
npx playwright install chromium
npm run demo:case
```

Use `npm run demo:case -- --headed` to watch the browser. For optional satellite tiles, pass just a restricted browser token as `TEST_MAPBOX_TOKEN`. The run starts a temporary PostgreSQL database, copies application sources to a temporary directory and uses local synthetic identities, media, speech, Telegram transport and model responses. It exercises application routes, SQL, the Workflow runtime and the browser. Nothing is submitted to Neon, an emergency service or a real reporting group. The setup needs GNU cp and sufficient disk for the dependencies. The copied app and automatically provisioned database are discarded on exit.

1. A Hindi Telegram caption and test image represent a flood at a school. A second update supplies the pin. Replaying the first update must not create another original.
2. A separate browser user reviews and submits a synthetic Hinglish voice turn for that pin. This fixture tests the alternative voice pathway without Google credentials.
3. Another Telegram sender forwards the same image. Check three originals, three account identities, two possible sources, one unique file and one repeated file. Independence remains unknown.
4. A web report of a road accident stays separate at the same location. The optional Mapbox run checks the two categories through the incident filters.
5. A reviewer verifies the flood and asks a question. The reporter replies. The new submission attaches to the same case and completes reassessment. It is a follow-up, separate from the four originals.
6. Preview the restricted bilingual packet, grant consent, download the PDF, open the bearer link in a separate context and revoke it. The test checks that reopening the link fails. Prepare and record a practice handoff. No dispatch occurs.
7. Use `npm run test:isolated` for additional checks covering corrections, evidence access, Telegram replies, expiry, ownership and all later handoff states. See [readiness limits](IMPLEMENTATION.md).

## Without credentials

Open `/about`. Use the map arrows or category markers to inspect the fictional reports. Select **Explore demo**. Review the two simulated flood reports and the separate road accident. Verify the flood, inspect the updated reporter label and play, pause and reset the simulated journey. Reload to reset everything. This screen never saves reports.

## Controlled end-to-end walkthrough

Use only a private sandbox bot, synthetic data, a test database and consented test accounts. Complete [setup](ENVIRONMENT.md), migration and service checks first.

1. Sign in as an allowlisted admin and open AI workflows, then the live map. In another browser sign in as an ordinary reporter. Confirm the admin area is inaccessible.
2. Send a fictional flood photo and caption in the sandbox chat, followed by a pin. Check the original, preliminary urgency, evidence, uncertainty and location. If needed, review the pending location queue.
3. Record a short Hindi or English report of the same fictional flood. Check the final transcript, answer a follow-up and reload to show conversation restoration. Review the draft and pick the same location before confirming.
4. Inspect the candidate decision and two originals. Model output can request human review. If appropriate, merge them and inspect the audit trail.
5. Submit a road accident at the same point. It should remain separate. Check heatmaps, zoom and category filters. Distinguish reported facts, AI interpretation, corroboration and manual verification.
6. Acknowledge an alert, correct a field and verify the incident. Watch the reporter status change. Copy the limited summary. Do not share private JSON.
7. Choose a simulated origin and calculate a route. Play and pause the vehicle. Explain that no ambulance has been dispatched. Close with the official 112 link without calling it.
