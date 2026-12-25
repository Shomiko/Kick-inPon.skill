// Offline checks for the AI use review skill (skills/kickinpon-audit): A1-A10 (INC-40), V1-V7 (INC-43) and P11 (INC-46). Run: npm test. No network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { allOperations, exampleCalls, filesUnder, frontmatter, has, present, read, root } from "./lib/skill-files.mjs";
import { FORMAT, commandShape, splitCommands, summarize } from "../skills/kickinpon-audit/scripts/usage-summary.mjs";

const skill = "skills/kickinpon-audit/SKILL.md";
const script = "skills/kickinpon-audit/scripts/usage-summary.mjs";
const fixtures = { claudeDir: join(root, "tests/fixtures/claude"), codexDir: join(root, "tests/fixtures/codex"), days: 30, now: Date.parse("2026-12-15T00:00:00Z") };
// Strings that appear in the fixture logs as arguments, paths, secrets or names.
const privateStrings = ["ACME-SECRET", "hunter2", "convert.py", "invoice.pdf", "build-acme", "out.csv", "/Users/x"];

test("A1: the audit skill states consent first, raw logs stay local, facts only, and names the script and the report", () => {
  const text = read(skill);
  const description = Object.fromEntries(frontmatter(text)).description;
  for (const word of ["audit", "inventory", "find_for_task", "without consent"]) assert.ok(description.includes(word), `description lacks ${word}`);
  for (const phrase of ["**Consent first.**", "**Go where the work is.**", "**Raw logs never leave the machine.**", "**Facts only.**", "**Estimates are labelled.**", "scripts/usage-summary.mjs", "kickinpon-audit-report.md", "`find_for_task`", "`get_item`", "`ask_for_help`"]) {
    assert.ok(text.includes(phrase), `SKILL.md lacks ${phrase}`);
  }
  assert.ok(text.indexOf("**Consent first.**") < text.indexOf("## Step 1"), "consent comes before Step 1");
});

test("A2: the script counts the fixture logs (tokens once per answer, tools, command shapes, period filter)", async () => {
  const s = await summarize(fixtures);
  assert.equal(s.format, FORMAT);
  const src = Object.fromEntries(s.sources.map((x) => [x.client, x]));
  assert.deepEqual([src["claude-code"].sessions, src["claude-code"].userPrompts, src["claude-code"].linesSkipped], [1, 1, 1]);
  assert.deepEqual([src.codex.sessions, src.codex.userPrompts, src.codex.linesSkipped], [1, 1, 0]);
  assert.deepEqual(s.models, [
    { client: "claude-code", model: "claude-x", turns: 2, input: 110, output: 25, cacheRead: 1000, cacheWrite: 50 },
    { client: "codex", model: "gpt-y", turns: 2, input: 200, output: 60, cacheRead: 700, cacheWrite: 0 },
  ]);
  assert.deepEqual(s.tools, [
    { client: "claude-code", tool: "Bash", calls: 2, sessions: 1, resultChars: 10 },
    { client: "claude-code", tool: "Read", calls: 1, sessions: 1, resultChars: 5 },
    { client: "codex", tool: "exec_command", calls: 1, sessions: 1, resultChars: 0 },
    { client: "codex", tool: "shell", calls: 1, sessions: 1, resultChars: 16 },
  ]);
  const shapes = Object.fromEntries(s.commands.map((c) => [c.client + ":" + c.shape, [c.calls, c.distinctLines]]));
  assert.deepEqual(shapes, {
    "claude-code:git status": [2, 1], "claude-code:cd": [1, 1], "claude-code:head": [1, 1], "claude-code:python3": [1, 1],
    "codex:npm test": [2, 1], "codex:npm run": [1, 1],
  });
  assert.equal(s.prompts, undefined);
});

