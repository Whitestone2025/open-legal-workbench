#!/usr/bin/env node

import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hermesModelEnvironment, loadModelSlots } from "../runtime/hermes/model-slots.mjs";
import { isolatedProcessEnvironment } from "../runtime/hermes/environment-policy.mjs";

const profileRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
try {
  await access(resolve(profileRoot, ".olw-install.json"));
} catch {
  process.stderr.write("Open Legal Workbench profile manifest is missing.\n");
  process.exitCode = 2;
}

if (process.exitCode !== 2) {
  let modelEnvironment;
  try {
    modelEnvironment = hermesModelEnvironment(await loadModelSlots(profileRoot));
  } catch (error) {
    process.stderr.write(`${error.message}\nRun the model-slot configuration step before launching Hermes.\n`);
    process.exitCode = 2;
  }
  if (process.exitCode === 2) process.exit();
  const executable = process.env.HERMES_EXECUTABLE || "hermes";
  const child = spawn(executable, process.argv.slice(2), {
    env: isolatedProcessEnvironment(process.env, {
      ...modelEnvironment,
      HERMES_HOME: profileRoot,
      HOME: resolve(profileRoot, "home")
    }),
    stdio: "inherit",
    shell: false
  });
  child.on("error", (error) => {
    process.stderr.write(`Unable to start Hermes: ${error.message}\n`);
    process.exitCode = 127;
  });
  child.on("exit", (code, signal) => {
    if (signal) {
      process.stderr.write(`Hermes stopped by signal ${signal}.\n`);
      process.exitCode = 1;
    } else {
      process.exitCode = code ?? 1;
    }
  });
}
