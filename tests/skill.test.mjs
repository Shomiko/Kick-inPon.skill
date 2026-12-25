// Offline checks S1, S2, S3, S6 (Kick-inPon docs/infrastructure/Incrementslist.md, INC-23), plus key and URL safety.
// Run: npm test. No network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { basename, dirname } from "node:path";
import { allOperations, describeSnapshot, reportOptionsSnapshot, exampleCalls, frontmatter, has, operationNames, present, read, root, skillFiles } from "./lib/skill-files.mjs";

// What describe lists under mechanism.operations (Kick-inPon INC-34).
const mechanismInDescribe = ["list_shelves", "browse_shelf", "find_for_task", "find_workflows", "fetch_workflow", "get_item", "get_deliverable", "get_attempts", "register_agent", "ask_for_help", "help_status"];
// What the skill must teach (S3).
const mechanism = ["list_shelves", "browse_shelf", "find_for_task", "find_workflows", "fetch_workflow", "get_deliverable", "ask_for_help", "help_status"];
const notTaught = ["save_chain", "record_install", "submit_report", "chain_changes"];
const mainOps = operationNames();
const allOps = allOperations().map((o) => o.name);
const opSpec = new Map(allOperations().map((o) => [o.name, o]));
const skillMds = skillFiles().filter((f) => basename(f) === "SKILL.md");
const mainSkill = "skills/kickinpon/SKILL.md";
// Text an agent or a visitor reads: the skill and the README.
const textFiles = () => [...skillFiles().filter((f) => f.endsWith(".md")), ...present("README.md")];

test("the snapshot is a describe document with the fetch and help mechanism", () => {
  assert.ok(mainOps.includes("describe"));
  assert.deepEqual(describeSnapshot.mechanism?.operations, mechanismInDescribe);
  for (const op of mechanism) assert.ok(mainOps.includes(op), `snapshot operations lack ${op}`);
  assert.ok(allOps.includes("register_agent"), "snapshot lacks register_agent");
  assert.ok(skillMds.includes(mainSkill));
});

// ───── S1 ─────
test("S1: SKILL.md frontmatter has only name and description; name = folder; description <= 1024", () => {
  for (const file of skillMds) {
    const fm = frontmatter(read(file));
    assert.ok(fm, `${file}: frontmatter missing or not simple key: value lines`);
    assert.deepEqual(fm.map(([k]) => k).sort(), ["description", "name"], `${file}: keys must be exactly name, description`);
    const fields = Object.fromEntries(fm);
    assert.equal(fields.name, basename(dirname(file)), `${file}: name must equal folder name`);
    assert.match(fields.name, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${file}: name must be lowercase letters, digits, hyphens`);
    assert.ok(fields.description.length > 0 && fields.description.length <= 1024, `${file}: description length ${fields.description.length}`);
  }
});

// ───── S2 ─────
// Backticked snake_case words must be names the API knows: operations, parameters, allowed values,
// report_options fields, or the response fields listed here (each must appear in the describe snapshot).
const responseWords = [
  "agent_key", "agent_id", "retry_after_seconds", "ticket", "position", "retry_after", "reset_at", "next_skip",
  "chain_status", "broken", "all_ok", "some_broken", "all_broken", "conditions", "other_operations",
  "help_id", "model_vendor", "model_name", "agent_version",
  "needs_check", "matched_on", "retrieve", "unknowns",
  "off_task_asks", "deliverables", "run_status", "not_run", "replaces",
  "evidence_status", "passed_runs", "independent_repeats",
  "terms_matched", "terms_used",
  "type_basis", "import_rule",
  "free_with_paid_parts", "third_party_costs", "in_card",
  "original_description", "without_purpose",
];
function knownWords() {
  const known = new Set([...allOps, ...responseWords]);
  for (const op of allOperations()) {
    for (const p of op.params) {
      known.add(p.name);
      for (const v of p.enum ?? []) known.add(v);
    }
  }
  for (const f of reportOptionsSnapshot.fields) {
    known.add(f.name);
    for (const o of f.options) known.add(o.value);
  }
  return known;
}

test("S2: response words used by the skill appear in the describe snapshot", () => {
  const text = JSON.stringify(describeSnapshot);
  for (const w of responseWords) assert.ok(text.includes(w), `${w} is not in the describe snapshot`);
});

test("S2: every operation named in the skill exists in the describe snapshot", () => {
  const known = knownWords();
  for (const file of skillFiles()) {
    const text = read(file);
    for (const m of text.matchAll(/`([a-z][a-z0-9]*(?:_[a-z0-9]+)+)`/g)) {
      assert.ok(known.has(m[1]), `${file}: \`${m[1]}\` is not an operation, parameter or field in the describe snapshot`);
    }
    for (const m of text.matchAll(/kickinpon\.com\/api\/agent\/v1\/([a-z_]+)/g)) {
      assert.ok(allOps.includes(m[1]), `${file}: URL names unknown operation ${m[1]}`);
    }
  }
});

