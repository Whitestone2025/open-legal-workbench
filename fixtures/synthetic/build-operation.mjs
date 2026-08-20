import operation from "./operation.json" with { type: "json" };
import agreement from "./documents/professional-services-agreement.json" with { type: "json" };
import statement from "./documents/statement-of-work.json" with { type: "json" };

export function buildSyntheticOperation() {
  const scope = operation.scope;
  return {
    scope,
    firm: { firmId: scope.firmId, displayName: "Example Legal Practice", storageMode: "local" },
    client: { firmId: scope.firmId, clientId: scope.clientId, displayName: "Example Client Company" },
    conflict: operation.conflict,
    engagement: operation.engagement,
    matter: { ...scope, title: "Synthetic Professional Services Matter" },
    original: { bytes: Buffer.from("Synthetic client instructions. No real legal facts."), mediaType: "text/plain", sourceName: "synthetic-instructions.txt", observedAt: "2031-02-03T10:00:00.000Z" },
    intake: { extractedFacts: [{ factId: "fact_demo001", text: "A synthetic document package was requested.", source: "synthetic-instructions.txt" }], missing: ["Real jurisdiction", "Real party identity", "Qualified-lawyer instructions"] },
    research: { status: "cannot_assess", question: "Which substantive law applies?", propositions: [], authorities: [], reason: "XX-DEMO is synthetic and no legal authority may be inferred." },
    documents: [agreement, statement],
    consistencyKeys: ["providerName", "clientName", "effectiveDate", "currency", "fixedFee"],
    review: { status: "review-complete", findings: [], limitations: ["Synthetic jurisdiction", "No substantive legal approval"] },
    delivery: { channel: "email-draft", recipient: "client@example.invalid", packageName: "Synthetic professional services package" },
    actors: operation.actors
  };
}
