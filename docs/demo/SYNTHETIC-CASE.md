# Synthetic professional-services case

This demo proves the operating path without using real law, clients, credentials or external systems. It uses Example Legal Practice, Example Client Company, jurisdiction `XX-DEMO` and `example.invalid`.

```sh
node scripts/demo-synthetic-case.mjs --workspace ./demo-workspace
```

Expected result:

- 11 ordered stages;
- conflict and engagement decisions already marked as synthetic qualified-human fixtures;
- one immutable instruction original and derived intake;
- research status `cannot_assess` because the jurisdiction is fictional;
- agreement and statement of work with package consistency;
- drafter and reviewer separated;
- HTML, DOCX, PDF and render manifest for both documents;
- 25 artifact versions, 11 notes/events/receipts and three approval records;
- terminal state `awaiting-professional-approval`;
- replay adds zero artifacts and receipts;
- `externalEffects=0`, `safeToDeliver=false`.

Open the generated operation directory and inspect state, receipts and the rendered files. The demo is not a legal template and must never be delivered to a real client.
