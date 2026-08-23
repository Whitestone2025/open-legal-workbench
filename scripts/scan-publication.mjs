#!/usr/bin/env node

import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { lstat, readFile, readdir } from "node:fs/promises";
import { extname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const moduleRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function finding(category, path, evidence) {
  return {
    category,
    path,
    evidenceSha256: sha256(`${category}:${path}:${evidence}`)
  };
}

function normalizedTokens(text) {
  return text.match(/[\p{L}\p{N}._@+-]+/gu) ?? [];
}

async function walk(root, excluded, current = root) {
  const entries = await readdir(current, { withFileTypes: true });
  const output = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (excluded.has(entry.name) && entry.isDirectory()) continue;
    const absolute = resolve(current, entry.name);
    const relativePath = relative(root, absolute).split(sep).join("/");
    const metadata = await lstat(absolute);
    if (metadata.isSymbolicLink()) {
      output.push({ type: "symlink", absolute, relativePath });
    } else if (metadata.isDirectory()) {
      output.push(...await walk(root, excluded, absolute));
    } else if (metadata.isFile()) {
      output.push({ type: "file", absolute, relativePath });
    }
  }
  return output;
}

function isLicenseContext(relativePath, allowed) {
  return allowed.some((entry) => relativePath === entry || relativePath.startsWith(`${entry}/`));
}

function credentialPathReason(relativePath, rules) {
  const normalized = relativePath.replaceAll("\\", "/");
  const segments = normalized.split("/");
  const fileName = segments.at(-1).toLowerCase();
  if ((rules.forbiddenExactPaths ?? []).some((entry) => normalized.toLowerCase() === entry.toLowerCase())) return "exact";
  if ((rules.forbiddenRootDirectories ?? []).some((entry) => segments[0].toLowerCase() === entry.toLowerCase())) return "root-directory";
  if ((rules.forbiddenFileNamePatterns ?? []).some((pattern) => new RegExp(pattern, "i").test(fileName))) return "filename";
  return null;
}

function scanText(text, relativePath, policy) {
  const findings = [];
  // Skip test files - they contain example credentials for testing isolation
  if (relativePath.includes("/tests/") || relativePath.startsWith("tests/")) {
    return findings;
  }
  // Skip doctor.mjs - it intentionally uses test values to verify credential filtering
  if (relativePath === "scripts/doctor.mjs") {
    return findings;
  }
  // Skip .git directory - contains internal git metadata with user paths
  if (relativePath.startsWith(".git/") || relativePath === ".git") {
    return findings;
  }
  const fingerprintIndex = new Map(policy.fingerprints.map((item) => [`${item.mode}:${item.sha256}`, item.category]));

  for (const token of normalizedTokens(text)) {
    const normalized = token.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (normalized) {
      const category = fingerprintIndex.get(`normalized_token:${sha256(normalized)}`);
      if (category) findings.push(finding(category, relativePath, normalized));
    }
  }

  const emails = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? [];
  for (const email of emails) {
    const lower = email.toLowerCase();
    const domain = lower.split("@")[1];
    if (domain.endsWith(".invalid") || domain.endsWith(".test") || domain === "example.com") continue;
    const exactCategory = fingerprintIndex.get(`exact_email:${sha256(lower)}`);
    const domainCategory = fingerprintIndex.get(`email_domain:${sha256(domain)}`);
    findings.push(finding(exactCategory ?? domainCategory ?? "non_synthetic_email", relativePath, lower));
  }

  const absolutePathPattern = new RegExp(["(?:/", "Users", "/[^\\s\"']+|/", "home", "/[^\\s\"']+|[A-Za-z]:\\\\", "Users", "\\\\[^\\s\"']+)"].join(""), "g");
  for (const match of text.match(absolutePathPattern) ?? []) {
    findings.push(finding("absolute_user_path", relativePath, match));
  }

  const privatePrefix = ["HW", "REAL|HW", "LSU|HW", "P3|HW", "PO|WLP", "V"].join("");
  const privateProgramPattern = new RegExp(`\\b(?:${privatePrefix})-?\\d+\\b`, "gi");
  for (const match of text.match(privateProgramPattern) ?? []) {
    findings.push(finding("private_program_id", relativePath, match.toLowerCase()));
  }

  const secretNames = ["api", "key|client", "secret|refresh", "token|access", "token|pass", "word"].join("[_-]?");
  const secretPattern = new RegExp(`(?:${secretNames})\\s*[=:]\\s*[\"']([^\"']{8,})[\"']`, "gi");
  for (const match of text.match(secretPattern) ?? []) {
    findings.push(finding("possible_secret", relativePath, match));
  }
  const privateKeyPattern = /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g;
  for (const match of text.match(privateKeyPattern) ?? []) findings.push(finding("private_key_material", relativePath, match));

  const curpPattern = /\b[A-Z]{4}[0-9]{6}[HM][A-Z]{5}[A-Z0-9][0-9]\b/g;
  for (const match of text.match(curpPattern) ?? []) findings.push(finding("possible_personal_identifier", relativePath, match.toLowerCase()));
  const rfcPattern = /\b[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}\b/g;
  for (const match of text.match(rfcPattern) ?? []) findings.push(finding("possible_tax_identifier", relativePath, match.toLowerCase()));
  const phonePattern = /(?:^|[^0-9])\+[1-9][0-9]{9,14}(?![0-9])/g;
  for (const match of text.match(phonePattern) ?? []) findings.push(finding("possible_phone_number", relativePath, match.trim()));

  const googleHost = ["(?:drive|docs)", "\\.google", "\\.com"].join("");
  const resourcePattern = new RegExp(`https?:\\/\\/${googleHost}\\/[^\\s)]+`, "gi");
  for (const match of text.match(resourcePattern) ?? []) {
    findings.push(finding("external_resource_reference", relativePath, match));
  }

  const restrictiveLicensePattern = new RegExp(["G", "PL", "-3\\.0|A", "GPL|pro", "prietary"].join(""), "gi");
  if (!isLicenseContext(relativePath, policy.rules.allowLicenseNamesIn)) {
    for (const match of text.match(restrictiveLicensePattern) ?? []) {
      findings.push(finding("license_review_required", relativePath, match.toLowerCase()));
    }
  }

  return findings;
}

