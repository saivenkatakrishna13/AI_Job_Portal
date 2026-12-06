#!/usr/bin/env node
/**
 * Writes the PDF fixtures used only by the automated tests.
 *
 * The content is entirely fictional (a made-up candidate with made-up skills),
 * so no real personal details ever reach the tests, Cloudinary or the AI
 * provider.
 *
 * Generation: the text is converted with the system's `cupsfilter` (present on
 * macOS), which writes a genuine, text-based PDF — the same shape as a resume
 * a real user would upload. A hand-rolled PDF was tried first, but pdf.js is
 * strict about cross-reference tables and rejected it, so this avoids that
 * whole class of fixture bugs.
 *
 *   node backend/scripts/make-test-resume.mjs                          # text resume
 *   node backend/scripts/make-test-resume.mjs path/to/out.pdf          # custom path
 *   node backend/scripts/make-test-resume.mjs path/to/out.pdf --no-text # no text layer
 */
import { writeFile, mkdtemp, rm } from "fs/promises";
import { execFile } from "child_process";
import { promisify } from "util";
import { createReadStream } from "fs";
import path from "path";
import os from "os";
import { fileURLToPath } from "url";

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const output = process.argv[2] || path.join(here, "fixtures", "fake-resume.pdf");
const noText = process.argv.includes("--no-text");

const resumeText = `Test Candidate
test.candidate@example.com
Bengaluru, India

SUMMARY
Two years of professional experience building web applications.

SKILLS
React, Node.js, Express, MongoDB, JavaScript, HTML, CSS, Git

EXPERIENCE
Software Engineer, Example Technologies, 2023 to 2025.
Built REST APIs with Node.js and Express and React front ends.

EDUCATION
B.Tech Computer Science, Example University, 2023
`;

const main = async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "resume-fixture-"));
  const source = path.join(tmp, "resume.txt");
  // A page with no text at all stands in for a scanned/image-only resume.
  await writeFile(source, noText ? " \f" : resumeText, "utf8");

  const { stdout } = await run("cupsfilter", ["-m", "application/pdf", source], {
    encoding: "buffer",
    maxBuffer: 10 * 1024 * 1024,
  });
  await writeFile(output, stdout);

  const { size } = await import("fs").then((fs) => fs.promises.stat(output));
  await rm(tmp, { recursive: true, force: true });
  console.log(
    `Wrote ${output} (${size} bytes, ${noText ? "no text layer" : "text-based"})`
  );
};

main().catch((error) => {
  console.error(`Could not generate the test PDF: ${error.message}`);
  process.exit(1);
});
