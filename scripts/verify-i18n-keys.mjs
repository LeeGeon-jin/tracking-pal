#!/usr/bin/env node
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const messagesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/lib/i18n/messages");
const en = JSON.parse(fs.readFileSync(path.join(messagesDir, "en.json"), "utf8"));
const enKeys = Object.keys(en).sort();
const enCount = enKeys.length;

const files = fs
  .readdirSync(messagesDir)
  .filter((f) => f.endsWith(".json") && f !== "en.json")
  .sort();

let allOk = true;
const rows = [];

for (const file of files) {
  const locale = file.replace(/\.json$/, "");
  const data = JSON.parse(fs.readFileSync(path.join(messagesDir, file), "utf8"));
  const keys = Object.keys(data).sort();
  const missing = enKeys.filter((k) => !(k in data));
  const extra = keys.filter((k) => !(k in en));
  const ok = missing.length === 0 && extra.length === 0 && keys.length === enCount;
  if (!ok) allOk = false;
  rows.push({ locale, count: keys.length, expected: enCount, ok, missing: missing.length, extra: extra.length });
  if (missing.length) console.error(`${locale} missing (${missing.length}): ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? "…" : ""}`);
  if (extra.length) console.error(`${locale} extra (${extra.length}): ${extra.join(", ")}`);
}

console.log("\n=== i18n key verification ===");
console.log(`en.json: ${enCount} keys`);
console.table(rows);
console.log(allOk ? "\n✓ All locales match en.json key set." : "\n✗ Some locales have key mismatches.");
process.exit(allOk ? 0 : 1);