test("S2: every example passes all required parameters and uses the right method", () => {
  const calls = skillFiles().flatMap(exampleCalls);
  assert.ok(calls.length > 0, "no examples found");
  for (const call of calls) {
    const spec = opSpec.get(call.op);
    assert.ok(spec, `${call.file}: example calls unknown operation ${call.op}`);
    for (const p of spec.params.filter((p) => p.required)) {
      assert.ok(p.name in call.args, `${call.file}: ${call.op} example lacks required parameter ${p.name}`);
    }
    for (const name of Object.keys(call.args)) {
      // agent_key and ticket (queue) are accepted by every operation
      assert.ok(spec.params.some((p) => p.name === name) || name === "agent_key" || name === "ticket", `${call.file}: ${call.op} example passes unknown parameter ${name}`);
    }
    // INC-47: a GET example must be a read; find_for_task is a read that describe shows as POST and that also accepts GET
    if (call.method === "GET") assert.equal(spec.changes_data, false, `${call.file}: ${call.op} changes data and needs POST`);
    if (call.method === "GET") assert.ok(!spec.needs_agent_key, `${call.file}: ${call.op} needs a key; show it as POST so check:live stays keyless`);
  }
});

test("S2: http.md has an example for describe, the mechanism operations and register_agent", () => {
  const shown = new Set(exampleCalls("skills/kickinpon/references/http.md").map((c) => c.op));
  for (const op of [...mainOps, "register_agent"]) assert.ok(shown.has(op), `http.md has no example for ${op}`);
});

// ───── S3 ─────
test("S3: the skill teaches list_shelves, browse_shelf, find_for_task, find_workflows, fetch_workflow, get_deliverable, ask_for_help, help_status", () => {
  const skill = read(mainSkill);
  for (const op of mechanism) assert.ok(skill.includes(`\`${op}\``), `SKILL.md never names ${op}`);
});

test("S3: no save_chain, record_install, submit_report, chain_changes in the skill or README", () => {
  for (const file of textFiles()) {
    for (const op of notTaught) assert.ok(!read(file).includes(op), `${file} mentions ${op}`);
  }
});

test("S3: no 'official' except the source name Official MCP Registry", () => {
  for (const file of [...skillFiles(), ...present("README.md")]) {
    const text = read(file).replace(/Official MCP Registry/g, "");
    const m = /official/i.exec(text);
    assert.equal(m, null, `${file}: contains "${m?.[0]}" outside "Official MCP Registry"`);
  }
});

test("SKILL.md steps name the operations in order: describe, shelf list, catalogue, find by task, find, fetch, get deliverable, register, ask for help, help status", () => {
  const full = read(mainSkill);
  const text = full.slice(full.indexOf("## Step 1"));
  const at = (op) => {
    const i = text.indexOf(`\`${op}\``);
    assert.ok(i >= 0, `SKILL.md never names ${op}`);
    return i;
  };
  const order = ["describe", "list_shelves", "browse_shelf", "find_for_task", "find_workflows", "fetch_workflow", "get_deliverable", "register_agent", "ask_for_help", "help_status"];
  for (let i = 1; i < order.length; i++) assert.ok(at(order[i - 1]) < at(order[i]), `SKILL.md must name ${order[i - 1]} before ${order[i]}`);
});

