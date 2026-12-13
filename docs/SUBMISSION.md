# Aashray · LIFEBridge AI – From Crisis to Action

Start with the [public simulation](https://aashray-ai.vercel.app/demo). Verify the fictional flood, check the reporter's status and pause the simulated journey. The [demo page](../app/demo/page.tsx) keeps this state in the browser. For a full case with stored evidence, follow the [four-report walkthrough](DEMO-SCRIPT.md) using synthetic data. Neither exercise dispatches help.

## Before submitting

The Hack2skill Prompt War submission form supplied for this entry is the source for the limits, fields and six criteria below. It lists no numeric weights. No public rule page for this specific challenge was available to verify exceptions.

- [ ] Check the remaining attempts in the portal. The form allows at most two.
- [ ] Select **LIFEBridge AI – From Crisis to Action**. Open the public GitHub repository while signed out and verify that it has one branch.
- [ ] Keep the repository under 10 MB. Run [`npm run size`](../scripts/size.mjs) and check that both the prospective file tree and Git pack are below 10,000,000 bytes. [GitHub's reported size may differ](TESTING.md).
- [ ] Check that the [README](../README.md) identifies the emergency reporting vertical, explains the decision logic, gives instructions to run the app and states assumptions and limitations.
- [ ] Check the deployed link as described below. Supply the required **LinkedIn Post** URL and verify that a reviewer can open it.

## Deployment field

The portal asks for **Deployed Link - (Cloud run URL)**. This entry uses [Aashray on Vercel](https://aashray-ai.vercel.app). See the [live deployment checklist](DEPLOYMENT.md) and the [alternative Cloud Run procedure](CLOUD-RUN.md). Open the URL while signed out and check that both the map and the clearly labeled simulation are reachable.

## Reviewer checklist

| Criterion | What to check |
| --- | --- |
| Code Quality | Trace a confirmed report from the [input schema](../lib/domain.ts) through the [intake transaction](../server/intake.ts) to the [workflow](../workflows/response.ts). Check how a failed step resumes. |
| Security | Inspect the [access and sharing tests](../tests/trust.test.ts). A reporter cannot export another person's original, and a revoked link must stop working. |
| Efficiency | Inspect [candidate retrieval](../server/search.ts). Distance and time narrow the search before the query returns up to 12 candidates. Use the [evaluation guide](EVALUATION.md) to distinguish local replay timings from live provider latency. |
| Testing | Follow the [isolated test setup](TESTING.md) and run `npm run test:isolated`. Check [concurrent submissions and retries](../tests/db.test.ts) and the [browser flow](../tests/site.spec.ts). External services use fixtures in this run. |
| Accessibility | Repeat the [mobile navigation check](../tests/site.spec.ts) at 375 px. Use only the keyboard to open and dismiss the sidebar, verify the fictional flood and pause the journey. Check visible focus and readable status changes. |
| Problem Statement Alignment | Run [`npm run demo:case`](DEMO-SCRIPT.md). Check that a repeated photo is identified, a nearby accident stays separate and a human reviews the evidence before preparing a bilingual handoff. |