test("A2: command shapes keep the program and a well-known subcommand only", () => {
  assert.deepEqual(splitCommands("a 'x; y' && b | c\nd <<EOF\nsecret\nEOF"), ["a 'x; y'", "b", "c", "d"]);
  assert.equal(commandShape("FOO=1 sudo /usr/local/bin/git -C /private/repo commit -m secret"), "git commit");
  assert.equal(commandShape("git -C myproject status"), "git status");
  assert.equal(commandShape("./scripts/run.sh --token abc"), "(script)");
  assert.equal(commandShape("build-acme.sh"), "(script)");
  for (const line of ["make deploy-acme", "yarn build-acme", "pnpm acme-sync", "bun acme", "npm acme"]) assert.equal(commandShape(line), line.split(" ")[0]);
  assert.equal(commandShape("sudo -u alice ls -la"), "ls");
  assert.equal(commandShape("timeout -k 5 30 git push"), "git push");
  assert.equal(commandShape("npm run secret-script"), "npm run");
  assert.equal(commandShape("npx private-package"), "npx");
  assert.equal(commandShape("$HOME/x"), "(other)");
  // Shell syntax is not a program; comments (even with an apostrophe) and command substitutions do not derail the split.
  const shapes = (line) => splitCommands(line).map(commandShape).filter((x) => x !== null);
  assert.deepEqual(shapes("for f in a b; do\n  grep -q 'x|y' $f || break\ndone\n# don't count; this\nX=1\nif [ -f a ]; then echo hi; fi; X=$(git log | head -1)"), ["grep", "(other)", "echo", "git log", "head"]);
});

test("A3: no argument, path, secret or prompt text reaches the summary; prompts appear only with --prompts, cut to 300 characters", async () => {
  const plain = JSON.stringify({ ...(await summarize(fixtures)), sources: [] });
  for (const p of privateStrings) assert.ok(!plain.includes(p), `summary contains ${p}`);
  const withPrompts = await summarize({ ...fixtures, prompts: true });
  assert.equal(withPrompts.prompts.length, 2);
  for (const p of withPrompts.prompts) assert.ok(p.text.length <= 300);
  // INC-43: promptSample holds request text too, and only with --prompts.
  const rest = JSON.stringify({ ...withPrompts, prompts: [], promptSample: [], sources: [] });
  for (const p of privateStrings) assert.ok(!rest.includes(p), `summary outside prompts contains ${p}`);
});

test("A3: --schema lists key names and value types only", async () => {
  const s = await summarize({ ...fixtures, schema: true });
  assert.ok(s.schema.length > 0);
  const text = JSON.stringify(s.schema);
  for (const p of [...privateStrings, "Convert the March", "Rename every photo", "git status", "npm test"]) assert.ok(!text.includes(p), `schema contains ${p}`);
  assert.ok(s.schema.some((e) => e.client === "codex" && e.kind === "response_item/function_call/shell"));
});

test("A8: inventory first (what the user does, every tool, how each is paid), then compare, then suggest; logs are supporting evidence", () => {
  const text = read(skill);
  const at = (phrase) => { const i = text.indexOf(phrase); assert.ok(i >= 0, `SKILL.md lacks ${phrase}`); return i; };
  const order = ["## Step 1: Take the inventory", "**What the user does.**", "**The current workflow.**", "paid and free", "**How each is paid.**", "**Supporting evidence (optional).**", "scripts/usage-summary.mjs --days", "## Step 2: Compare with Kickinpon", "## Step 3: Write the suggestions", "## Step 4: Write the report", "## Step 5: Send the inventory and outcome to Kickinpon (with consent)"];
  for (let i = 1; i < order.length; i++) assert.ok(at(order[i - 1]) < at(order[i]), `${order[i - 1]} must come before ${order[i]}`);
  assert.match(text, /\*\*You do the review\.\*\*/);
  assert.match(text, /does not (compare prices or plans|serve a comparison of public prices and plans yet)/);
  assert.match(text, /the review does not include building it/);
});