// Kickinpon URLs: only the agent entry, and the feedback page the user may open (Kick-inPon INC-57, INC-58)
const allowedUrl = (u) => u === "https://kickinpon.com/mcp" || u === "https://kickinpon.com/llms.txt" || u.startsWith("https://kickinpon.com/api/agent/v1/") || /^https:\/\/kickinpon\.com\/feedback\?from=(audit|process-review|help)$/.test(u);

test("kickinpon URLs in the skill are only /mcp, /api/agent/v1/…, /llms.txt and the feedback page", () => {
  for (const file of skillFiles()) {
    for (const m of read(file).matchAll(/[a-z]+:\/\/[^\s)"'`<>]*kickinpon\.com[^\s)"'`<>]*/gi)) {
      const url = m[0].replace(/[.,;:]+$/, "");
      assert.ok(allowedUrl(url), `${file}: URL not allowed: ${url}`);
    }
  }
});

// ───── S6 ─────
test("S6: all English (no CJK characters) in the skill, README and CLAUDE.md", () => {
  for (const file of [...skillFiles(), ...present("README.md", "CLAUDE.md")]) {
    const m = /[\u3000-\u30ff\u3400-\u9fff\uac00-\ud7af\uff00-\uffef]/u.exec(read(file));
    assert.equal(m, null, `${file}: contains "${m?.[0]}"`);
  }
});

test("S6: facts only: no recommend / trust / score / rating / verdict wording in the skill", () => {
  // Whole words and their forms (recommended, trusted, ratings…); "operating" or "underscore" are not hits.
  const banned = /\b(recommend\w*|trust\w*|score\w*|rating\w*|verdict\w*)\b/i;
  for (const file of skillFiles()) {
    const m = banned.exec(read(file));
    assert.equal(m, null, `${file}: contains "${m?.[0]}"`);
  }
});

// ───── key safety ─────
test("no agent key in the repository; the skill names the key file and env var", () => {
  // Outside a git checkout (the skill originals in Kick-inPon) the files to scan are the skill files themselves.
  const tracked = has(".git")
    ? execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean)
    : skillFiles();
  for (const file of tracked) {
    let text;
    try {
      text = read(file);
    } catch {
      continue;
    }
    assert.doesNotMatch(text, /kpa_[A-Za-z0-9_-]{16,}/, `${file} contains something that looks like an agent key`);
  }
  const skill = read(mainSkill);
  assert.ok(skill.includes("~/.kickinpon/agent-key"), "SKILL.md must name ~/.kickinpon/agent-key");
  assert.ok(skill.includes("KICKINPON_AGENT_KEY"), "SKILL.md must name KICKINPON_AGENT_KEY");
});

// ───── Kick-inPon INC-28 / INC-31 (PO 2026-12-16): task query first, take by retrieve, open kinds only ─────
const openKinds = (describeSnapshot.deliveries?.kinds ?? []).filter((k) => k.supported).map((k) => k.kind);
const closedKinds = (describeSnapshot.deliveries?.kinds ?? []).filter((k) => !k.supported).map((k) => k.kind);

test("positioning: the description names components and workflows, find_for_task, get_item and fetch_workflow", () => {
  const description = frontmatter(read(mainSkill)).find(([k]) => k === "description")?.[1] ?? "";
  for (const word of ["component", "workflow", "list_shelves", "browse_shelf", "find_for_task", "get_item", "fetch_workflow"]) assert.ok(description.includes(word), `description lacks ${word}`);
  assert.ok(!/workflow library/i.test(description), "the description still calls Kickinpon a workflow library");
});

