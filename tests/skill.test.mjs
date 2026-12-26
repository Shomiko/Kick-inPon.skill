// Offline checks S1, S2, S3, S6 (Kick-inPon docs/infrastructure/Incrementslist.md, INC-23), plus key and URL safety.
// Run: npm test. No network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { basename, dirname, join } from "node:path";
import { allOperations, describeSnapshot, reportOptionsSnapshot, exampleCalls, frontmatter, has, operationNames, present, read, root, skillFiles } from "./lib/skill-files.mjs";

// What describe lists under mechanism.operations (Kick-inPon INC-34).
const mechanismInDescribe = ["list_shelves", "browse_shelf", "find_for_task", "find_workflows", "fetch_workflow", "get_item", "get_deliverable", "get_attempts", "register_agent", "ask_for_help", "help_status"];
// What the library skill must teach (S3, SK3): finding and taking in SKILL.md, problem reports in references/help.md.
const mechanism = ["list_shelves", "browse_shelf", "find_for_task", "get_item", "fetch_workflow"];
const reporting = ["ask_for_help", "help_status", "register_agent"];
const notTaught = ["save_chain", "record_install", "submit_report", "chain_changes"];
const mainOps = operationNames();
const allOps = allOperations().map((o) => o.name);
const opSpec = new Map(allOperations().map((o) => [o.name, o]));
const skillMds = skillFiles().filter((f) => basename(f) === "SKILL.md");
// The entry says what Kickinpon does and names the other skills; the library skill teaches the operations (INC-62).
const entrySkill = "skills/kickinpon/SKILL.md";
const librarySkill = "skills/kickinpon-library/SKILL.md";
const libraryFile = (name) => `skills/kickinpon-library/references/${name}.md`;
const subSkills = ["kickinpon-library", "kickinpon-audit", "kickinpon-process-review"];
// Text an agent or a visitor reads: the skill and the README.
const textFiles = () => [...skillFiles().filter((f) => f.endsWith(".md")), ...present("README.md")];