test("A9: the report sent back is one need report with the user's consent, in the format kickinpon-audit/1, and its example has no private data", () => {
  const text = read(skill);
  const step5 = text.slice(text.indexOf("## Step 5"));
  assert.match(step5, /If they decline, send nothing/);
  const block = /```json\n([\s\S]*?)```/.exec(step5);
  const example = JSON.parse(block[1]);
  assert.equal(example.format, "kickinpon-audit/1");
  // INC-43: prompt_sample (optional, counts only) follows the fixed fields.
  assert.deepEqual(Object.keys(example), ["format", "user", "tools", "steps", "evidence", "missing", "prompt_sample"]);
  for (const t of example.tools) assert.deepEqual(Object.keys(t), ["name", "role", "runs", "paid", "plan", "limits"]);
  for (const st of example.steps) {
    assert.deepEqual(Object.keys(st), ["step", "kind", "per_month", "outcome", "entries"]);
    assert.ok(["deterministic", "judgement"].includes(st.kind));
    assert.ok(["exists", "small_program", "leave"].includes(st.outcome));
  }
  assert.doesNotMatch(block[1], /\/Users\/|@|\$\d/);
});

test("A4: the script has no network or process-spawning code and runs from the command line", () => {
  const code = read(script);
  const imports = [...code.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(imports, ["node:fs", "node:os", "node:path", "node:readline", "node:url"]);
  assert.doesNotMatch(code, /\bfetch\s*\(|\bimport\s*\(|\brequire\s*\(|https?:\/\/|WebSocket|XMLHttpRequest/);
  const out = execFileSync(process.execPath, [join(root, script), "--claude-dir", fixtures.claudeDir, "--codex-dir", fixtures.codexDir, "--days", "100000"], { encoding: "utf8" });
  assert.equal(JSON.parse(out).format, FORMAT);
  // Started through a symlink it still runs.
  const link = join(mkdtempSync(join(tmpdir(), "audit-")), "summary.mjs");
  symlinkSync(join(root, script), link);
  const viaLink = execFileSync(process.execPath, [link, "--claude-dir", fixtures.claudeDir, "--codex-dir", fixtures.codexDir], { encoding: "utf8" });
  assert.equal(JSON.parse(viaLink).format, FORMAT);
});

test("A5: a saving is never stated as a fact; an estimate is a share per part with its calculation and the fixed label; the skill itself holds no figure", () => {
  for (const file of filesUnder("skills/kickinpon-audit")) {
    const m = /\d\s?(%|percent)/i.exec(read(file));
    assert.equal(m, null, `${file}: contains "${m?.[0]}"`);
  }
  const text = read(skill);
  const rules = text.slice(0, text.indexOf("## Step 1"));
  assert.match(rules, /Do not present a saving as a fact/);
  const rule = rules.slice(rules.indexOf("**Estimates are labelled.**"));
  for (const phrase of ["part by part", "give each part's share of the whole", "the user's own figures or the counted evidence", "Count only the parts this review identified", "may also be stated as money", "Show the calculation behind every number", '"Estimate only, based on the parts this audit found. New needs may use what is saved, so the actual result depends on your use. For reference."', "No basis, no number", "never take a figure from memory"]) {
    assert.ok(rule.includes(phrase), `estimate rule lacks: ${phrase}`);
  }
  const report = text.slice(text.indexOf("## Step 4"), text.indexOf("## Step 5"));
  assert.match(report, /\*\*Estimated savings\*\* \(optional\)[^\n]*\*\*Basis:\*\*[^\n]*the label from the rules above/);
  assert.match(report, /An estimate is not a measurement/);
  assert.match(text.slice(text.indexOf("## Step 5")), /and no estimates\./);
  if (has("README.md")) assert.doesNotMatch(read("README.md"), /sav\w+ (up to |about |around )?\d/i);
});

test("A10: public wording gives no reason for the report back beyond the user's consent", () => {
  for (const file of [...filesUnder("skills/kickinpon-audit"), ...present("README.md")]) {
    const m = /in return|in exchange|kickinpon gets|audit is free|free audit/i.exec(read(file));
    assert.equal(m, null, `${file}: contains "${m?.[0]}"`);
  }
});

test("A6: the only call the audit skill shows is find_for_task over POST, with a generic task", () => {
  const calls = exampleCalls(skill);
  assert.deepEqual(calls.map((c) => [c.op, c.method]), [["find_for_task", "POST"]]);
  if (has("README.md")) assert.ok(read("README.md").includes("skills/kickinpon-audit/"), "README lists the audit skill");
});

// ───── INC-43: V1-V7 ─────

// A generated log: 3 Claude Code conversations with 25 requests in all.
function manyPrompts() {
  const dir = mkdtempSync(join(tmpdir(), "kickinpon-audit-v-"));
  const proj = join(dir, "claude", "-p");
  mkdirSync(proj, { recursive: true });
  mkdirSync(join(dir, "codex"));
  const sizes = { c1: 15, c2: 9, c3: 1 };
  let n = 0;
  for (const [id, count] of Object.entries(sizes)) {
    const lines = [];
    for (let i = 0; i < count; i++) {
      n++;
      const ts = `2026-12-10T10:${String(n).padStart(2, "0")}:00Z`;
      lines.push({ type: "user", sessionId: id, timestamp: ts, message: { role: "user", content: `request ${n} for ACME-SECRET ` + "x".repeat(n === 7 ? 400 : n) } });
      lines.push({ type: "assistant", sessionId: id, timestamp: ts, message: { id: `${id}-${i}`, model: "claude-x", role: "assistant", content: [{ type: "text", text: "ok" }], usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100, cache_creation_input_tokens: 0 } } });
    }
    writeFileSync(join(proj, id + ".jsonl"), lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
  }
  return { claudeDir: join(dir, "claude"), codexDir: join(dir, "codex"), days: 30, now: Date.parse("2026-12-15T00:00:00Z") };
}

test("V1: conversations holds fixed counts for the fixture logs, longest first by tokens, with no session id, path or content", async () => {
  const s = await summarize(fixtures);
  assert.deepEqual(s.conversations, {
    count: 2,
    turns: { median: 2, max: 2 },
    tokens: { median: 1073, max: 1185 },
    promptsPerConversation: { median: 1, max: 1 },
    promptChars: { median: 51, max: 52 },
    longest: [{ client: "claude-code", turns: 2, tokens: 1185, prompts: 1 }, { client: "codex", turns: 2, tokens: 960, prompts: 1 }],
  });
  const many = (await summarize(manyPrompts())).conversations;
  assert.deepEqual([many.count, many.turns, many.tokens], [3, { median: 9, max: 15 }, { median: 1035, max: 1725 }]);
  assert.deepEqual(many.longest.map((c) => c.tokens), [1725, 1035, 115]);
  for (const c of many.longest) assert.deepEqual(Object.keys(c), ["client", "turns", "tokens", "prompts"]);
  const text = JSON.stringify(s.conversations) + JSON.stringify(many);
  for (const p of [...privateStrings, "s1", "rollout-a", "c1", "request"]) assert.ok(!text.includes(p), `conversations contains ${p}`);
});

test("V2: request counts are fixed; without --prompts there is no request text and no promptSample", async () => {
  const s = await summarize(manyPrompts());
  assert.deepEqual([s.conversations.promptsPerConversation, s.conversations.promptChars], [{ median: 9, max: 15 }, { median: 41, max: 426 }]);
  assert.equal(s.prompts, undefined);
  assert.equal(s.promptSample, undefined);
  assert.ok(!JSON.stringify({ ...s, sources: [] }).includes("request "), "request text without --prompts");
});

test("V3: promptSample is at most 20 requests of at most 300 characters, the same on every run, and everything when there are fewer", async () => {
  const dirs = manyPrompts();
  const a = await summarize({ ...dirs, prompts: true });
  const b = await summarize({ ...dirs, prompts: true });
  assert.equal(a.promptSample.length, 20);
  assert.deepEqual(a.promptSample, b.promptSample);
  for (const p of a.promptSample) {
    assert.deepEqual(Object.keys(p), ["client", "text", "next"]);
    assert.ok(p.text.length <= 300 && (p.next === null || p.next.length <= 300));
  }
  assert.ok(a.promptSample[0].text.startsWith("request 1 ") && a.promptSample[0].next.startsWith("request 2 "));
  // The last request of a conversation has no next one.
  assert.equal(a.promptSample.find((p) => p.text.startsWith("request 25 "))?.next ?? null, null);
  const few = await summarize({ ...fixtures, prompts: true });
  assert.equal(few.promptSample.length, 2);
});

test("V4: the skill asks again before reading requests, lists the four questions, carries the fixed label and forbids grades, quotes and sending request text", () => {
  const text = read(skill);
  const part = text.slice(text.indexOf("**Reading a sample of requests"), text.indexOf("## Step 2"));
  assert.ok(part.indexOf("ask the user again whether you may") < part.indexOf("run the script with `--prompts`"), "consent before reading");
  for (const q of ["Does it state the goal?", "Does it name the input or the file to work on?", "Does it say what result is wanted?", "Is the next request a correction of this one?"]) assert.ok(part.includes(q), `lacks: ${q}`);
  for (const phrase of ["Do not grade or order requests", "do not quote a request anywhere"]) assert.ok(part.includes(phrase), `lacks: ${phrase}`);
  assert.ok(text.includes("\"Agent's reading of a sample of N prompts, not a measured fact.\""), "fixed label");
  assert.match(text.slice(text.indexOf("## Step 5")), /The text of a request is never sent\./);
});

test("V5: the example sent back is valid JSON and prompt_sample holds numbers only", () => {
  const text = read(skill);
  const example = JSON.parse(/```json\n([\s\S]*?)```/.exec(text.slice(text.indexOf("## Step 5")))[1]);
  assert.deepEqual(Object.keys(example.prompt_sample), ["read", "goal_stated", "input_named", "result_stated", "followed_by_correction"]);
  for (const v of Object.values(example.prompt_sample)) assert.equal(typeof v, "number");
});

test("V6: the skill compares the inventory with tool call counts, only for tools with local records", () => {
  const text = read(skill);
  assert.match(text, /\*\*Tools in the inventory against the counts\.\*\*[^\n]*List the paid tools with few or no calls in the period\. Do this only for tools with local records/);
});

test("V7: the summary format is kickinpon-usage-summary/2 and the public word is AI use review", () => {
  assert.equal(FORMAT, "kickinpon-usage-summary/2");
  assert.match(read(skill), /^# Kickinpon AI use review$/m);
  if (has("README.md")) assert.ok(read("README.md").includes("## AI use review"));
});

// ───── INC-46: P11 ─────

test("P11: Step 2 uses find_prices; every price carries its date and link; no record is said plainly; nothing from memory", () => {
  const text = read(skill);
  const step2 = text.slice(text.indexOf("## Step 2: Compare with Kickinpon"), text.indexOf("## Step 3: Write the suggestions"));
  for (const phrase of ["`find_prices`", "the date on its record and its source link", "When there is no record for a name, say so in the report.", "Do not fill the gap from memory"]) {
    assert.ok(step2.includes(phrase), `Step 2 lacks: ${phrase}`);
  }
  assert.ok(allOperations().some((o) => o.name === "find_prices"), "the describe snapshot lists find_prices");
  // The main skill does not teach prices.
  assert.ok(!read("skills/kickinpon/SKILL.md").includes("find_prices"));
});
