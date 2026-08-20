import { assertControl } from "./errors.mjs";
import { exactScope } from "./scope.mjs";

export class ContextResolver {
  constructor(store) {
    this.store = store;
  }

  resolve(input) {
    const scope = exactScope(input);
    const firm = this.store.findFirm(scope.firmId);
    const client = this.store.findClient(scope.clientId);
    const matter = this.store.findMatter(scope.matterId);
    const run = this.store.findRun(scope.runId);
    assertControl(client.firmId === firm.firmId, "SCOPE_RELATION_MISMATCH", "client does not belong to firm");
    assertControl(matter.firmId === firm.firmId && matter.clientId === client.clientId, "SCOPE_RELATION_MISMATCH", "matter does not belong to firm and client");
    assertControl(run.firmId === firm.firmId && run.clientId === client.clientId && run.matterId === matter.matterId, "SCOPE_RELATION_MISMATCH", "run does not belong to exact matter scope");
    return Object.freeze({ scope, firm, client, matter, run });
  }
}
