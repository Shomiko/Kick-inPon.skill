// Kick-inPon INC-59, checks AU10 (what others need to take part) and AU3 (the sample reports). Offline.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { read, root } from "./lib/skill-files.mjs";

const samples = ["api-product.md", "chat-app-only.md", "mixed-model-developer.md"];
const forms = ["unanswered.yml", "unreadable-records.yml", "usage-page.yml"];

test("AU10: CONTRIBUTING.md says what helps, how to run the checks, how to add a record format and how a skill change gets in", () => {
  const text = read("CONTRIBUTING.md");
  for (const phrase of ["## What you can contribute", "npm test", "## Add a record format", "Do not use real records", "Co-authored-by", ...forms]) assert.ok(text.includes(phrase), `CONTRIBUTING.md lacks ${phrase}`);
});

test("AU10: the three issue forms say that this is public and what to leave out", () => {
  assert.deepEqual(readdirSync(join(root, ".github/ISSUE_TEMPLATE")).sort(), forms);
  for (const form of forms) assert.match(read(`.github/ISSUE_TEMPLATE/${form}`), /This is public\.\*\* Do not write names, companies, amounts or chat text/, form);
});

test("AU10, AU3: the three sample reports say they are made up; the first page is in plain words", () => {
  assert.deepEqual(readdirSync(join(root, "examples")).filter((f) => f !== "README.md").sort(), samples);
  for (const file of samples) {
    const text = read(`examples/${file}`);
    assert.match(text.slice(0, 400), /Made-up example/, file);
    const start = text.indexOf("## 1. In short");
    const end = text.indexOf("\n## 2.");
    assert.ok(start > 0 && end > start, `${file} lacks section 1 or 2`);
    assert.doesNotMatch(text.slice(start, end), /token|script|switch|percent|%/i, file);
  }
});

test("AV9: in the sample reports a paid tool gets its facts without advice to cancel, the largest share comes first, and a small program has a message to send", () => {
  for (const file of samples) {
    const text = read(`examples/${file}`);
    const suggestions = text.slice(text.indexOf("\n## 6. Suggestions"), text.indexOf("\n## 8.") > 0 ? text.indexOf("\n## 8.") : text.indexOf("\n## 9."));
    assert.ok(suggestions.length > 0, file);
    assert.doesNotMatch(text, /should cancel|needs? someone who can write/i, file);
    assert.match(suggestions, /> Write a small program for this step: .+ The input is .+ The output is .+ Test it on one real example/, file);
    assert.ok(suggestions.includes("To check it:"), file);
    const shares = [...suggestions.matchAll(/^- \*\*.*?(\d+)%/gm)].map((m) => Number(m[1]));
    assert.deepEqual(shares, [...shares].sort((x, y) => y - x), file);
    // A paid subscription: cost, use, renewal and where to change the plan stand side by side.
    if ((text.match(/subscription, /g) ?? []).length > 0) assert.match(suggestions, /\| Cost \| Used[^|]* \| Renews \| Where the plan is changed or cancelled \|/, file);
  }
});

test("AU10: the README has no outdated price line, names both skills for a manual install and says how to take part", () => {
  const text = read("README.md");
  assert.doesNotMatch(text, /no public price comparison/i);
  const manual = text.split("\n").filter((line) => line.includes("(manual)"));
  assert.equal(manual.length, 4);
  for (const line of manual) assert.ok(line.includes("`skills/kickinpon/`") && line.includes("`skills/kickinpon-audit/`"), line);
  assert.ok(text.includes("CONTRIBUTING.md"));
});

test("AU10: the comparison with the site is left out for pull requests from forks only", () => {
  const workflow = read(".github/workflows/check.yml");
  const live = workflow.slice(workflow.indexOf("\n  live:"));
  assert.ok(live.includes("if: github.event_name != 'pull_request' || github.event.pull_request.head.repo.full_name == github.repository\n"));
  assert.equal(workflow.split("\n    if:").length, 2, "only the live job has a condition");
});
