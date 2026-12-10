// Checks that every path declared in the manifest really exists in the build.
// A missing icon does not break the build: it breaks loading in Chrome, much
// later, with an obscure message.
import fs from "node:fs";
import path from "node:path";

const dir = process.argv[2] ?? "build/chrome-mv3";
const manifestPath = path.join(dir, "manifest.json");

if (!fs.existsSync(manifestPath)) {
  console.error(`✖ No manifest in ${dir}. Run "npm run build" first.`);
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const refs = [];

/** Any string that looks like a local file of the package. */
function walk(node, trail) {
  if (typeof node === "string") {
    if (/\.(png|html|js|css|json|svg)$/i.test(node) && !/^https?:/.test(node)) {
      refs.push({ value: node.replace(/^\//, ""), trail });
    }
    return;
  }
  if (Array.isArray(node)) return node.forEach((v, i) => walk(v, `${trail}[${i}]`));
  if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) walk(v, trail ? `${trail}.${k}` : k);
  }
}

walk(manifest, "");

const missing = refs.filter((r) => !fs.existsSync(path.join(dir, r.value)));

if (missing.length) {
  console.error(`✖ ${missing.length} file(s) declared but missing from ${dir}:`);
  for (const m of missing) console.error(`  ${m.trail} → ${m.value}`);
  process.exit(1);
}

console.log(`✔ ${refs.length} manifest paths checked in ${dir}`);
