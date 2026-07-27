import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { readFileSync, statSync } from "node:fs";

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
const packageJson = JSON.parse(readFileSync("package.json", "utf8"));
const exportFiles = Object.values(packageJson.exports).flatMap((entry) => {
  if (typeof entry === "string") return [entry];
  return Object.values(entry).filter((value) => typeof value === "string");
}).map((file) => file.replace(/^\.\//, "")).filter((file) => file !== "package.json");
const missingExports = exportFiles.filter((file) => !files.has(file));
const cssSize = statSync("dist/react-virtual-timeline-grid.css").size;
const require = createRequire(pathToFileURL(`${process.cwd()}/package.json`));
const esmEntries = ["./dist/index.js", "./dist/chakra.js", "./dist/vanilla.js"];
const cjsEntries = ["./dist/index.cjs", "./dist/chakra.cjs", "./dist/vanilla.cjs"];

for (const entry of esmEntries) {
  const mod = await import(pathToFileURL(entry).href);
  if (!mod || Object.keys(mod).length === 0) {
    console.error(`Pack validation failed: ESM entry ${entry} resolved without exports`);
    process.exit(1);
  }
}

for (const entry of cjsEntries) {
  const mod = require(entry);
  if (!mod || Object.keys(mod).length === 0) {
    console.error(`Pack validation failed: CJS entry ${entry} resolved without exports`);
    process.exit(1);
  }
}

if (!pack || typeof pack.entryCount !== "number" || pack.entryCount < expectedFiles.length || missing.length > 0 || missingExports.length > 0 || cssSize === 0) {
  console.error(`Pack validation failed: missing ${[...missing, ...missingExports].join(", ") || "expected entries"}; css bytes ${cssSize}`);
  process.exit(1);
}

console.log(`Pack validation passed: ${pack.entryCount} entries, ${pack.unpackedSize ?? "unknown"} unpacked bytes`);
