// S5 (Kick-inPon Incrementslist, INC-23): the live describe and report_options match the snapshots in full (INC-34), every GET example in the library skill works,
// and the agent skills index on kickinpon.com serves this repository's skill byte for byte (INC-38).
// Run: npm run check:live. Needs network. Only keyless read operations are called: nothing is registered or written, ask_for_help is never called.
// KICKINPON_BASE (optional) points the check at another deployment of the same API, for example a local build.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { gunzipSync } from "node:zlib";
import { apiBase, describeSnapshot, exampleCalls, frontmatter, read, reportOptionsSnapshot } from "./lib/skill-files.mjs";

const base = (process.env.KICKINPON_BASE ?? apiBase).replace(/\/$/, "");
// The skills on the site and their files, in the order of the skills index.
const indexedSkills = {
  kickinpon: ["SKILL.md", "references/clients.md"],
  "kickinpon-library": ["SKILL.md", "references/access.md", "references/clients.md", "references/fields.md", "references/help.md", "references/mcp.md"],
  "kickinpon-audit": ["SKILL.md", "references/clients.md", "references/usage-records.md", "scripts/more-records.mjs", "scripts/usage-summary.mjs"],
  "kickinpon-process-review": ["SKILL.md", "references/clients.md", "references/example-report.md"],
};
const failures = [];
const fail = (message) => {
  failures.push(message);
  console.error(`FAIL ${message}`);
};

async function getJson(url) {
  const res = await fetch(url, { headers: { accept: "application/json", "user-agent": "kickinpon-skill-check" } });
  const type = res.headers.get("content-type") ?? "";
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { status: res.status, json: type.includes("application/json") && body !== null, body };
}

// Full content is compared (Kick-inPon INC-34, G14): operations, parameters, every text and example.
// Only data.version is left out: it names the data batch and changes with every pickup, not with the interface.
const withoutDataVersion = (doc) => ({ ...doc, data: doc.data ? { ...doc.data, version: null } : doc.data });
const differingKeys = (a, b) => [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].filter((k) => !isDeepStrictEqual(a?.[k], b?.[k]));

// 1. describe = snapshot
const live = await getJson(`${base}/describe`);
if (live.status !== 200 || !live.json) fail(`describe returned ${live.status}${live.json ? "" : " (not JSON)"}`);
else {
  const diff = differingKeys(withoutDataVersion(live.body), withoutDataVersion(describeSnapshot));
  if (diff.length > 0) fail(`live describe differs from tests/describe.snapshot.json in: ${diff.join(", ")}. Update the snapshot and the skill.`);
  else console.log("ok   describe matches the snapshot (full content; data.version left out)");
}

// 2. report_options = snapshot (full content)
const ro = await getJson(`${base}/report_options`);
if (ro.status !== 200 || !ro.json) fail(`report_options returned ${ro.status}`);
else {
  const diff = differingKeys(ro.body, reportOptionsSnapshot);
  if (diff.length > 0) fail(`live report_options differs from tests/report-options.snapshot.json in: ${diff.join(", ")}`);
  else console.log("ok   report_options matches the snapshot (full content)");
}

// 3. every GET example in the library skill answers 200 with JSON
const gets = indexedSkills["kickinpon-library"].flatMap((f) => exampleCalls(`skills/kickinpon-library/${f}`)).filter((c) => c.method === "GET");
if (gets.length === 0) fail("the library skill has no GET examples");
for (const call of gets) {
  const url = call.url.replace(apiBase, base);
  const res = await getJson(url);
  if (res.status !== 200 || !res.json) fail(`${call.url} returned ${res.status}${res.json ? "" : " (not JSON)"}`);
  else console.log(`ok   ${call.url}`);
}

// 4. the skills index on kickinpon.com (Kick-inPon INC-38, INC-44): for each skill, the digest is the SHA-256 of the live
//    archive, and the archive and the plain files are byte-identical to skills/<name>/ here. A difference means Kick-inPon's
//    copy needs a sync PR.
const origin = new URL(base).origin;
const getBytes = async (url) => {
  const res = await fetch(url, { headers: { "user-agent": "kickinpon-skill-check" } });
  return { status: res.status, type: res.headers.get("content-type") ?? "", bytes: Buffer.from(await res.arrayBuffer()) };
};
const untar = (buf) => {
  const out = new Map();
  for (let off = 0; off + 512 <= buf.length; ) {
    const h = buf.subarray(off, off + 512);
    if (h.every((b) => b === 0)) break;
    const name = h.subarray(0, 100).toString("utf8").replace(/\0.*$/s, "");
    const size = parseInt(h.subarray(124, 136).toString("ascii").replace(/\0.*$/s, "").trim(), 8);
    out.set(name, h[156] === 0x30 ? buf.subarray(off + 512, off + 512 + size) : null);
    off += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
};
const index = await getJson(`${origin}/.well-known/agent-skills/index.json`);
if (index.status !== 200 || !index.json) fail(`agent skills index returned ${index.status}${index.json ? "" : " (not JSON)"}`);
else if (!isDeepStrictEqual(index.body?.skills?.map?.((s) => s.name), Object.keys(indexedSkills))) fail(`agent skills index lists ${JSON.stringify(index.body?.skills?.map?.((s) => s.name))}, expected ${JSON.stringify(Object.keys(indexedSkills))}`);
else {
  for (const [skillName, skillFileNames] of Object.entries(indexedSkills)) {
    const entry = index.body.skills.find((s) => s.name === skillName);
    const archive = await getBytes(new URL(entry.url, `${origin}/.well-known/agent-skills/index.json`).href);
    const digest = `sha256:${createHash("sha256").update(archive.bytes).digest("hex")}`;
    if (archive.status !== 200) { fail(`${skillName}: skill archive returned ${archive.status}`); continue; }
    if (entry.digest !== digest) { fail(`${skillName}: skills index digest ${entry.digest} is not the SHA-256 of the live archive (${digest})`); continue; }
    const files = untar(gunzipSync(archive.bytes));
    const names = [...files.keys()].sort();
    if (!isDeepStrictEqual(names, [...skillFileNames].sort())) fail(`${skillName}: skill archive holds ${names.join(", ")}, expected ${skillFileNames.join(", ")}`);
    for (const name of skillFileNames) {
      const local = readFileSync(new URL(`../skills/${skillName}/${name}`, import.meta.url));
      if (!files.get(name)?.equals(local)) fail(`${name} in the live archive differs from skills/${skillName}/${name}: sync Kick-inPon's agent-skill/${skillName}/`);
      const plain = await getBytes(`${origin}/.well-known/agent-skills/${skillName}/${name}`);
      if (plain.status !== 200 || !plain.bytes.equals(local)) fail(`${origin}/.well-known/agent-skills/${skillName}/${name} returned ${plain.status} or differs from the repository`);
    }
    if (entry.description !== Object.fromEntries(frontmatter(read(`skills/${skillName}/SKILL.md`)) ?? []).description) fail(`${skillName}: skills index description differs from the SKILL.md description`);
    console.log(`ok   agent skills index: digest, archive and plain files match skills/${skillName}/`);
  }
}

if (failures.length > 0) {
  console.error(`\n${failures.length} live check(s) failed`);
  process.exit(1);
}
console.log(`\nall live checks passed against ${base}`);
