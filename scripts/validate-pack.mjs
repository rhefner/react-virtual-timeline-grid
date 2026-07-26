import { readFileSync } from "node:fs";

const reportPath = "/tmp/react-virtual-timeline-grid-pack.json";
const report = JSON.parse(readFileSync(reportPath, "utf8"));
const pack = Array.isArray(report) ? report[0] : report;
const files = new Set((pack?.files ?? []).map((file) => file.path));
const expectedFiles = [
  "dist/index.js",
  "dist/index.cjs",
  "dist/index.d.ts",
  "dist/chakra.js",
  "dist/chakra.cjs",
  "dist/chakra.d.ts",
  "dist/vanilla.js",
  "dist/vanilla.cjs",
  "dist/vanilla.d.ts",
  "dist/react-virtual-timeline-grid.css",
  "package.json",
];
const missing = expectedFiles.filter((file) => !files.has(file));

if (!pack || typeof pack.entryCount !== "number" || pack.entryCount < expectedFiles.length || missing.length > 0) {
  console.error(`Pack validation failed: missing ${missing.join(", ") || "expected entries"}`);
  process.exit(1);
}

console.log(`Pack validation passed: ${pack.entryCount} entries, ${pack.unpackedSize ?? "unknown"} unpacked bytes`);
