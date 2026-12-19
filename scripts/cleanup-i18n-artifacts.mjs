#!/usr/bin/env node
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/lib/i18n/messages");
const en = JSON.parse(fs.readFileSync(path.join(dir, "en.json"), "utf8"));
const keys = Object.keys(en);

const MANUAL = {
  da: { archive: "Arkivér", search_city: "Søg by" },
  sv: { voice_start: "🎤 Röstindata", week_view: "Veckovy" },
  el: { tpl_mental_name: "Διανοητική κατάσταση", field_number: "Αριθμός" },
  fi: { number_label: "Arvo" },
  vi: { language: "Ngôn ngữ" },
  ro: { tpl_mental_name: "Stare psihică" },
  mt: { stat_count: "Rikonfi", md_count: "Rikonfi" },
  ms: { md_temp: "Suhu" },
  lv: { tpl_allergy_severe: "Smaga" },
  lt: {
    check: "Pažymėti",
    summary_overview: "Apibendrinimas",
    tpl_expense_goods: "Būtiniausi",
    md_summary: "Apibendrinimas",
  },
  id: { sync_ok: "Disinkronkan" },
  hu: { recovering: "Helyreállítás", md_date: "Dátum" },
  ga: { md_temp: "Teocht" },
  bg: { md_record: "Запис" },
};

const API_LOCALES = new Set([
  "bg", "cs", "da", "el", "et", "fi", "fil", "ga", "hr", "hu", "id", "km", "lt", "lv", "ms", "mt", "ro", "sk", "sl", "sv", "th", "vi",
]);

let fixes = 0;
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "en.json")) {
  const locale = file.replace(/\.json$/, "");
  if (!API_LOCALES.has(locale) && !MANUAL[locale]) continue;
  const p = path.join(dir, file);
  const data = JSON.parse(fs.readFileSync(p, "utf8"));
  for (const k of keys) {
    if (MANUAL[locale]?.[k]) {
      if (data[k] !== MANUAL[locale][k]) {
        data[k] = MANUAL[locale][k];
        fixes++;
      }
      continue;
    }
    let v = data[k];
    if (typeof v !== "string") continue;
    const stripBom = v.replace(/^\uFEFF/, "");
    if (stripBom !== v) {
      v = stripBom;
      fixes++;
    }
    const enVal = en[k];
    if (!enVal.endsWith(":") && v.endsWith(":") && v.length < 80) {
      v = v.replace(/:+$/, "").trim();
      fixes++;
    }
    data[k] = v;
  }
  fs.writeFileSync(p, JSON.stringify(data, null, 2) + "\n");
}
console.log(`Applied ${fixes} cleanup fixes`);