// Offline checks A1-A6 for the usage audit skill (skills/kickinpon-audit). Run: npm test. No network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { exampleCalls, filesUnder, frontmatter, read, root } from "./lib/skill-files.mjs";
import { FORMAT, commandShape, splitCommands, summarize } from "../skills/kickinpon-audit/scripts/usage-summary.mjs";

const skill = "skills/kickinpon-audit/SKILL.md";
const script = "skills/kickinpon-audit/scripts/usage-summary.mjs";
const fixtures = { claudeDir: join(root, "tests/fixtures/claude"), codexDir: join(root, "tests/fixtures/codex"), days: 30, now: Date.parse("2026-12-15T00:00:00Z") };
// Strings that appear in the fixture logs as arguments, paths, secrets or names.
const privateStrings = ["ACME-SECRET", "hunter2", "convert.py", "invoice.pdf", "build-acme", "out.csv", "/Users/x"];

test("A1: the audit skill states consent first, raw logs stay local, facts only, and names the script and the report", () => {
  const text = read(skill);
  const description = Object.fromEntries(frontmatter(text)).description;
  for (const word of ["audit", "find_for_task", "nothing is uploaded"]) assert.ok(description.includes(word), `description lacks ${word}`);
  for (const phrase of ["**Go where the work is.**", "## Step 1: Find where the work runs", "which does what", "How do they pay for each one", "**Consent first.**", "**Raw logs never leave the machine.**", "**Facts only.**", "scripts/usage-summary.mjs", "kickinpon-audit-report.md", "`find_for_task`", "`get_item`", "`ask_for_help`"]) {
    assert.ok(text.includes(phrase), `SKILL.md lacks ${phrase}`);
  }
  assert.ok(text.indexOf("**Consent first.**") < text.indexOf("## Step 1"), "consent comes before Step 1");
  assert.ok(text.indexOf("Which agents and AI tools do they use") < text.indexOf("scripts/usage-summary.mjs --days"), "asking where the work runs comes before running the script");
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
  const rest = JSON.stringify({ ...withPrompts, prompts: [], sources: [] });
  for (const p of privateStrings) assert.ok(!rest.includes(p), `summary outside prompts contains ${p}`);
});

test("A3: --schema lists key names and value types only", async () => {
  const s = await summarize({ ...fixtures, schema: true });
  assert.ok(s.schema.length > 0);
  const text = JSON.stringify(s.schema);
  for (const p of [...privateStrings, "Convert the March", "Rename every photo", "git status", "npm test"]) assert.ok(!text.includes(p), `schema contains ${p}`);
  assert.ok(s.schema.some((e) => e.client === "codex" && e.kind === "response_item/function_call/shell"));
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

test("A5: no savings figure: no percentage anywhere in the audit skill, and the README does not promise one", () => {
  for (const file of filesUnder("skills/kickinpon-audit")) {
    const m = /\d\s?(%|percent)/i.exec(read(file));
    assert.equal(m, null, `${file}: contains "${m?.[0]}"`);
  }
  const text = read(skill);
  assert.match(text, /Do not state or estimate a saving/);
  assert.doesNotMatch(read("README.md"), /sav\w+ (up to |about |around )?\d/i);
});

test("A6: the only call the audit skill shows is find_for_task over POST, with a generic task", () => {
  const calls = exampleCalls(skill);
  assert.deepEqual(calls.map((c) => [c.op, c.method]), [["find_for_task", "POST"]]);
  assert.ok(read("README.md").includes("skills/kickinpon-audit/"), "README lists the audit skill");
});
