// Offline checks for the AI use review skill (skills/kickinpon-audit): A1-A10 (INC-40), V1-V7 (INC-43), P11 (INC-46) AU1-AU9 (INC-59) and AV1-AV7 (INC-64). Run: npm test. No network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import zlib from "node:zlib";
import { allOperations, exampleCalls, filesUnder, frontmatter, has, present, read, root } from "./lib/skill-files.mjs";
import { loadSqlite } from "../skills/kickinpon-audit/scripts/more-records.mjs";
import { FORMAT, commandShape, splitCommands, summarize } from "../skills/kickinpon-audit/scripts/usage-summary.mjs";

const skill = "skills/kickinpon-audit/SKILL.md";
const script = "skills/kickinpon-audit/scripts/usage-summary.mjs";
const moreRecords = "skills/kickinpon-audit/scripts/more-records.mjs";
const cliArgs = ["--only", "claude-code,codex"];
const fixtures = { claudeDir: join(root, "tests/fixtures/claude"), codexDir: join(root, "tests/fixtures/codex"), only: ["claude-code", "codex"], days: 30, now: Date.parse("2026-12-15T00:00:00Z") };
// Strings that appear in the fixture logs as arguments, paths, secrets or names.
const privateStrings = ["ACME-SECRET", "hunter2", "convert.py", "invoice.pdf", "build-acme", "out.csv", "/Users/x"];

