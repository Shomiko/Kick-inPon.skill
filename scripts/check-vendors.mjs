// DoD D7: fail if package-lock.json contains a package from scripts/vendor-denylist.json
// (same list as the Kick-inPon repository).
import { readFile } from "node:fs/promises";

const denylist = JSON.parse(await readFile("scripts/vendor-denylist.json", "utf8"));
const lock = JSON.parse(await readFile("package-lock.json", "utf8"));
const rules = denylist.patterns.map((p) => ({ vendor: p.vendor, regex: new RegExp(p.regex) }));

const hits = [];
const packages = Object.keys(lock.packages ?? {});
for (const path of packages) {
  const marker = "node_modules/";
  const name = path.includes(marker) ? path.slice(path.lastIndexOf(marker) + marker.length) : "";
  if (!name) continue;
  for (const rule of rules) if (rule.regex.test(name)) hits.push(`${name}  (${rule.vendor})`);
}

if (hits.length > 0) {
  console.error("Denylisted vendor packages found:");
  for (const hit of hits) console.error(`  ${hit}`);
  process.exit(1);
}
console.log(`No denylisted vendor packages (checked ${packages.length} lockfile entries).`);