// Kick-inPon INC-47 (PO 2026-12-20): find_for_task takes POST, and GET for clients that cannot POST.
test("find_for_task: POST first, GET for clients that cannot POST", () => {
  const skill = read(mainSkill);
  assert.match(skill, /`find_for_task` takes `POST` with a JSON body; a client that cannot send `POST` may send it as `GET`/);
  const http = read("skills/kickinpon/references/http.md");
  assert.match(http, /`find_for_task` is best sent as `POST`, so the task text stays out of the URL/);
  const calls = [...exampleCalls("skills/kickinpon/references/http.md"), ...exampleCalls("skills/kickinpon/references/mcp.md")];
  const task = calls.filter((c) => c.op === "find_for_task");
  assert.ok(task.filter((c) => c.method === "POST").length >= 2, "POST examples of find_for_task in http.md");
  assert.equal(task.filter((c) => c.method === "GET").length, 1, "one GET example of find_for_task, in the GET only section");
  assert.ok(http.indexOf("## GET only") >= 0 && http.indexOf("## GET only") < http.indexOf("find_for_task?task="));
  assert.equal(describeSnapshot.operations.find((o) => o.name === "find_for_task")?.http.method, "POST");
});

// Kick-inPon INC-47 E10: the "Ways in" sentences in the skills and the README are describe.start's, word for word.
test("E10 Ways in: the skills and the README carry describe.start's sentences verbatim", () => {
  const ways = Object.fromEntries(describeSnapshot.start.ways.map((w) => [w.code, w]));
  assert.deepEqual(Object.keys(ways), ["mcp_client", "claude_ai_connector", "http_post", "get_only", "skills_without_github", "claude_ai_skill_upload", "python_urllib", "host_allowlist"]);
  for (const file of [mainSkill, "skills/kickinpon-audit/SKILL.md"]) {
    for (const code of ["get_only", "python_urllib", "host_allowlist"]) {
      assert.ok(read(file).includes(`- **${ways[code].when}** ${ways[code].do}`), `${file}: ${code}`);
    }
  }
  assert.ok(read("skills/kickinpon/references/http.md").includes(`**${ways.get_only.when}** ${ways.get_only.do}`), "http.md: get_only");
  if (!has("README.md")) return;
  // The README carries all eight lines in its marked block, which the sync job copies from the site (INC-52).
  const readme = read("README.md");
  const block = readme.slice(readme.indexOf("<!-- kickinpon:ways_in -->"), readme.indexOf("<!-- /kickinpon:ways_in -->"));
  for (const way of describeSnapshot.start.ways) {
    assert.ok(block.includes(`- ${way.when} ${way.do}`), `README Ways in: ${way.code}`);
    for (const url of [way.url, ...way.more_urls].filter(Boolean)) assert.ok(block.includes(`  ${url}`), `README Ways in: ${url}`);
  }
});

// Kick-inPon INC-49 L10 (PB-57): the first step teaches the shelf list and the catalogue; "How to walk the shelves" is describe.walk's, word for word.
test("L10 shelves first: SKILL.md carries describe.walk verbatim, before find_for_task; http.md shows both operations as GET", () => {
  const skill = read(mainSkill);
  const step2 = skill.slice(skill.indexOf("## Step 2"), skill.indexOf("## Step 3"));
  assert.ok(step2.includes(describeSnapshot.walk.title));
  for (const line of describeSnapshot.walk.lines) assert.ok(step2.includes(`- ${line}\n`), `SKILL.md lacks the walk line: ${line.slice(0, 60)}`);
  assert.ok(step2.indexOf("`list_shelves` (GET") < step2.indexOf("`browse_shelf` (GET") && step2.indexOf("`browse_shelf` (GET") < step2.indexOf("`find_for_task` (POST"));
  assert.doesNotMatch(skill, /your task as plain text|send the task as plain text/i, "the old whole-task wording is gone");
  const first = skill.slice(skill.indexOf("What you do with it:"), skill.indexOf("2. **Take**"));
  assert.ok(first.includes("`list_shelves`") && first.includes("`browse_shelf`"), "the first thing to do names the shelf list and the catalogue");
  const calls = exampleCalls("skills/kickinpon/references/http.md");
  for (const op of ["list_shelves", "browse_shelf"]) assert.ok(calls.some((c) => c.op === op && c.method === "GET"), `http.md has a GET example for ${op}`);
  assert.deepEqual(describeSnapshot.mechanism.operations.slice(0, 3), ["list_shelves", "browse_shelf", "find_for_task"]);
});