test("A1: the audit skill states consent first, raw logs stay local, facts only, and names the script and the report", () => {
  const text = read(skill);
  const description = Object.fromEntries(frontmatter(text)).description;
  for (const word of ["audit", "inventory", "find_for_task", "without consent"]) assert.ok(description.includes(word), `description lacks ${word}`);
  for (const phrase of ["**Consent first.**", "**Go where the work is.**", "**Raw logs never leave the machine.**", "**Facts only.**", "**Estimates are labelled.**", "scripts/usage-summary.mjs", "kickinpon-audit-report.md", "`find_for_task`", "`get_item`"]) {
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
  const order = ["## Step 1: Take the inventory", "**What the user does.**", "**The current workflow.**", "paid and free", "**How each is paid.**", "**Supporting evidence (optional).**", "scripts/usage-summary.mjs --days", "## Step 2: Compare with Kickinpon", "## Step 3: Write the suggestions", "## Step 4: Write the report", "## Step 5: Give the user the report"];
  for (let i = 1; i < order.length; i++) assert.ok(at(order[i - 1]) < at(order[i]), `${order[i - 1]} must come before ${order[i]}`);
  assert.match(text, /\*\*You do the review\.\*\*/);
  assert.match(text, /does not (compare prices or plans|serve a comparison of public prices and plans yet)/);
  assert.match(text, /the review does not include building it/);
});

test("A9: the report stays with the user: no send step, no report format, no agent key", () => {
  const text = read(skill);
  const step5 = text.slice(text.indexOf("## Step 5"));
  assert.match(step5, /The report belongs to the user\. Kickinpon does not collect it: do not send it, or any part of it, to Kickinpon\./);
  assert.match(step5, /The review ends here\./);
  // INC-58 KF8: the feedback page is offered once, never opened or clicked for the user
  assert.ok(step5.includes("https://kickinpon.com/feedback?from=audit"));
  for (const s of ["give the user this text once, in their language", "Do not open the page or click for them, and do not wait for an answer.", "If no user is present, put the text at the end of the report."]) assert.ok(step5.includes(s), s);
  for (const p of ["ask_for_help", "register_agent", "help_status", "kickinpon-audit/1", "agent key", "```json"]) assert.ok(!text.includes(p), `SKILL.md contains ${p}`);
  assert.match(text, /what stays on their machine \(everything you collect\)/);
  assert.match(text, /\*\*What was sent\*\*: the exact sentences sent to Kickinpon to search\./);
});

test("A4: the script has no network or process-spawning code and runs from the command line", () => {
  const code = read(script);
  const imports = [...code.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(imports, ["./more-records.mjs", "node:buffer", "node:fs", "node:os", "node:path", "node:readline", "node:stream", "node:url", "node:zlib"]);
  const more = read(moreRecords);
  assert.deepEqual([...more.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]).sort(), ["node:fs", "node:os", "node:path", "node:util"]);
  // The one module loaded another way is Node's own SQLite reader, which older Node versions do not have.
  assert.deepEqual([...(code + more).matchAll(/getBuiltinModule\?\.\("([^"]+)"\)/g)].map((m) => m[1]), ["node:sqlite"]);
  assert.equal((code + more).split("getBuiltinModule").length, 2);
  for (const text of [code, more]) assert.doesNotMatch(text, /\bfetch\s*\(|\bimport\s*\(|\brequire\s*\(|https?:\/\/|WebSocket|XMLHttpRequest/);
  const out = execFileSync(process.execPath, [join(root, script), "--claude-dir", fixtures.claudeDir, "--codex-dir", fixtures.codexDir, ...cliArgs, "--days", "100000"], { encoding: "utf8" });
  assert.equal(JSON.parse(out).format, FORMAT);
  // Started through a symlink it still runs.
  const link = join(mkdtempSync(join(tmpdir(), "audit-")), "summary.mjs");
  symlinkSync(join(root, script), link);
  const viaLink = execFileSync(process.execPath, [link, "--claude-dir", fixtures.claudeDir, "--codex-dir", fixtures.codexDir, ...cliArgs], { encoding: "utf8" });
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
  return { claudeDir: join(dir, "claude"), codexDir: join(dir, "codex"), only: ["claude-code", "codex"], days: 30, now: Date.parse("2026-12-15T00:00:00Z") };
}

test("V1: conversations holds fixed counts for the fixture logs, longest first by tokens, with no session id, path or content", async () => {
  const s = await summarize(fixtures);
  assert.deepEqual(s.conversations, {
    count: 2,
    totalTokens: 2145,
    subagents: { count: 0, tokens: 0, share: 0, notKnownFor: ["codex"] },
    turns: { median: 2, max: 2 },
    tokens: { median: 1073, max: 1185 },
    promptsPerConversation: { median: 1, max: 1 },
    promptChars: { median: 51, max: 52 },
    longest: [{ client: "claude-code", turns: 2, tokens: 1185, share: 0.552, prompts: 1, subagents: { count: 0, tokens: 0 }, models: [{ model: "claude-x", tokens: 1185 }] }, { client: "codex", turns: 2, tokens: 960, share: 0.448, prompts: 1, subagents: null, models: [{ model: "gpt-y", tokens: 960 }] }],
  });
  const many = (await summarize(manyPrompts())).conversations;
  assert.deepEqual([many.count, many.turns, many.tokens], [3, { median: 9, max: 15 }, { median: 1035, max: 1725 }]);
  assert.deepEqual(many.longest.map((c) => c.tokens), [1725, 1035, 115]);
  for (const c of many.longest) assert.deepEqual(Object.keys(c), ["client", "turns", "tokens", "share", "prompts", "subagents", "models"]);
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

test("V4: the skill asks again before reading requests, lists the four questions, carries the fixed label and forbids grades and quotes", () => {
  const text = read(skill);
  const part = text.slice(text.indexOf("**Reading a sample of requests"), text.indexOf("## Step 2"));
  assert.ok(part.indexOf("ask the user again whether you may") < part.indexOf("run the script with `--prompts`"), "consent before reading");
  for (const q of ["Does it state the goal?", "Does it name the input or the file to work on?", "Does it say what result is wanted?", "Is the next request a correction of this one?"]) assert.ok(part.includes(q), `lacks: ${q}`);
  for (const phrase of ["Do not grade or order requests", "do not quote a request anywhere"]) assert.ok(part.includes(phrase), `lacks: ${phrase}`);
  assert.ok(text.includes("\"Agent's reading of a sample of N prompts, not a measured fact.\""), "fixed label");
});

test("V6: the skill compares the inventory with tool call counts, only for tools with local records", () => {
  const text = read(skill);
  assert.match(text, /\*\*Tools in the inventory against the counts\.\*\*[^\n]*List the paid tools with few or no calls in the period\. Do this only for tools with local records/);
});

test("V7: the summary format is kickinpon-usage-summary/4 and the public word is AI use review", () => {
  assert.equal(FORMAT, "kickinpon-usage-summary/4");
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

// ───── INC-59: AU1-AU9 ─────

const between = (text, from, to) => { const a = text.indexOf(from); assert.ok(a >= 0, `lacks ${from}`); const b = text.indexOf(to, a); assert.ok(b > a, `lacks ${to} after ${from}`); return text.slice(a, b); };
const includesAll = (text, phrases, where) => { for (const p of phrases) assert.ok(text.includes(p), `${where} lacks: ${p}`); };

test("AU1: no file writing, no command line and no sending each have a way through; the three questions end after at most two pages", () => {
  const text = read(skill);
  includesAll(between(text, "**Every step has a way through.**", "## Step 1"), ["**You cannot write files**: write the report in the conversation.", "**You have no command line**: skip the script.", "**You cannot send requests**: skip the lookups in Step 2", "The review ends with the report."], "the ways through");
  includesAll(between(text, "**Three questions for every tool.**", "**Supporting evidence (optional).**"), ["split by model? By conversation? Does it show cost or quota?", "at most two pages", "If you cannot browse, skip this.", "\"the user's word only\" for that tool and go on"], "the three questions");
  // A tool nobody named here is "not checked", never "no records" without a look.
  includesAll(text, ["Write \"no records\" only after you looked where that tool keeps them and found none.", "write \"records not checked\" and use the user's word", "were read, were looked for and not found, or were not checked"], "unknown tools");
  assert.ok(read("skills/kickinpon-audit/references/usage-records.md").includes("| WorkBuddy |"));
  // Credits: no cost or saving without the vendor's published rate, and the rest of the report stays.
  includesAll(text, ["Never put a model's API price in their place", "do not assess cost or savings for that tool", "its vendor does not publish how credits relate to the tokens actually used", "write \"relation between credits and tokens not checked\" instead", "the suggestions for that tool stay in the report"], "credits");
  assert.ok(has("skills/kickinpon-audit/references/usage-records.md") && text.includes("(references/usage-records.md)"));
});

test("AU2: records come before questions; the work and model table has five columns; the comparison records three things and the user decides", () => {
  const text = read(skill);
  assert.match(text, /first ask which tools the user has, then, with consent, read the records those tools keep, then ask only for what the records do not show/);
  const part = between(text, "**Which work goes to which model.**", "## Step 2");
  includesAll(part, ["five columns: **work, tool, model, how it is paid, evidence**", "Do not say which model to use."], "the table");
  assert.ok(part.indexOf("`--titles`") < part.indexOf("Otherwise ask the user"), "records before the user's word");
  includesAll(between(text, "**How to measure a change**", "**What was sent**"), ["same input to both models", "what it cost, whether it was finished, and how many rounds of correction it took", "The user decides"], "the comparison");
});

test("AU3: the report opens with one page in plain words, without tokens, scripts, percentages or advice to switch", () => {
  const report = between(read(skill), "## Step 4: Write the report", "## Step 5");
  assert.match(report, /1\. \*\*In short\*\*: at most one page[^\n]*no tokens, no scripts, no advice to change tools or settings/);
  // The sample reports live in the public repository only.
  if (has("examples")) {
    const files = filesUnder("examples").filter((f) => f.endsWith(".md") && !f.endsWith("README.md"));
    assert.equal(files.length, 3);
    for (const file of files) {
      const text = read(file);
      assert.match(text.slice(0, 400), /made[- ]up/i, `${file} says it is made up`);
      assert.doesNotMatch(between(text, "## 1. In short", "## 2."), /token|script|switch|percent|%/i, file);
    }
  }
});

test("AU4: counting and reading words are two consents, the model service is named, and no sign-in data is read", () => {
  const rules = between(read(skill), "Rules for the whole review:", "## Step 1");
  includesAll(rules, ["**Counting and reading are two consents.**", "Ask again before you read any words", "go to the model service behind this agent", "A user who agrees only to counting still gets a full review.", "Do not read login tokens, cookies or passwords"], "the rules");
});

const sampleNow = Date.parse("2026-12-15T00:00:00Z");
const at = (minute) => Date.parse("2026-12-10T10:00:00Z") + minute * 60000;
const isoAt = (minute) => new Date(at(minute)).toISOString();
const newDir = (...parts) => { const dir = join(mkdtempSync(join(tmpdir(), "kickinpon-audit-au-")), ...parts); mkdirSync(dir, { recursive: true }); return dir; };
const jsonLines = (list) => list.map((o) => JSON.stringify(o)).join("\n") + "\n";
const secret = "ACME-SECRET hunter2 /Users/x/private.txt";
const totals = (s) => Object.fromEntries(s.models.map((m) => [m.model, m.input + m.output + m.cacheRead + m.cacheWrite]));

test("AU5: a Codex conversation that changes models gives each model its own tokens, also when it began before the period", async () => {
  const dir = newDir();
  const count = (minute, input, output) => ({ timestamp: isoAt(minute), type: "event_msg", payload: { type: "token_count", info: { total_token_usage: { input_tokens: input, cached_input_tokens: 0, output_tokens: output } } } });
  const lines = [
    { timestamp: isoAt(0), type: "turn_context", payload: { model: "model-a" } },
    { timestamp: isoAt(1), type: "event_msg", payload: { type: "user_message", message: "first" } },
    count(2, 6000, 1000), count(3, 9000, 1000), count(3, 9000, 1000),
    { timestamp: isoAt(4), type: "turn_context", payload: { model: "model-b" } },
    count(5, 9150, 1050),
  ];
  writeFileSync(join(dir, "rollout-b.jsonl"), jsonLines(lines));
  const run = (days) => summarize({ codexDir: dir, only: ["codex"], days, now: sampleNow });
  const s = await run(30);
  assert.deepEqual(totals(s), { "model-a": 10000, "model-b": 200 });
  assert.deepEqual(s.conversations.longest[0].models, [{ model: "model-a", tokens: 10000 }, { model: "model-b", tokens: 200 }]);
  // The period starts between the two models: only what was used inside it counts.
  assert.deepEqual(totals(await run((sampleNow - at(4.5)) / 86400000)), { "model-b": 200 });
});

/** One made-up sample per further format; in each, one conversation changes models. */
function moreSamples(sqlite) {
  const dirs = {};
  // Cline, Roo Code, Kilo Code extension: the model on the entry, by the time of the history message, and by its position.
  const task = (client, modelInfo, timed) => {
    const dir = newDir("tasks", "t1");
    const request = (minute, model, input) => ({ ts: at(minute), type: "say", say: "api_req_started", text: JSON.stringify({ request: secret, tokensIn: input, tokensOut: 10, cacheReads: 5, cacheWrites: 1 }), ...(modelInfo ? { modelInfo: { modelId: model } } : {}) });
    writeFileSync(join(dir, "ui_messages.json"), JSON.stringify([{ ts: at(0), type: "say", say: "text", text: `Fix the login ${secret}` }, request(1, "model-a", 100), request(3, "model-b", 200), { ts: at(4), type: "say", say: "user_feedback", text: "again" }]));
    const history = (minute, model) => ({ role: "user", ...(timed ? { ts: at(minute) } : {}), content: [{ type: "text", text: `${secret} <model>${model}</model>` }] });
    if (!modelInfo) writeFileSync(join(dir, "api_conversation_history.json"), JSON.stringify([history(1.1, "model-a"), { role: "assistant", content: secret }, history(3.1, "model-b")]));
    dirs[client] = join(dir, "..", "..");
  };
  task("cline", true, false);
  task("roo-code", false, true);
  task("kilo-code", false, false);
  // Gemini CLI: one file per format; the second writes a message twice, the last one counts.
  const chats = newDir("project", "chats");
  const answer = (id, minute, model, input) => ({ id, timestamp: isoAt(minute), type: "gemini", model, content: secret, tokens: { input, output: 10, cached: 50, thoughts: 5, tool: 0, total: input + 15 } });
  writeFileSync(join(chats, "session-1.json"), JSON.stringify({ sessionId: "g1", messages: [{ id: "u", timestamp: isoAt(0), type: "user", content: [{ text: `Fix the login ${secret}` }] }, answer("a", 1, "model-a", 101), answer("b", 2, "model-b", 201)] }));
  writeFileSync(join(chats, "session-2.jsonl"), jsonLines([{ sessionId: "g2", startTime: isoAt(5) }, { id: "u", timestamp: isoAt(5), type: "user", content: "second" }, answer("a", 6, "model-a", 60), answer("a", 6, "model-a", 185)]));
  dirs["gemini-cli"] = join(chats, "..", "..");
  if (!sqlite) return dirs;
  const database = (path, statements) => { const db = new sqlite.DatabaseSync(path); for (const [sql, ...rows] of statements) { if (!rows.length) db.exec(sql); for (const r of rows) db.prepare(sql).run(...r); } db.close(); };
  const message = (role, model, input) => JSON.stringify(role === "user" ? { role } : { role, modelID: model, tokens: { input, output: 10, reasoning: 5, cache: { read: 1, write: 0 } } });
  const old = [
    ["CREATE TABLE session (id TEXT, parent_id TEXT, title TEXT); CREATE TABLE message (id TEXT, session_id TEXT, time_created INTEGER, data TEXT); CREATE TABLE part (id TEXT, message_id TEXT, data TEXT)"],
    ["INSERT INTO session VALUES (?,?,?)", ["s1", null, `Fix the login ${secret}`], ["s2", "s1", "helper"]],
    ["INSERT INTO message VALUES (?,?,?,?)", ["m1", "s1", at(0), message("user")], ["m2", "s1", at(1), message("assistant", "model-a", 100)], ["m3", "s2", at(2), message("assistant", "model-b", 200)]],
    ["INSERT INTO part VALUES (?,?,?)", ["p1", "m1", JSON.stringify({ type: "text", text: `Fix it ${secret}` })], ["p2", "m1", JSON.stringify({ type: "text", text: "added by the tool", synthetic: true })]],
  ];
  const kilo = newDir();
  database(join(kilo, "kilo.db"), old);
  dirs.kilo = kilo;
  // OpenCode after its upgrade: the old tables stay, the new ones repeat a message and add one.
  const opencode = newDir();
  const v2 = (model, input) => JSON.stringify({ model: { id: model, providerID: "p" }, tokens: { input, output: 10, reasoning: 5, cache: { read: 1, write: 0 } } });
  database(join(opencode, "opencode.db"), [...old,
    ["CREATE TABLE session_v2 (id TEXT, parent_id TEXT, title TEXT); CREATE TABLE session_message (id TEXT, session_id TEXT, type TEXT, seq INTEGER, time_created INTEGER, data TEXT)"],
    ["INSERT INTO session_v2 VALUES (?,?,?)", ["s1", null, `Fix the login ${secret}`]],
    ["INSERT INTO session_message VALUES (?,?,?,?,?,?)", ["m2", "s1", "assistant", 1, at(1), v2("model-a", 100)], ["m4", "s1", "assistant", 2, at(3), v2("model-b", 300)]],
  ]);
  dirs.opencode = opencode;
  const copilot = newDir();
  database(join(copilot, "session-store.db"), [
    ["CREATE TABLE sessions (id TEXT, summary TEXT); CREATE TABLE assistant_usage_events (id INTEGER, session_id TEXT, model TEXT, input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER, created_at TEXT)"],
    ["INSERT INTO sessions VALUES (?,?)", ["c1", `Fix the login ${secret}`]],
    ["INSERT INTO assistant_usage_events VALUES (?,?,?,?,?,?,?,?)", [1, "c1", "model-a", 100, 10, 40, 10, "2026-12-10 10:00:00"], [2, "c1", "model-b", 200, 10, 0, 0, "2026-12-10 10:05:00"], [3, "c1", "model-b", 999, 10, 0, 0, "2026-10-01 10:05:00"]],
  ]);
  dirs["copilot-cli"] = copilot;
  return dirs;
}

const expectedTotals = {
  cline: { "model-a": 116, "model-b": 216 }, "roo-code": { "model-a": 116, "model-b": 216 }, "kilo-code": { "model-a": 116, "model-b": 216 },
  "gemini-cli": { "model-a": 316, "model-b": 216 },
  kilo: { "model-a": 116, "model-b": 216 }, opencode: { "model-a": 116, "model-b": 532 }, "copilot-cli": { "model-a": 110, "model-b": 210 },
};
const databases = ["kilo", "opencode", "copilot-cli"];

test("AU6: each further format gives the models, conversations and tokens written down beforehand, also when a conversation changes models", async () => {
  const sqlite = loadSqlite();
  const dirs = moreSamples(sqlite);
  for (const client of Object.keys(dirs)) {
    const s = await summarize({ only: [client], dirs, days: 30, now: sampleNow });
    assert.deepEqual(totals(s), expectedTotals[client], client);
    assert.equal(s.conversations.count, client === "gemini-cli" ? 2 : 1, client);
    assert.deepEqual([s.sources[0].tested, s.sources[0].notRead], ["made-up samples only", null], client);
    assert.equal(s.conversations.longest[0].models.length, 2, client);
  }
  // A task that began before the period: only what falls inside it counts, with its own model and the task's title.
  const old = newDir("tasks", "t1");
  const entry = (ts, tokensIn, model) => ({ ts, type: "say", say: "api_req_started", text: JSON.stringify({ tokensIn }), ...(model ? { modelInfo: { modelId: model } } : {}) });
  const september = Date.parse("2026-09-01T00:00:00Z");
  writeFileSync(join(old, "ui_messages.json"), JSON.stringify([{ ts: september, type: "say", say: "text", text: "Long task" }, entry(september, 50000, "model-a"), entry(at(0), 100)]));
  for (const client of ["cline", "roo-code", "kilo-code"]) {
    const s = await summarize({ only: [client], dirs: { [client]: join(old, "..", "..") }, days: 30, now: sampleNow, titles: true });
    assert.deepEqual([totals(s), s.sources[0].first, s.sources[0].userPrompts, s.titles.list[0].title], [{ "model-a": 100 }, isoAt(0), 0, "Long task"], client);
  }
  // Without Node's SQLite reader the run ends normally and says what was not read.
  const dir = newDir();
  writeFileSync(join(dir, "kilo.db"), "");
  writeFileSync(join(dir, "opencode.db"), "");
  writeFileSync(join(dir, "session-store.db"), "");
  const without = await summarize({ only: databases, dirs: Object.fromEntries(databases.map((c) => [c, dir])), sqlite: null, now: sampleNow });
  for (const src of without.sources) assert.match(src.notRead, /needs Node 22\.13 or later/, src.client);
  assert.deepEqual(without.models, []);
  // A file that is not the expected database does not stop the run either.
  if (sqlite) {
    writeFileSync(join(dir, "kilo.db"), "not a database ".repeat(100));
    assert.match((await summarize({ only: ["kilo"], dirs: { kilo: dir }, now: sampleNow })).sources[0].notRead, /could not be read/);
  }
});

test("AU7: --table adds up the named columns and lists the columns when a name is wrong", async () => {
  const dir = newDir();
  const a = join(dir, "a.csv");
  const b = join(dir, "b.csv");
  writeFileSync(a, '\uFEFFDate,User,Model,"Total Tokens",Cost\r\n2026-12-01T08:00:00Z,x,model-a,"1,000",$0.10\r\n2026-12-03T08:00:00Z,x,model-b,50,Included\r\n2026-12-02T08:00:00Z,"x, ""y""",model-a,500,$0.05\r\n');
  writeFileSync(b, "Modell;Verbrauch\nmodel-a;7\nmodel-c;9\n");
  const first = (await summarize({ table: { file: a, model: "Model", usage: "Total Tokens", cost: "Cost", date: "Date" } }));
  assert.deepEqual(first.sources, [], "a table alone reads no tool records");
  assert.deepEqual([first.table.rows, first.table.first, first.table.last], [3, "2026-12-01", "2026-12-03"]);
  assert.deepEqual(first.table.models, [{ model: "model-a", rows: 2, usage: 1500, rowsWithoutUsage: 0, cost: 0.15, rowsWithoutCost: 0 }, { model: "model-b", rows: 1, usage: 50, rowsWithoutUsage: 0, cost: 0, rowsWithoutCost: 1 }]);
  assert.deepEqual((await summarize({ table: { file: b, model: "Modell", usage: "Verbrauch" } })).table.models.map((m) => [m.model, m.usage]), [["model-c", 9], ["model-a", 7]]);
  // Decimal commas: what the cost column shows also settles 1.234 in the usage column.
  const numbers = async (name, text, cost) => {
    writeFileSync(join(dir, name), text);
    const { table } = await summarize({ table: { file: join(dir, name), model: "m", usage: "u", ...(cost ? { cost: "c" } : {}) } });
    return [table.decimalMark, table.unclearNumbers, table.models[0].usage, table.models[0].rowsWithoutUsage, table.models[0].cost];
  };
  assert.deepEqual(await numbers("c.csv", "m;u;c\na;1.234;0,10\na;2.000;1,50 €\n", true), [",", 0, 3234, 0, 1.6]);
  assert.deepEqual(await numbers("d.csv", "m;u\na;1.234.567\na;1.234,5\n"), [",", 0, 1235801.5, 0, undefined]);
  assert.deepEqual(await numbers("e.csv", 'm,u\na,"1,234"\na,"2,000"\n'), [".", 0, 3234, 0, undefined]);
  assert.deepEqual(await numbers("f.csv", "m;u\na;1.234\na;7\n"), [null, 1, 7, 1, undefined], "nothing in the table says what 1.234 means");
  assert.deepEqual(await numbers("g.csv", "m;u;c\na;1.234;0,10\na;5;0.20\n", true), [null, 1, 5, 1, 0.3], "a table with both marks");
  await assert.rejects(summarize({ table: { file: b, model: "Model", usage: "Verbrauch" } }), /No column "Model".*Modell, Verbrauch/);
});

function chatSamples() {
  const dir = newDir();
  const node = (role, text, model) => ({ message: { author: { role }, create_time: 1, content: { parts: [text] }, metadata: model ? { model_slug: model } : {} } });
  mkdirSync(join(dir, "chatgpt"));
  writeFileSync(join(dir, "chatgpt", "conversations.json"), JSON.stringify([
    { id: "1", title: `Trip plan ${secret}`, create_time: at(0) / 1000, mapping: { a: node("user", secret), b: node("assistant", "x", "model-a"), c: node("assistant", "x", "model-b") } },
    { id: "2", title: "", create_time: Date.parse("2026-11-05T00:00:00Z") / 1000, mapping: { r: { message: null }, a: node("user", "Untitled request"), b: node("assistant", "x", "model-a") } },
  ]));
  writeFileSync(join(dir, "chatgpt", "user.json"), JSON.stringify({ email: secret }));
  mkdirSync(join(dir, "claude"));
  writeFileSync(join(dir, "claude", "conversations.json"), JSON.stringify([{ uuid: "1", name: "Letter", created_at: isoAt(0), chat_messages: [{ sender: "human", text: secret }] }]));
  mkdirSync(join(dir, "gemini"));
  const record = (link, minute, extra) => ({ header: "Gemini Apps", titleUrl: link ? `https://gemini.google.com/app/${link}` : undefined, time: isoAt(minute), products: ["Gemini Apps"], ...extra });
  writeFileSync(join(dir, "gemini", "MyActivity.json"), JSON.stringify([record("c/z1", 5, { title: "Used Gemini Apps", details: [{ name: "Request", value: "later" }] }), record("c/z1", 1, { title: "Used Gemini Apps", details: [{ name: "Request", value: "Recipe ideas" }] }), record(null, 2, { title: "Prompted Convert units" })]));
  return dir;
}

test("AU7: --chats counts the three exports; titles appear only with --titles, for chats and for coding tools", async () => {
  const chats = chatSamples();
  const plain = await summarize({ chats });
  const by = Object.fromEntries(plain.chats.sources.map((x) => [x.client, x]));
  assert.deepEqual([by["chatgpt-export"].conversations, by["claude-export"].conversations, by["gemini-export"].conversations], [2, 1, 2]);
  assert.deepEqual([by["gemini-export"].requests, by["gemini-export"].withoutConversationLink], [3, 1]);
  assert.deepEqual(by["chatgpt-export"].models, [{ model: "model-a", conversations: 2, answers: 2 }, { model: "model-b", conversations: 1, answers: 1 }]);
  assert.deepEqual(by["chatgpt-export"].months, [{ month: "2026-11", conversations: 1 }, { month: "2026-12", conversations: 1 }]);
  assert.deepEqual([plain.chats.filesRead, plain.chats.filesNotRead], [3, 1]);
  assert.equal(plain.titles, undefined);
  for (const t of ["Trip plan", "Letter", "Recipe", "Convert", "Untitled", "ACME"]) assert.ok(!JSON.stringify(plain).includes(t), `${t} without --titles`);
  const titled = (await summarize({ chats, titles: true })).titles;
  assert.deepEqual([titled.conversations, titled.listed], [5, 5]);
  assert.deepEqual(titled.list.map((t) => t.title.slice(0, 16)).sort(), ["Convert units", "Letter", "Recipe ideas", "Trip plan ACME-S", "Untitled request"]);
  // Coding tools: every conversation has its title, models and tokens.
  const dirs = moreSamples(loadSqlite());
  const tools = (await summarize({ only: Object.keys(dirs), dirs, titles: true, now: sampleNow })).titles;
  assert.equal(tools.listed, Object.keys(dirs).length + 1);
  for (const t of tools.list) assert.ok(t.title && t.title.length <= 100 && t.models.length > 0 && t.tokens > 0, JSON.stringify(t));
  // More than 200 conversations: 200 at even intervals, the same ones every time.
  const many = newDir();
  writeFileSync(join(many, "conversations.json"), JSON.stringify(Array.from({ length: 450 }, (_, i) => ({ uuid: String(i), name: `Title ${i}`, created_at: isoAt(i), chat_messages: [] }))));
  const list = (await summarize({ chats: many, titles: true })).titles;
  assert.deepEqual([list.conversations, list.listed, list.list[0].title, list.list[199].title], [450, 200, "Title 0", "Title 447"]);
});

test("AU8: arguments, paths and secrets in the further records do not reach the summary; it starts no other program", async () => {
  const dirs = moreSamples(loadSqlite());
  const s = await summarize({ only: Object.keys(dirs), dirs, now: sampleNow, days: 30 });
  const text = JSON.stringify({ ...s, sources: [] });
  for (const p of ["ACME", "hunter2", "/Users/x", "Fix the login"]) assert.ok(!text.includes(p), `summary contains ${p}`);
  for (const file of [script, moreRecords]) assert.doesNotMatch(read(file), /child_process|worker_threads|node:(net|http|https|dns|tls)/);
  await assert.rejects(summarize({ only: ["unknown-tool"] }), /Unknown tool: unknown-tool\. Known: claude-code/);
});

test("AU9: the third-party command is the fixed one", () => {
  const text = read(skill);
  const lines = text.split("\n").filter((l) => /\btokscale\b/.test(l)).map((l) => l.trim());
  assert.deepEqual(lines, ["npx tokscale@4.27.2 models --json --offline --group-by client,session,model"]);
  assert.doesNotMatch(text, /tokscale\S* (login|submit|sync)/);
  assert.match(text, /only if the user agrees, separately, to run a third-party program/);
});

// ───── INC-64: AV1-AV7 ─────

// The bytes of a made-up protobuf message: a number becomes a varint, a text, bytes or a list of fields a part with its length.
const varint = (n) => { const out = []; while (n > 127) { out.push((n % 128) | 128); n = Math.floor(n / 128); } return [...out, n]; };
const proto = (...fields) => Buffer.concat(fields.map(([number, value]) => {
  // -1 is written as ten bytes, the number just below 2^64.
  if (value === -1) return Buffer.from([...varint(number * 8), ...Array(9).fill(255), 1]);
  if (typeof value === "number") return Buffer.from([...varint(number * 8), ...varint(value)]);
  const bytes = Array.isArray(value) ? proto(...value) : Buffer.from(value);
  return Buffer.concat([Buffer.from([...varint(number * 8 + 2), ...varint(bytes.length)]), bytes]);
}));

/** Antigravity: conversation a changes models, was shortened once and starts subagent b; c is a copy of a with one answer of its own; d ended before the period; e, in the folder of another app, is a copy of c, next to a second file of b. */
function antigravitySample(sqlite) {
  const home = newDir("antigravity");
  const app = join(home, "antigravity");
  const dir = join(app, "conversations");
  const other = join(home, "antigravity-ide", "conversations");
  for (const d of [dir, other]) mkdirSync(d, { recursive: true });
  const seconds = (minute) => [[1, at(minute) / 1000]];
  const usage = (id, input) => [[2, input], [3, 20], [5, 1000], [9, 15], [10, 5], [11, id]];
  const answer = (id, model, input, step, more = [], minute = null) => proto([1, [[4, usage(id, input)], ...(minute === null ? [] : [[9, [[4, seconds(minute)]]]]), [19, model], [21, model], ...more]], [2, Buffer.from(varint(step))]);
  const make = (id, about, answers, steps, folder = dir) => {
    const db = new sqlite.DatabaseSync(join(folder, `${id}.db`));
    db.exec("CREATE TABLE gen_metadata (idx INTEGER, data BLOB); CREATE TABLE steps (idx INTEGER, step_type INTEGER, metadata BLOB, step_payload BLOB); CREATE TABLE trajectory_metadata_blob (data BLOB)");
    answers.forEach((a, i) => db.prepare("INSERT INTO gen_metadata VALUES (?,?)").run(i, a));
    steps.forEach(([idx, type, meta, payload]) => db.prepare("INSERT INTO steps VALUES (?,?,?,?)").run(idx, type, meta, payload ?? null));
    db.prepare("INSERT INTO trajectory_metadata_blob VALUES (?)").run(proto(...about));
    db.close();
  };
  const ask = (idx, minute, text) => [idx, 14, proto([1, seconds(minute)]), proto([19, [[2, `<USER_REQUEST>${text}</USER_REQUEST>`]]])];
  const planner = (idx, minute) => [idx, 15, proto([1, seconds(minute)])];
  const failed = [17, [[2, [[2, 7]]], [5, 1]]];
  const answersOfA = [answer("r1", "model-a", 100, 1), answer("r1", "model-a", 100, 1), answer("r2", "model-b", 200, 300, [failed], 3)];
  const stepsOfA = [ask(0, 0, `Fix the login ${secret}`), planner(1, 1), [2, 23, proto([1, seconds(2)], [9, [[2, 50], [3, 5]]])], planner(300, 3)];
  make("a", [[7, secret]], answersOfA, stepsOfA);
  const b = [[[5, "a"], [8, [[1, "helper"]]]], [answer("r3", "model-b", 400, 1)], [ask(0, 4, "written by the parent"), planner(1, 4)]];
  make("b", ...b);
  // The answer c adds names its model by the shown name only, and one of its token fields holds -1.
  const own = proto([1, [[4, [[2, 10], [3, 20], [5, 1000], [4, -1], [11, "r4"]]], [21, "model-a"]]], [2, Buffer.from(varint(301))]);
  const answersOfC = [...answersOfA, own];
  const stepsOfC = [...stepsOfA, planner(301, 5), ask(302, 5, "Another way")];
  make("c", [[5, "a"], [8, [[11, 1]]]], answersOfC, stepsOfC);
  make("e", [[5, "c"], [8, [[11, 1]]]], answersOfC, stepsOfC, other);
  make("b", ...b, other);
  make("d", [[7, "x"]], [answer("r5", "model-a", 99999, 1)], [ask(0, -90000, "Old"), planner(1, -90000)]);
  const store = new sqlite.DatabaseSync(join(app, "conversation_summaries.db"));
  store.exec("CREATE TABLE conversation_summaries (conversation_id TEXT, title TEXT, parent_conversation_id TEXT)");
  store.prepare("INSERT INTO conversation_summaries VALUES (?,?,?)").run("a", `Login ${secret}`, null);
  store.close();
  return { dir, other };
}

test("AV1: amount, way of paying and renewal date are asked in one question before the report; no answer is written as not stated", () => {
  const text = read(skill);
  const part = between(text, "**Ask about payment before anything is written.**", "## Step 2");
  includesAll(part, ["in one message", "what it costs", "how it is paid", "when it renews", "Do not go on to Step 2 before the user has answered or said that they do not know.", "\"not stated by the user\""], "the payment question");
});

test("AV2: a paid tool gets its four facts side by side, and the user decides", () => {
  const part = between(read(skill), "**Paid tools: what the user can do now.**", "**Order.**");
  includesAll(part, ["what it costs", "how often it was used", "when it renews", "where the plan is changed or cancelled", "Do not write that they should cancel", "The user decides."], "paid tools");
});

test("AV3: long conversations and subagents are looked at, suggestions go by share, and small ones share one line", () => {
  const text = read(skill);
  includesAll(between(text, "**Long conversations and subagents.**", "**Order.**"), ["`conversations.longest`", "`conversations.subagents`", "Start a new conversation", "fewer subagents", "compare", "Do not name a saving"], "long conversations");
  includesAll(between(text, "**Order.**", "## Step 4"), ["largest share of the counted use first", "less than one twentieth", "in one line together", "no figure"], "the order");
});

test("AV4: a small program comes with a message for the user's own agent; the review writes no program", () => {
  const part = between(read(skill), "- **Small program**", "- **Leave as is**");
  includesAll(part, ["a message the user can send to their own agent", "input", "output", "how to check", "the review does not include building it"], "small program");
  assert.ok(!read(skill).includes("it needs someone who can write one"));
});

test("AV5: prices only for what the user pays for; no run on record is said plainly; credits are checked per vendor", () => {
  const text = read(skill);
  includesAll(text, ["Only for the subscriptions the user pays for and the models they pay for per use", "the maker's own price first", "no record of anyone having tried it", "Check each vendor on its own"], "prices and evidence");
  assert.match(read("skills/kickinpon-audit/references/usage-records.md"), /GitHub Copilot[^\n]*1 credit = USD 0\.01/);
});

test("AV6, AV7: Antigravity gives the models, conversations, tokens and subagents written down beforehand", async () => {
  const sqlite = loadSqlite();
  const without = newDir();
  writeFileSync(join(without, "a.db"), "");
  assert.match((await summarize({ only: ["antigravity"], dirs: { antigravity: without }, sqlite: null })).sources[0].notRead, /needs Node 22\.13 or later/);
  if (!sqlite) return;
  const { dir, other } = antigravitySample(sqlite);
  const dirs = { antigravity: dir };
  const run = (more) => summarize({ only: ["antigravity"], dirs, days: 30, now: sampleNow, ...more });
  const s = await run();
  // a: 1120, 1220 + 7 of a failed attempt, 55 for shortening; b: 1420; c: 1030.
  assert.deepEqual(totals(s), { "model-a": 1120 + 55 + 1030, "model-b": 1227 + 1420 });
  assert.deepEqual([s.sources[0].notRead, s.sources[0].userPrompts, s.sources[0].tested], [null, 2, "made-up samples only"]);
  assert.deepEqual([s.conversations.count, s.conversations.totalTokens, s.conversations.subagents], [2, 4852, { count: 1, tokens: 1420, share: 0.293, notKnownFor: [] }]);
  assert.deepEqual(s.conversations.longest.map((c) => [c.tokens, c.share, c.subagents]), [[3822, 0.788, { count: 1, tokens: 1420 }], [1030, 0.212, { count: 0, tokens: 0 }]]);
  for (const p of ["ACME", "hunter2", "/Users/x", "Fix the login", "Login"]) assert.ok(!JSON.stringify({ ...s, sources: [] }).includes(p), p);
  assert.deepEqual((await run({ titles: true })).titles.list.map((t) => t.title.slice(0, 11)).sort(), ["Another way", "Login ACME-"]);
  // The same conversations again, copied to the folder of another app: nothing counts twice.
  const both = await run({ dirs: { antigravity: [dir, other] } });
  assert.deepEqual([totals(both), both.conversations, both.sources[0].userPrompts], [totals(s), s.conversations, 2]);
  // An older conversation in a .pb file is named as not read; the rest is still counted.
  writeFileSync(join(dir, "f.pb"), "x");
  const later = await run({ now: undefined, days: 100000 });
  assert.match(later.sources[0].notRead, /\.pb files, which this script cannot read/);
  assert.equal(later.conversations.count, 3);
});

test("AV6: compressed Codex logs count like plain ones, once when both exist; an older Node and a broken file are named", async () => {
  const line = (minute, input) => JSON.stringify({ timestamp: isoAt(minute), type: "event_msg", payload: { type: "token_count", info: { total_token_usage: { input_tokens: input, output_tokens: 0 } } } }) + "\n";
  const start = JSON.stringify({ timestamp: isoAt(0), type: "turn_context", payload: { model: "model-a" } }) + "\n" + line(1, 100);
  const dir = newDir();
  writeFileSync(join(dir, "rollout-c.jsonl.zst"), "x");
  const run = (more) => summarize({ codexDir: dir, only: ["codex"], days: 30, now: sampleNow, ...more });
  const old = await run({ unzstd: null });
  assert.match(old.sources[0].notRead, /needs Node 22\.15 or later/);
  assert.deepEqual(old.models, []);
  if (!zlib.zstdCompressSync) return;
  assert.match((await run()).sources[0].notRead, /could not be read to its end/);
  // Two compressed parts in one file, as after a conversation was taken up again.
  writeFileSync(join(dir, "rollout-c.jsonl.zst"), Buffer.concat([zlib.zstdCompressSync(start), zlib.zstdCompressSync(line(2, 350))]));
  const s = await run();
  assert.deepEqual([totals(s), s.sources[0].notRead, s.conversations.count], [{ "model-a": 350 }, null, 1]);
  assert.match(s.sources[0].tested, /compressed logs on made-up samples only/);
  // A log that was cut off, in its last part or inside the first one, is named, with the numbers that could be read.
  const whole = zlib.zstdCompressSync(start + Array.from({ length: 400 }, (_, i) => line(2, 100 + i)).join(""));
  for (const cut of [Buffer.concat([zlib.zstdCompressSync(start), whole.subarray(0, whole.length - 1)]), whole.subarray(0, whole.length >> 1), whole.subarray(0, 3)]) {
    writeFileSync(join(dir, "rollout-c.jsonl.zst"), cut);
    assert.match((await run()).sources[0].notRead, /could not be read to its end/);
  }
  writeFileSync(join(dir, "rollout-c.jsonl"), start + line(2, 350));
  assert.deepEqual(totals(await run()), { "model-a": 350 });
});

test("AV7: subagents of Claude Code count with their conversation", async () => {
  const dir = newDir();
  const answer = (id, minute, more) => ({ type: "assistant", sessionId: "s", timestamp: isoAt(minute), message: { id, model: "model-a", content: [], usage: { input_tokens: 100, output_tokens: 0 } }, ...more });
  writeFileSync(join(dir, "s.jsonl"), jsonLines([answer("1", 0)]));
  mkdirSync(join(dir, "s", "subagents"), { recursive: true });
  for (const n of [1, 2]) writeFileSync(join(dir, "s", "subagents", `agent-${n}.jsonl`), jsonLines([answer(`h${n}`, n, { isSidechain: true, agentId: `x${n}` })]));
  const s = await summarize({ claudeDir: dir, only: ["claude-code"], now: sampleNow });
  assert.deepEqual([s.conversations.count, s.conversations.subagents], [1, { count: 2, tokens: 200, share: 0.667, notKnownFor: [] }]);
  // The records of Codex do not tell subagents apart: not known, which is not 0.
  const codexDir = newDir();
  writeFileSync(join(codexDir, "rollout-x.jsonl"), jsonLines([{ timestamp: isoAt(0), type: "turn_context", payload: { model: "model-a" } }, { timestamp: isoAt(1), type: "event_msg", payload: { type: "token_count", info: { total_token_usage: { input_tokens: 100, output_tokens: 0 } } } }]));
  const codex = await summarize({ codexDir, only: ["codex"], now: sampleNow });
  assert.deepEqual([codex.conversations.subagents, codex.conversations.longest[0].subagents], [null, null]);
  const mixed = await summarize({ claudeDir: dir, codexDir, only: ["claude-code", "codex"], now: sampleNow });
  assert.deepEqual(mixed.conversations.subagents, { count: 2, tokens: 200, share: 0.5, notKnownFor: ["codex"] });
  includesAll(between(read(skill), "**Long conversations and subagents.**", "**Order.**"), ["`notKnownFor`", "never 0"], "subagents that are not known");
});
