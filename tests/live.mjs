// S5 (Kick-inPon Incrementslist, INC-23): the live describe and report_options match the snapshots in full (INC-34), and every GET example in http.md works.
// Run: npm run check:live. Needs network. Only keyless read operations are called: nothing is registered or written, ask_for_help is never called.
// KICKINPON_BASE (optional) points the check at another deployment of the same API, for example a local build.
import { isDeepStrictEqual } from "node:util";
import { apiBase, describeSnapshot, exampleCalls, reportOptionsSnapshot } from "./lib/skill-files.mjs";

const base = (process.env.KICKINPON_BASE ?? apiBase).replace(/\/$/, "");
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

// 3. every GET example in http.md answers 200 with JSON
const gets = exampleCalls("skills/kickinpon/references/http.md").filter((c) => c.method === "GET");
if (gets.length === 0) fail("http.md has no GET examples");
for (const call of gets) {
  const url = call.url.replace(apiBase, base);
  const res = await getJson(url);
  if (res.status !== 200 || !res.json) fail(`${call.url} returned ${res.status}${res.json ? "" : " (not JSON)"}`);
  else console.log(`ok   ${call.url}`);
}

if (failures.length > 0) {
  console.error(`\n${failures.length} live check(s) failed`);
  process.exit(1);
}
console.log(`\nall live checks passed against ${base}`);