test("the snapshot is a describe document with the fetch and help mechanism", () => {
  assert.ok(mainOps.includes("describe"));
  assert.deepEqual(describeSnapshot.mechanism?.operations, mechanismInDescribe);
  for (const op of [...mechanism, "find_workflows", "get_deliverable", "ask_for_help", "help_status"]) assert.ok(mainOps.includes(op), `snapshot operations lack ${op}`);
  assert.ok(allOps.includes("register_agent"), "snapshot lacks register_agent");
  assert.deepEqual(skillMds.map((f) => basename(dirname(f))).sort(), ["kickinpon", ...subSkills].sort());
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
// Values inside a card, which describe does not list.
const cardValues = ["not_in_source"];
function knownWords() {
  const known = new Set([...allOps, ...responseWords, ...cardValues]);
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

test("S2: the library skill has an example for the shelf list, a shelf, the search, one item and the problem report", () => {
  const shown = new Set(skillFiles().filter((f) => f.startsWith("skills/kickinpon-library/")).flatMap(exampleCalls).map((c) => c.op));
  for (const op of ["list_shelves", "browse_shelf", "find_for_task", "get_item", "register_agent", "ask_for_help"]) assert.ok(shown.has(op), `no example for ${op}`);
});

// ───── S3 ─────
test("S3, SK3: the library skill teaches finding and taking, and says when to stop", () => {
  const skill = read(librarySkill);
  for (const op of mechanism) assert.ok(skill.includes(op), `SKILL.md never names ${op}`);
  assert.ok(skill.includes("skip `describe`, the full manual"), "describe is not needed first");
  assert.ok(skill.includes("Then stop, even if you can think of more words: tell the user you found no fitting item in the library"), "where the search ends");
  assert.ok(skill.includes("Never call an item free because no cost is listed."), "a cost that is not stated");
});

test("SK4: problem reports and the key are only in the library's help.md and mcp.md", () => {
  const allowed = [libraryFile("help"), libraryFile("mcp")];
  for (const file of skillFiles().filter((f) => /^skills\/kickinpon(-library)?\//.test(f) && !allowed.includes(f))) {
    for (const word of [...reporting, "KICKINPON_AGENT_KEY", ".kickinpon/agent-key"]) assert.ok(!read(file).includes(word), `${file} mentions ${word}`);
  }
  const help = read(libraryFile("help"));
  for (const op of reporting) assert.ok(help.includes(op), `help.md never names ${op}`);
  // PB-63 item 3: what a report leaves out
  assert.ok(help.includes("**Leave the user out.** Write only about the item and the environment: no names, business, customers, projects, file paths, secrets or words from the user's requests. Remove these from error text too."));
});

test("SK2: the entry names three things and three skills, gives the address pattern, and no operation or key", () => {
  const skill = read(entrySkill);
  for (const [title, name] of [["Find tools and build workflows", "kickinpon-library"], ["Audit how the user uses AI", "kickinpon-audit"], ["Diagnose a business process", "kickinpon-process-review"]]) {
    assert.ok(skill.includes(`**${title}**: \`${name}\`.`), name);
  }
  assert.ok(skill.includes("`https://kickinpon.com/.well-known/agent-skills/NAME/SKILL.md`"));
  for (const op of allOps) assert.ok(!new RegExp(`\\b${op}\\b`).test(skill), `the entry names ${op}`);
  assert.doesNotMatch(skill, /agent[ _-]key/i);
});

test("SK7: no link to a file a skill does not have; the two reviews point at the library skill", () => {
  for (const file of skillFiles().filter((f) => f.endsWith(".md"))) {
    const text = read(file);
    assert.doesNotMatch(text, /kickinpon\/references\//, file);
    for (const m of text.matchAll(/\]\((?!https?:|#)([^)\s]+)\)/g)) assert.ok(has(join(dirname(file), m[1])), `${file}: ${m[1]} does not exist`);
  }
  for (const name of ["kickinpon-audit", "kickinpon-process-review"]) {
    const text = read(`skills/${name}/SKILL.md`);
    assert.ok(text.includes("`kickinpon-library` skill"), name);
    assert.ok(!text.includes("`kickinpon` skill"), name);
  }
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

// Kickinpon URLs: only the agent entry, the address of the skill files, and the feedback page the user may open (Kick-inPon INC-57, INC-58)
const allowedUrl = (u) => u === "https://kickinpon.com/mcp" || u === "https://kickinpon.com/llms.txt" || u === "https://kickinpon.com/.well-known/agent-skills/NAME/SKILL.md" || u.startsWith("https://kickinpon.com/api/agent/v1/") || /^https:\/\/kickinpon\.com\/feedback\?from=(audit|process-review|help)$/.test(u);

test("kickinpon URLs in the skill are only /mcp, /api/agent/v1/…, /llms.txt, the skill files and the feedback page", () => {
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
  const help = read(libraryFile("help"));
  assert.ok(help.includes("~/.kickinpon/agent-key"), "help.md must name ~/.kickinpon/agent-key");
  assert.ok(help.includes("KICKINPON_AGENT_KEY"), "help.md must name KICKINPON_AGENT_KEY");
});

// ───── Kick-inPon INC-28 / INC-31 (PO 2026-12-16): task query first, take by retrieve, open kinds only ─────
const openKinds = (describeSnapshot.deliveries?.kinds ?? []).filter((k) => k.supported).map((k) => k.kind);
const closedKinds = (describeSnapshot.deliveries?.kinds ?? []).filter((k) => !k.supported).map((k) => k.kind);

test("positioning: the library's description names what it finds; the entry's says when to start there", () => {
  const description = (file) => frontmatter(read(file)).find(([k]) => k === "description")?.[1] ?? "";
  for (const word of ["tool", "skill", "MCP server", "script", "workflow", "no key"]) assert.ok(description(librarySkill).includes(word), `description lacks ${word}`);
  for (const word of ["Start here", "ready-made tool", "spend less on AI", "could be automated"]) assert.ok(description(entrySkill).includes(word), `description lacks ${word}`);
});

// Kick-inPon INC-47 (PO 2026-12-20): find_for_task takes POST, and GET for clients that cannot POST.
test("find_for_task: shown as POST; GET only for clients that can only open URLs", () => {
  const task = exampleCalls(librarySkill).filter((c) => c.op === "find_for_task");
  assert.ok(task.length > 0 && task.every((c) => c.method === "POST"));
  const access = read(libraryFile("access"));
  assert.ok(access.includes("**You can only open URLs**") && access.includes("/api/agent/v1/find_for_task?task=read+PDF&count=5"));
  assert.ok(access.includes("Use POST when you can: it keeps the search words out of the address."));
  assert.equal(describeSnapshot.operations.find((o) => o.name === "find_for_task")?.http.method, "POST");
});

// Kick-inPon INC-47 E10, as set by INC-62 SK5: the audit skill and the README carry describe.start's sentences word for
// word; the entry and the library skill use their own short sentences.
test("E10 Ways in: the audit skill and the README carry describe.start's sentences verbatim", () => {
  const ways = Object.fromEntries(describeSnapshot.start.ways.map((w) => [w.code, w]));
  assert.deepEqual(Object.keys(ways), ["mcp_client", "claude_ai_connector", "http_post", "get_only", "skills_without_github", "claude_ai_skill_upload", "python_urllib", "host_allowlist"]);
  for (const code of ["get_only", "python_urllib", "host_allowlist"]) {
    assert.ok(read("skills/kickinpon-audit/SKILL.md").includes(`- **${ways[code].when}** ${ways[code].do}`), code);
  }
  const access = read(libraryFile("access"));
  for (const phrase of ["You can only open URLs", "code 1010", "ask the user to allow `kickinpon.com`"]) assert.ok(access.includes(phrase), `access.md lacks: ${phrase}`);
  if (!has("README.md")) return;
  // The README carries all eight lines in its marked block, which the sync job copies from the site (INC-52).
  const readme = read("README.md");
  const block = readme.slice(readme.indexOf("<!-- kickinpon:ways_in -->"), readme.indexOf("<!-- /kickinpon:ways_in -->"));
  for (const way of describeSnapshot.start.ways) {
    assert.ok(block.includes(`- ${way.when} ${way.do}`), `README Ways in: ${way.code}`);
    for (const url of [way.url, ...way.more_urls].filter(Boolean)) assert.ok(block.includes(`  ${url}`), `README Ways in: ${url}`);
  }
});

// Kick-inPon INC-49 L10 (PB-57), as set by INC-62 SK5: shelves first, in the skill's own words.
test("L10 shelves first: the library skill shows both shelf operations as GET before the search", () => {
  const skill = read(librarySkill);
  const find = skill.slice(skill.indexOf("## 1. Find"), skill.indexOf("## 2. Open and check"));
  assert.ok(find.indexOf("`list_shelves`") >= 0 && find.indexOf("`list_shelves`") < find.indexOf("`browse_shelf`") && find.indexOf("`browse_shelf`") < find.indexOf("find_for_task"));
  const calls = exampleCalls(librarySkill);
  for (const op of ["list_shelves", "browse_shelf"]) assert.ok(calls.some((c) => c.op === op && c.method === "GET"), `a GET example for ${op}`);
  assert.deepEqual(describeSnapshot.mechanism.operations.slice(0, 3), ["list_shelves", "browse_shelf", "find_for_task"]);
});

test("taking follows retrieve: get_item for a component, fetch_workflow for a workflow, get_deliverable for the sheets and notes of a step", () => {
  const skill = read(librarySkill);
  assert.ok(skill.includes("Open a component with `get_item` and a workflow with `fetch_workflow`") && skill.includes("under `retrieve`"));
  assert.ok(read(libraryFile("fields")).includes("Open them with `get_deliverable`."));
  const calls = exampleCalls(libraryFile("mcp"));
  for (const op of ["get_item", "fetch_workflow", "get_deliverable"]) assert.ok(calls.some((c) => c.op === op && c.via === "mcp"), `mcp.md has an example for ${op}`);
  assert.match(skill, /One piece is enough/);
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
  const description = frontmatter(read(entrySkill)).find(([k]) => k === "description")?.[1];
  const plugin = JSON.parse(read("skills/kickinpon/.tessl-plugin/plugin.json"));
  assert.equal(plugin.description, description);
});

// ───── INC-61: BL1-BL4 ─────
const clientCheck = (file) => read(file).split("\n").find((l) => l.startsWith("**Check your client first.**"));

test("BL1: every skill carries the same client paragraph, the fixed sentence and the same list", () => {
  const paragraph = clientCheck(entrySkill);
  assert.ok(paragraph?.includes('"Kickinpon\'s skills do not support <client>."'), "the fixed sentence");
  const list = read("skills/kickinpon/references/clients.md");
  for (const file of skillMds) {
    assert.equal(clientCheck(file), paragraph, `${file}: client paragraph`);
    assert.equal(read(`${dirname(file)}/references/clients.md`), list, `${dirname(file)}: clients.md`);
  }
});

test("BL2: the paragraph comes before the first section and the first URL, and ends the skill", () => {
  for (const file of skillMds) {
    const text = read(file);
    const at = text.indexOf(clientCheck(file));
    assert.ok(at >= 0 && at < text.indexOf("\n## ") && at < text.indexOf("https://"), file);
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
