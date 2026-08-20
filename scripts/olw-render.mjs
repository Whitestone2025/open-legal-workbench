#!/usr/bin/env node
import { resolve } from "node:path";
import { renderDocumentFile } from "../runtime/documents/document-factory.mjs";

function parse(tokens) {
  const options = {};
  for (let index = 0; index < tokens.length; index += 2) {
    const key = tokens[index]; const value = tokens[index + 1];
    if (!/^--(input|output|basename|qa)$/.test(key) || !value) throw new Error("usage: olw-render --input document.json --output directory [--basename name] [--qa directory]");
    options[key.slice(2)] = value;
  }
  if (!options.input || !options.output) throw new Error("--input and --output are required");
  return options;
}

try {
  const options = parse(process.argv.slice(2));
  const result = await renderDocumentFile(resolve(options.input), { outputDirectory: resolve(options.output), basename: options.basename, visualQaDirectory: options.qa ? resolve(options.qa) : null });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${JSON.stringify({ ok: false, code: error.code ?? "DOCUMENT_RENDER_FAILED", error: error.message }, null, 2)}\n`);
  process.exitCode = 1;
}
