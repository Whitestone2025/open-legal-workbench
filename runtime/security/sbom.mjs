import project from "../../package.json" with { type: "json" };
import gog from "../../integrations/google-workspace/gogcli-release.json" with { type: "json" };
import nemoclaw from "../../integrations/nemoclaw/nemoclaw-source.json" with { type: "json" };

export function buildSbom() {
  return {
    bomFormat: "CycloneDX",
    specVersion: "1.6",
    serialNumber: "urn:uuid:00000000-0000-4000-8000-000000000001",
    version: 1,
    metadata: { component: { type: "application", "bom-ref": `pkg:npm/${project.name}@${project.version}`, name: project.name, version: project.version, licenses: [{ license: { id: "Apache-2.0" } }] } },
    components: [
      { type: "framework", "bom-ref": "pkg:generic/hermes-agent@0.20.0", name: "Hermes Agent", version: "0.20.0", licenses: [{ license: { id: "MIT" } }], properties: [{ name: "olw:relationship", value: "external-not-vendored" }, { name: "olw:version-policy", value: ">=0.20.0" }] },
      { type: "application", "bom-ref": `pkg:github/openclaw/gogcli@${gog.version}`, name: "gogcli", version: gog.version, licenses: [{ license: { id: "MIT" } }], hashes: Object.values(gog.releaseAssets).map((asset) => ({ alg: "SHA-256", content: asset.sha256 })), properties: [{ name: "olw:relationship", value: "optional-external-not-vendored" }, { name: "olw:commit", value: gog.tagCommit }] },
      { type: "framework", "bom-ref": `pkg:github/NVIDIA/NemoClaw@${nemoclaw.version}`, name: "NVIDIA NemoClaw", version: nemoclaw.version, licenses: [{ license: { id: nemoclaw.license } }], properties: [{ name: "olw:relationship", value: nemoclaw.relationship }, { name: "olw:commit", value: nemoclaw.commit }, { name: "olw:maturity", value: nemoclaw.maturity }, { name: "olw:automatic-install", value: String(nemoclaw.automaticInstall) }] },
      { type: "application", "bom-ref": "pkg:generic/libreoffice@runtime", name: "LibreOffice", version: "runtime", properties: [{ name: "olw:relationship", value: "system-pdf-backend" }] },
      { type: "application", "bom-ref": "pkg:generic/poppler@runtime", name: "Poppler", version: "runtime", properties: [{ name: "olw:relationship", value: "system-visual-qa-backend" }] },
      { type: "platform", "bom-ref": "pkg:generic/node@22", name: "Node.js", version: ">=22", properties: [{ name: "olw:relationship", value: "runtime" }] }
    ],
    dependencies: [{ ref: `pkg:npm/${project.name}@${project.version}`, dependsOn: ["pkg:generic/hermes-agent@0.20.0", `pkg:github/openclaw/gogcli@${gog.version}`, `pkg:github/NVIDIA/NemoClaw@${nemoclaw.version}`, "pkg:generic/libreoffice@runtime", "pkg:generic/poppler@runtime", "pkg:generic/node@22"] }]
  };
}
