import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import test from "node:test";
import manifest from "../packs/synthetic-suite/firm/manifest.json" with { type: "json" };
import { hashCanonical } from "../runtime/core/canonical-json.mjs";
import { packSignatureRequirement, verifyPackSignature } from "../runtime/security/pack-signature.mjs";
import { buildSbom } from "../runtime/security/sbom.mjs";

test("external/public packs require a trusted Ed25519 signature bound to exact manifest", () => {
  const publicManifest = { ...manifest, usageMode: "public", license: { ...manifest.license, spdx: "Apache-2.0", redistributionAllowed: true, rightsBasis: "open-license" } };
  assert.equal(packSignatureRequirement({ usageMode: "public", distributionChannel: "community" }).required, true);
  assert.throws(() => verifyPackSignature({ manifest: publicManifest, envelope: null, trustedKeys: {}, distributionChannel: "community" }), { code: "PACK_SIGNATURE_REQUIRED" });
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const manifestDigest = hashCanonical(publicManifest);
  const envelope = { schemaVersion: "1.0", algorithm: "Ed25519", keyId: "fixture-signer", manifestDigest, signature: sign(null, Buffer.from(manifestDigest), privateKey).toString("base64") };
  const verified = verifyPackSignature({ manifest: publicManifest, envelope, trustedKeys: { "fixture-signer": publicKey.export({ type: "spki", format: "pem" }).toString() }, distributionChannel: "community" });
  assert.equal(verified.verified, true);
  assert.throws(() => verifyPackSignature({ manifest: { ...publicManifest, name: "Tampered" }, envelope, trustedKeys: { "fixture-signer": publicKey.export({ type: "spki", format: "pem" }).toString() }, distributionChannel: "community" }), { code: "PACK_SIGNATURE_DIGEST_MISMATCH" });
});

test("unsigned packs are limited to private local-owner intake plus human activation", () => {
  const result = verifyPackSignature({ manifest, envelope: null, trustedKeys: {}, distributionChannel: "local-owner" });
  assert.equal(result.unsignedLocalOwner, true);
  assert.equal(packSignatureRequirement({ usageMode: "private", distributionChannel: "registry" }).required, true);
});

test("SBOM is deterministic and declares every external runtime boundary", () => {
  const first = buildSbom();
  assert.deepEqual(buildSbom(), first);
  assert.equal(first.bomFormat, "CycloneDX");
  assert.deepEqual(first.components.map((item) => item.name).sort(), ["Hermes Agent", "LibreOffice", "NVIDIA NemoClaw", "Node.js", "Poppler", "gogcli"]);
});