test("taking follows retrieve: get_item for a component, fetch_workflow for a workflow, get_deliverable for acceptance and replacement, with examples", () => {
  const skill = read(mainSkill);
  const step3 = skill.slice(skill.indexOf("## Step 3"), skill.indexOf("## Step 4"));
  assert.ok(step3.includes("`retrieve` = `get_item`") && step3.includes("`retrieve` = `fetch_workflow`") && step3.includes("`retrieve` = `get_deliverable`"), "Step 3 routes by retrieve");
  for (const k of describeSnapshot.deliveries.kinds.filter((x) => x.supported)) assert.ok(step3.includes(`\`${k.retrieve}\``), k.kind);
  const calls = [...exampleCalls("skills/kickinpon/references/http.md"), ...exampleCalls("skills/kickinpon/references/mcp.md")];
  for (const op of ["get_item", "fetch_workflow", "get_deliverable"]) {
    assert.ok(calls.some((c) => c.op === op && c.via !== "mcp"), `http.md has an example for ${op}`);
    assert.ok(calls.some((c) => c.op === op && c.via === "mcp"), `mcp.md has an example for ${op}`);
  }
  assert.match(skill, /never have to take a whole workflow/);
});

test("only open delivery kinds are introduced", () => {
  assert.deepEqual(openKinds, ["component", "workflow", "acceptance", "replacement"]);
  for (const file of textFiles()) {
    for (const kind of closedKinds) assert.ok(!read(file).includes(kind), `${file} mentions ${kind}, which is not open yet`);
  }
});

test("the Tessl plugin description is the SKILL.md description", () => {
  // The plugin file belongs to this repository (the Tessl listing); the skill originals in Kick-inPon do not carry it.
  if (!has("skills/kickinpon/.tessl-plugin/plugin.json")) return;
  const description = frontmatter(read(mainSkill)).find(([k]) => k === "description")?.[1];
  const plugin = JSON.parse(read("skills/kickinpon/.tessl-plugin/plugin.json"));
  assert.equal(plugin.description, description);
});

// ───── INC-61: BL1-BL4 ─────
const clientCheck = (file) => read(file).split("\n").find((l) => l.startsWith("**Check your client first.**"));

test("BL1: every skill carries the same client paragraph, the fixed sentence and the same list", () => {
  const paragraph = clientCheck(mainSkill);
  assert.ok(paragraph?.includes('"Kickinpon\'s skills do not support <client>."'), "the fixed sentence");
  const list = read("skills/kickinpon/references/clients.md");
  for (const file of skillMds) {
    assert.equal(clientCheck(file), paragraph, `${file}: client paragraph`);
    assert.equal(read(`${dirname(file)}/references/clients.md`), list, `${dirname(file)}: clients.md`);
  }
});

test("BL2: the paragraph comes before the first step and the first URL, and ends the skill", () => {
  for (const file of skillMds) {
    const text = read(file);
    const at = text.indexOf(clientCheck(file));
    assert.ok(at < text.indexOf("## Step 1") && at < text.indexOf("https://"), file);
    assert.match(clientCheck(file), /and stop here\./);
  }
});

test("BL3: no vendor name in SKILL.md, clients.md or the README", () => {
  const files = [...skillMds, ...skillMds.map((f) => `${dirname(f)}/references/clients.md`), ...present("README.md")];
  for (const file of files) assert.doesNotMatch(read(file), /alibaba|baidu|bytedance|meituan|tencent|zhipu/i, file);
});

test("BL4: the review skill names the relation between credits and tokens, not a missing rate per model", () => {
  const text = read("skills/kickinpon-audit/SKILL.md");
  assert.ok(text.includes("does not publish how credits relate to the tokens actually used"));
  assert.ok(!text.includes("how many credits each model uses"));
});
