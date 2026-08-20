import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, resolve } from "node:path";
import { atomicWriteFile } from "../profile/profile-state.mjs";

function execute(command, args, options = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = ""; let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolvePromise({ stdout, stderr }) : reject(Object.assign(new Error(`${command} exited ${code}: ${stderr || stdout}`), { code: "DOCUMENT_BACKEND_FAILED" })));
  });
}

export async function renderPdfFromDocx(docxPath, outputPath, { soffice = process.env.OLW_SOFFICE ?? "soffice" } = {}) {
  const temporary = await mkdtemp(resolve(tmpdir(), "olw-pdf-"));
  const profile = resolve(temporary, "profile");
  try {
    const filter = 'pdf:writer_pdf_Export:{"ExportBookmarks":{"type":"boolean","value":"true"},"ExportBookmarksToPDFDestination":{"type":"boolean","value":"true"}}';
    await execute(soffice, ["--headless", `-env:UserInstallation=file://${profile}`, "--convert-to", filter, "--outdir", temporary, resolve(docxPath)], { env: { ...process.env, HOME: temporary, TMPDIR: temporary } });
    const generated = resolve(temporary, `${basename(docxPath, ".docx")}.pdf`);
    const bytes = await readFile(generated);
    if (bytes.length < 1000 || !bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) { const error = new Error("PDF backend produced an invalid file"); error.code = "DOCUMENT_BACKEND_FAILED"; throw error; }
    await atomicWriteFile(outputPath, bytes);
    return { format: "pdf", path: outputPath, bytes: bytes.length, backend: "libreoffice-headless-from-docx" };
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
