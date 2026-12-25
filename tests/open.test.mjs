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
