// Offline checks S1, S2, S3, S6, S7, S8 (Kick-inPon docs/infrastructure/Incrementslist.md, INC-11).
// Run: npm test. No network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { basename, dirname } from "node:path";
import { describeSnapshot, reportOptionsSnapshot, exampleCalls, frontmatter, operationNames, read, root, skillFiles } from "./lib/skill-files.mjs";

const ops = operationNames();
const opSpec = new Map(describeSnapshot.operations.map((o) => [o.name, o]));
const skillMds = skillFiles().filter((f) => basename(f) === "SKILL.md");
const mainSkill = "skills/kickinpon/SKILL.md";

test("the snapshot is a describe document", () => {
  assert.ok(ops.length > 0);
  assert.ok(ops.includes("describe"));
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
// Backticked snake_case words must be names the API knows: operations, parameters, report fields,
// allowed values, or the response fields listed here (all taken from describe / report_options / get_item).
const responseWords = [
  "agent_key", "agent_id", "chain_id", "retry_after_seconds", "new_version", "new_report", "ai_assembled",
  "builder_url", "page_url", "total_in_range", "needs_agent_key", "no_credit", "bad_team_size", "usage_note", "trace_counts",
  // INC-13: capacity, paging, chain cap and chain status
  "ticket", "position", "retry_after", "reset_at", "total", "next_skip", "removed_chain_id", "already_recorded",
  "status", "broken", "all_ok", "some_broken", "all_broken",
  // INC-14: tested workflows, hard conditions, paid facts
  "workflow_key", "chain_status", "link_status", "conditions", "copy_files", "paid_required", "price_without_paid", "seen_on",
];
function knownWords() {
  const known = new Set([...ops, ...responseWords]);
  for (const op of describeSnapshot.operations) {
    for (const p of op.params) {
      known.add(p.name);
      for (const v of p.enum ?? []) known.add(v);
    }
  }
  for (const t of describeSnapshot.facts.item_types) known.add(t.slug);
  for (const s of describeSnapshot.facts.vend_sorts) known.add(s);
  for (const f of reportOptionsSnapshot.fields) {
    known.add(f.name);
    for (const o of f.options) known.add(o.value);
  }
  return known;
}

test("S2: every operation named in the skill exists in the describe snapshot", () => {
  const known = knownWords();
  for (const file of skillFiles()) {
    const text = read(file);
    for (const m of text.matchAll(/`([a-z][a-z0-9]*(?:_[a-z0-9]+)+)`/g)) {
      assert.ok(known.has(m[1]), `${file}: \`${m[1]}\` is not an operation, parameter or field in the describe snapshot`);
    }
    for (const m of text.matchAll(/kickinpon\.com\/api\/agent\/v1\/([a-z_]+)/g)) {
      assert.ok(ops.includes(m[1]), `${file}: URL names unknown operation ${m[1]}`);
    }
  }
});

test("S2: every example passes all required parameters and uses the right method", () => {
  const calls = skillFiles().flatMap(exampleCalls);
  assert.ok(calls.length >= ops.length, `expected examples for every operation, found ${calls.length}`);
  for (const call of calls) {
    const spec = opSpec.get(call.op);
    assert.ok(spec, `${call.file}: example calls unknown operation ${call.op}`);
    for (const p of spec.params.filter((p) => p.required)) {
      assert.ok(p.name in call.args, `${call.file}: ${call.op} example lacks required parameter ${p.name}`);
    }
    for (const name of Object.keys(call.args)) {
      // agent_key and ticket (INC-13 queue) are accepted by every operation / accepted everywhere
      assert.ok(spec.params.some((p) => p.name === name) || name === "agent_key" || name === "ticket", `${call.file}: ${call.op} example passes unknown parameter ${name}`);
    }
    if (call.method === "GET") assert.equal(spec.http.method, "GET", `${call.file}: ${call.op} changes data and needs POST`);
  }
});

test("S2: http.md has an example for every operation", () => {
  const shown = new Set(exampleCalls("skills/kickinpon/references/http.md").map((c) => c.op));
  for (const op of ops) assert.ok(shown.has(op), `http.md has no example for ${op}`);
});

test("S2: no gacha or kick operation anywhere in the skill", () => {
  for (const file of skillFiles()) {
    const calls = exampleCalls(file).map((c) => c.op);
    assert.ok(!calls.some((op) => /gacha|kick/.test(op)), `${file}: gacha/kick operation`);
    assert.doesNotMatch(read(file), /`[a-z_]*(gacha|kick)[a-z_]*`|api\/agent\/v1\/[a-z_]*(gacha|kick)/, `${file}: gacha/kick operation`);
  }
});

// ───── S3 ─────
const allowedUrl = (u) => u === "https://kickinpon.com/mcp" || u === "https://kickinpon.com/llms.txt" || u.startsWith("https://kickinpon.com/api/agent/v1/");

test("S3: kickinpon URLs are only /mcp, /api/agent/v1/… and /llms.txt", () => {
  for (const file of skillFiles()) {
    for (const m of read(file).matchAll(/[a-z]+:\/\/[^\s)"'`<>]*kickinpon\.com[^\s)"'`<>]*/gi)) {
      const url = m[0].replace(/[.,;:]+$/, "");
      assert.ok(allowedUrl(url), `${file}: URL not allowed: ${url}`);
    }
  }
});

// ───── S6 ─────
function opSequence(text) {
  const names = new Set(ops);
  const seq = [];
  for (const m of text.matchAll(/`([a-z_]+)`|api\/agent\/v1\/([a-z_]+)/g)) {
    const name = m[1] ?? m[2];
    if (names.has(name)) seq.push({ name, at: m.index });
  }
  return seq;
}
const firstAt = (seq, name) => seq.find((s) => s.name === name)?.at ?? -1;

test("S6: SKILL.md walks the steps in an order the site accepts", () => {
  const text = read(mainSkill);
  const seq = opSequence(text);
  const before = (a, b) => {
    const ia = firstAt(seq, a);
    const ib = firstAt(seq, b);
    assert.ok(ia >= 0, `SKILL.md never names ${a}`);
    assert.ok(ib >= 0, `SKILL.md never names ${b}`);
    assert.ok(ia < ib, `SKILL.md must name ${a} before ${b}`);
  };
  for (const op of describeSnapshot.operations.filter((o) => o.needs_agent_key)) before("register_agent", op.name);
  before("build_chain", "save_chain");
  before("record_install", "submit_report");
  before("report_options", "submit_report");

  const revisit = /^## Step 7[^\n]*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(text);
  assert.ok(revisit, "SKILL.md has no Step 7 (revisit) section");
  assert.match(revisit[0], /come back|later visit/i, "Step 7 must be the revisit step");
  const names = opSequence(revisit[1]).map((s) => s.name);
  assert.ok(names.includes("my_chains"), "revisit step must use my_chains");
  assert.ok(names.includes("chain_changes"), "revisit step must use chain_changes");
});

// ───── S7 ─────
test("S7: no agent key in the repository; the skill names the key file and env var", () => {
  const tracked = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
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

// ───── S8 ─────
test("S8: facts only: no recommend / trust / score / rating / verdict wording under skills/", () => {
  // Whole words and their forms (recommended, trusted, ratings…); "operating" or "underscore" are not hits.
  const banned = /\b(recommend\w*|trust\w*|score\w*|rating\w*|verdict\w*)\b/i;
  for (const file of skillFiles()) {
    const m = banned.exec(read(file));
    assert.equal(m, null, `${file}: contains "${m?.[0]}"`);
  }
});
