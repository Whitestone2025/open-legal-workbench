#!/usr/bin/env node

import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { doctorDesktop, doctorUpstreamDesktop, installDesktop, launchDesktop, launchUpstreamDesktop } from "../runtime/hermes/desktop-profile.mjs";

function parse(argv) {
  const [command, ...rest] = argv;
  const options = { command };
  for (let index = 0; index < rest.length; index += 2) {
    assert.match(rest[index] ?? "", /^--[a-z-]+$/, `invalid option ${rest[index]}`);
    assert.ok(rest[index + 1], `missing value for ${rest[index]}`);
    options[rest[index].slice(2).replaceAll(/-([a-z])/g, (_, letter) => letter.toUpperCase())] = rest[index + 1];
  }
  return options;
}

export async function runDesktopCli(argv = process.argv.slice(2)) {
  const options = parse(argv);
  assert.ok(options.root, "--root is required");
  assert.ok(options.hermesSource, "--hermes-source is required");
  if (options.command === "install") {
    assert.ok(options.appSource, "--app-source is required");
    return installDesktop({ root: options.root, appSource: options.appSource, hermesSource: options.hermesSource });
  }
  if (options.command === "doctor-upstream") {
    assert.ok(options.appSource, "--app-source is required");
    return doctorUpstreamDesktop({ root: options.root, appSource: options.appSource, hermesSource: options.hermesSource });
  }
  if (options.command === "launch-upstream") {
    assert.ok(options.appSource, "--app-source is required");
    return launchUpstreamDesktop({ root: options.root, appSource: options.appSource, hermesSource: options.hermesSource });
  }
  if (options.command === "doctor") return doctorDesktop({ root: options.root, hermesSource: options.hermesSource });
  if (options.command === "launch") return launchDesktop({ root: options.root, hermesSource: options.hermesSource });
  throw new Error("usage: olw-desktop <doctor-upstream|launch-upstream|install|doctor|launch> --root PATH --hermes-source PATH [--app-source APP]");
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try { process.stdout.write(`${JSON.stringify(await runDesktopCli(), null, 2)}\n`); }
  catch (error) { process.stderr.write(`${JSON.stringify({ ok: false, error: error.message }, null, 2)}\n`); process.exitCode = 1; }
}