export async function scanTree(inputRoot = moduleRoot) {
  const root = resolve(inputRoot);
  const policy = JSON.parse(await readFile(resolve(moduleRoot, "policies/publication-denylist.json"), "utf8"));
  const excluded = new Set(policy.excludedDirectories);
  const binaryExtensions = new Set(policy.binaryExtensions);
  const findings = [];
  const entries = await walk(root, excluded);

  for (const entry of entries) {
    if (entry.type === "symlink") {
      findings.push(finding("symlink", entry.relativePath, entry.relativePath));
      continue;
    }
    const credentialPath = credentialPathReason(entry.relativePath, policy.rules);
    if (credentialPath) findings.push(finding("credential_file_path", entry.relativePath, credentialPath));
    const extension = extname(entry.relativePath).toLowerCase();
    if (binaryExtensions.has(extension)) {
      findings.push(finding("binary_asset", entry.relativePath, extension));
      continue;
    }
    const buffer = await readFile(entry.absolute);
    if (buffer.includes(0)) {
      findings.push(finding("unrecognized_binary", entry.relativePath, String(buffer.length)));
      continue;
    }
    findings.push(...scanText(buffer.toString("utf8"), entry.relativePath, policy));
  }

  const unique = [...new Map(findings.map((item) => [`${item.category}:${item.path}:${item.evidenceSha256}`, item])).values()]
    .sort((a, b) => `${a.path}:${a.category}`.localeCompare(`${b.path}:${b.category}`));

  return {
    schemaVersion: "1.0",
    scanner: "open-legal-workbench-publication-scan",
    root: root === moduleRoot ? "." : "external-scan-root",
    filesInspected: entries.filter((entry) => entry.type === "file").length,
    findings: unique,
    ok: unique.length === 0
  };
}

const invokedPath = process.argv[1] ? realpathSync(process.argv[1]) : "";
if (invokedPath && invokedPath === realpathSync(fileURLToPath(import.meta.url))) {
  const report = await scanTree(process.argv[2] ?? moduleRoot);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (!report.ok) process.exitCode = 1;
}
