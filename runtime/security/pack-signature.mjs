import { verify } from "node:crypto";
import { hashCanonical, immutable } from "../core/canonical-json.mjs";
import { assertControl } from "../core/errors.mjs";

export function packSignatureRequirement({ usageMode, distributionChannel }) {
  assertControl(["public", "private"].includes(usageMode), "PACK_SIGNATURE_POLICY_INVALID", "usage mode is invalid");
  assertControl(["local-owner", "community", "registry"].includes(distributionChannel), "PACK_SIGNATURE_POLICY_INVALID", "distribution channel is invalid");
  return Object.freeze({ required: usageMode === "public" || distributionChannel !== "local-owner", unsignedAllowedWithHumanDecision: usageMode === "private" && distributionChannel === "local-owner" });
}

export function verifyPackSignature({ manifest, envelope, trustedKeys, distributionChannel }) {
  const requirement = packSignatureRequirement({ usageMode: manifest.usageMode, distributionChannel });
  if (!envelope) {
    assertControl(!requirement.required, "PACK_SIGNATURE_REQUIRED", "public, community and registry packs require a trusted signature");
    return immutable({ verified: false, unsignedLocalOwner: true, manifestDigest: hashCanonical(manifest) });
  }
  assertControl(envelope.schemaVersion === "1.0" && envelope.algorithm === "Ed25519", "PACK_SIGNATURE_INVALID", "only Ed25519 pack signatures are supported");
  assertControl(typeof envelope.keyId === "string" && /^[a-z0-9][a-z0-9._-]{2,63}$/.test(envelope.keyId), "PACK_SIGNATURE_INVALID", "signature keyId is invalid");
  const manifestDigest = hashCanonical(manifest);
  assertControl(envelope.manifestDigest === manifestDigest, "PACK_SIGNATURE_DIGEST_MISMATCH", "signature does not bind the exact manifest");
  const publicKey = trustedKeys?.[envelope.keyId];
  assertControl(typeof publicKey === "string" && publicKey.includes("PUBLIC KEY"), "PACK_SIGNER_UNTRUSTED", "pack signer is not trusted by this firm");
  let signature;
  try { signature = Buffer.from(envelope.signature, "base64"); } catch { assertControl(false, "PACK_SIGNATURE_INVALID", "signature is not base64"); }
  assertControl(signature.length === 64 && verify(null, Buffer.from(manifestDigest), publicKey, signature), "PACK_SIGNATURE_INVALID", "pack signature verification failed");
  return immutable({ verified: true, keyId: envelope.keyId, manifestDigest, algorithm: envelope.algorithm });
}
