# Synthetic professional-services case

This demo proves the operating path without using real law, clients, credentials or external systems. It uses Example Legal Practice, Example Client Company, jurisdiction `XX-DEMO` and `example.invalid`.

```sh
node scripts/demo-synthetic-case.mjs --workspace ./demo-workspace
```

To exercise the same lifecycle through the public lawyer surface, first install
and initialize a temporary profile, then run:

```sh
scripts/olw create-client --root <isolated-root> \
  --file fixtures/synthetic/operator/client.json --actor-id lawyer-owner
scripts/olw open-matter --root <isolated-root> \
  --file fixtures/synthetic/operator/matter.json --actor-id lawyer-owner
scripts/olw ingest-source --root <isolated-root> \
  --scope-file fixtures/synthetic/operator/scope.json \
  --file fixtures/synthetic/operator/source.txt --media-type text/plain \
  --source-name synthetic-instructions.txt \
  --observed-at 2031-02-03T10:00:00.000Z --actor-id intake-specialist
scripts/olw run-package --root <isolated-root> \
  --file fixtures/synthetic/operator/run-package.json --actor-id lawyer-owner
scripts/olw run-status --root <isolated-root> \
  --scope-file fixtures/synthetic/operator/scope.json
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
