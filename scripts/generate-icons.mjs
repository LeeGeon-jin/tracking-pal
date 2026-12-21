#!/usr/bin/env node
/**
 * One-shot icon generator from public/icons/icon.svg.
 * Requires: npm install --no-save sharp png-to-ico
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import pngToIco from "png-to-ico";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const svgPath = path.join(root, "public/icons/icon.svg");
const svg = fs.readFileSync(svgPath);

const pngTargets = [
  { file: "public/icons/icon-512.png", size: 512 },
  { file: "public/icons/icon-192.png", size: 192 },
  { file: "public/icons/apple-touch-icon.png", size: 180 },
  { file: "public/icons/icon-48.png", size: 48 },
  { file: "public/icons/icon-32.png", size: 32 },
  { file: "src/app/apple-icon.png", size: 180 },
];

async function renderPng(size) {
  // High density so sharp rasterizes the SVG sharply before resize.
  const density = Math.max(300, Math.round((size / 512) * 72 * 10));
  return sharp(svg, { density })
    .resize(size, size, {
      fit: "fill",
      kernel: sharp.kernel.lanczos3,
    })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toBuffer();
}

for (const target of pngTargets) {
  const out = await renderPng(target.size);
  const outPath = path.join(root, target.file);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, out);
  console.log(`wrote ${target.file} (${target.size}x${target.size}, ${out.length} bytes)`);
}

const icoBuf = await pngToIco([await renderPng(32), await renderPng(48)]);
for (const icoFile of ["public/favicon.ico", "src/app/favicon.ico"]) {
  const outPath = path.join(root, icoFile);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, icoBuf);
  console.log(`wrote ${icoFile} (${icoBuf.length} bytes)`);
}

fs.copyFileSync(svgPath, path.join(root, "src/app/icon.svg"));
console.log("wrote src/app/icon.svg");
