// S5 (Kick-inPon Incrementslist, INC-23): the live site matches the snapshot, and every GET example in http.md works.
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

// What an agent relies on: operation names, parameters, methods, key needs and the error codes.
const opShape = (o) => ({
  name: o.name,
  needs_agent_key: o.needs_agent_key,
  changes_data: o.changes_data,
  method: o.http.method,
  params: o.params.map((p) => ({ name: p.name, type: p.type, required: p.required, enum: p.enum, default: p.default })),
});
const shape = (doc) => ({
  mechanism: doc.mechanism?.operations ?? null,
  operations: doc.operations.map(opShape),
  other_operations: (doc.other_operations?.operations ?? []).map(opShape),
  errors: doc.errors.map((e) => ({ code: e.code, status: e.status })),
});

// 1. describe = snapshot
const live = await getJson(`${base}/describe`);
if (live.status !== 200 || !live.json) fail(`describe returned ${live.status}${live.json ? "" : " (not JSON)"}`);
else {
  if (!isDeepStrictEqual(shape(live.body), shape(describeSnapshot))) {
    fail("live describe differs from tests/describe.snapshot.json (operations, parameters or error codes). Update the snapshot and the skill.");
  } else console.log("ok   describe matches the snapshot");
  if (!isDeepStrictEqual(live.body, describeSnapshot)) {
    console.log("note describe texts or examples changed (not a failure); consider refreshing the snapshot");
  }
}

// 2. report_options fields = snapshot (the skill tells agents which fields to fill)
const ro = await getJson(`${base}/report_options`);
const roShape = (r) => r.fields.map((f) => ({ name: f.name, kind: f.kind, required: f.required, options: f.options.map((o) => o.value) }));
if (ro.status !== 200 || !ro.json) fail(`report_options returned ${ro.status}`);
else if (!isDeepStrictEqual(roShape(ro.body), roShape(reportOptionsSnapshot))) fail("live report_options differs from tests/report-options.snapshot.json");
else console.log("ok   report_options matches the snapshot");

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
