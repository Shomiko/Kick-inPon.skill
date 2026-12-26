// Offline checks for the business process review skill (skills/kickinpon-process-review): B1-B8 (Kick-inPon INC-57). Run: npm test. No network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { allOperations, exampleCalls, filesUnder, frontmatter, read } from "./lib/skill-files.mjs";

const folder = "skills/kickinpon-process-review";
const skill = `${folder}/SKILL.md`;
const example = `${folder}/references/example-report.md`;
const marks = ["works", "broken", "not stated"];
const statuses = [...marks, ...marks.map((m) => `${m} (inferred)`)];
const generalKnowledge = "The forms without an agent come from the agent's general knowledge, not from Kickinpon's records.";
const closingNote = "This report only arranges what you wrote and shows which forms of automation exist. It is not professional advice. Before you decide, consult a professional in business processes; for tax, accounting, contracts or employment, consult an accountant or a lawyer.";

const between = (text, from, to) => {
  const a = text.indexOf(from);
  assert.ok(a >= 0, `missing: ${from}`);
  const b = to === undefined ? text.length : text.indexOf(to, a);
  assert.ok(b >= 0, `missing: ${to}`);
  return text.slice(a, b);
};
const inOrder = (text, parts) => {
  let last = -1;
  for (const part of parts) {
    const i = text.indexOf(part);
    assert.ok(i >= 0, `missing: ${part}`);
    assert.ok(i > last, `out of order: ${part}`);
    last = i;
  }
};
/** The data rows of the first Markdown table in a section. */
const rows = (section) => section.split("\n").filter((l) => l.startsWith("|")).slice(2).map((l) => l.slice(1, -1).split("|").map((c) => c.trim()));
const section = (n) => between(read(example), `\n## ${n}. `, n < 7 ? `\n## ${n + 1}. ` : undefined);

test("B1: consent before Step 1; the steps in a fixed order; the user's own agent does the review and the texts stay on the user's machine", () => {
  const text = read(skill);
  inOrder(text, ["**You do the review.**", "**Consent first.**", "## Step 1: Let the user write down how it works now", "## Step 2: Split it into steps and mark them", "## Step 3: Look up each step", "## Step 4: Write the report", "## Step 5: Give the user the report", "do not send it, or any part of it, to Kickinpon", "https://kickinpon.com/feedback?from=process-review"]);
  assert.match(text, /what stays on their machine \(the description and the report\)/);
  assert.match(text, /Kickinpon does not see the description or the report\./);
  assert.match(text, /Do not turn it into a questionnaire/);
});

test("B2: four main lines; one is followed, the others become checks; no goal means money", () => {
  const step2 = between(read(skill), "## Step 2", "## Step 3");
  inOrder(step2, ["- **Money**", "- **Data**", "- **Approval and control**", "- **Goods or service**"]);
  assert.match(step2, /Follow one line only\. The other three become checks on every step/);
  assert.match(step2, /If the user names no goal, follow the money/);
});

test("B3: where the report ends; no percentages; the example closes with the professional note and no list of questions", () => {
  const text = read(skill);
  assert.match(text, /It does not say whether a change is worth its cost, which step to change first, how much would be saved, or which product to choose\. Leaving a step to people is a choice too/);
  for (const file of filesUnder(folder)) assert.doesNotMatch(read(file), /\d\s?(%|percent)/i, file);
  assert.ok(text.includes(`> ${closingNote}`), "SKILL.md holds the note");
  assert.match(text, /Do not add a list of questions for the professional/);
  assert.equal(section(7).replace(/^\s*## 7\. Consult a professional\s*/, "").trim(), closingNote, "section 7 is the note and nothing else");
});

test("every step that can fail says how to go on or stop", () => {
  const text = read(skill);
  for (const phrase of [
    "If the text still cannot be split, or the user writes nothing, say that there is nothing to review yet and stop.",
    'If none of this works, do not keep trying. Skip the lookup, write "The library could not be reached" in section 5',
    "If you cannot write files where the user can open them, give the whole report in the conversation instead.",
    "If you cannot open web pages, name no product",
    "If the source gives no install steps, tell the user so and leave it there.",
    "If no user is present, put the text at the end of the report.",
  ]) assert.ok(text.includes(phrase), `SKILL.md lacks: ${phrase}`);
});

test("B4: forms without an agent are marked as the agent's general knowledge; a named product needs a link opened the same day", () => {
  assert.ok(read(skill).includes(generalKnowledge));
  assert.match(read(skill), /If you name a product, open its own page the same day and give the link and the date\./);
  assert.ok(section(4).includes(generalKnowledge));
});

test("B5: the example report follows the format", () => {
  const text = read(example);
  assert.deepEqual([...text.matchAll(/^## (.*)$/gm)].map((m) => m[1]), ["1. How it works now", "2. Main line", "3. Steps", "4. Forms of automation", "5. Examples in the library", "6. What was sent", "7. Consult a professional"]);
  assert.match(text.split("\n## ")[0], /The company, the people and every number are invented/);
  const steps = rows(section(3));
  assert.ok(steps.length >= 4);
  for (const r of steps) assert.ok(statuses.includes(r[1]), `${r[0]}: status ${r[1]}`);
  const names = steps.map((r) => r[0]);
  const forms = rows(section(4));
  assert.deepEqual(forms.map((r) => r[0]), names, "section 4 covers every step");
  for (const r of forms) {
    assert.equal(r.length, 5);
    for (const cell of r) assert.ok(cell.length > 0, `${r[0]}: an empty cell`);
    assert.ok(["Newly possible", "A level up"].includes(r[3]), `${r[0]}: ${r[3]}`);
  }
  const found = rows(section(5));
  assert.deepEqual(found.map((r) => r[0]), names, "section 5 covers every step");
  for (const r of found) {
    if (r[1] === "No example in the library yet") continue;
    assert.match(r[1], /^`[a-z0-9-]+` \(\[source\]\(https:\/\/[^)\s]+\)\)$/, `${r[0]}: slug and source link`);
    assert.ok(r[2].length > 0 && r[3].length > 0, r[0]);
  }
  assert.ok(found.some((r) => r[1] === "No example in the library yet"), "the example also shows a step without one");
  assert.match(section(5), /None of these was tried with your data\./);
});

test("B6: only the allowed operations are taught; the example calls use generic phrases", () => {
  const allowed = ["describe", "list_shelves", "browse_shelf", "find_for_task", "get_item", "fetch_workflow"];
  const known = allOperations().map((o) => o.name);
  for (const op of allowed) assert.ok(known.includes(op), `the describe snapshot lacks ${op}`);
  for (const file of filesUnder(folder)) {
    const text = read(file);
    for (const op of known.filter((o) => !allowed.includes(o))) assert.doesNotMatch(text, new RegExp(`\\b${op}\\b(?=\`|\\?|")`), `${file} teaches ${op}`);
  }
  const calls = exampleCalls(skill);
  assert.deepEqual(calls.map((c) => [c.op, c.method]), [["browse_shelf", "GET"], ["find_for_task", "POST"]]);
  assert.equal(calls[1].args.task, "match supplier invoices to purchase orders");
});

test("B7: nothing is sent back; the user gets the page address once and the review ends", () => {
  const step5 = between(read(skill), "## Step 5");
  assert.ok(step5.includes("Kickinpon does not collect it: do not send it, or any part of it, to Kickinpon."));
  assert.ok(step5.includes("Do not open the page or click for them, and do not wait for an answer. If no user is present, put the text at the end of the report. The review ends here."));
  assert.equal([...step5.matchAll(/https:\/\/\S+?(?="|\s|$)/g)].map((m) => m[0]).join(" "), "https://kickinpon.com/feedback?from=process-review");
  assert.ok(read(skill).trimEnd().endsWith("The review ends here."), "nothing follows the ending");
  for (const file of filesUnder(folder)) {
    assert.doesNotMatch(read(file), /ask_for_help|register_agent|help_status|kickinpon-process-review\/1|agent key/i, file);
    assert.doesNotMatch(read(file), /in return|in exchange|kickinpon gets|review is free|free review/i, file);
  }
});

test("the skill, its description, the entry skill and the report say that this is a development version", () => {
  const text = read(skill);
  const label = "Development version, tried on made-up examples only.";
  assert.ok(Object.fromEntries(frontmatter(text)).description.includes(label), "description");
  assert.ok(read("skills/kickinpon/SKILL.md").includes(`\`kickinpon-process-review\`. ${label}`), "the entry skill");
  assert.ok(text.indexOf("**This is a development version.**") < text.indexOf("## Step 1"));
  assert.ok(text.includes("Tell the user this before you start"));
  const note = "> This report was made with a development version of the Kickinpon business process review. It has been tried on made-up examples only, not yet on a real business.";
  assert.ok(text.includes(note), "SKILL.md holds the note");
  assert.ok(read(example).split("\n## ")[0].includes(note), "the example shows it above section 1");
});

test("B8: the folder holds the three files, the name matches, and no consulting firm is named", () => {
  assert.deepEqual(filesUnder(folder), [skill, `${folder}/references/clients.md`, example]);
  assert.equal(Object.fromEntries(frontmatter(read(skill))).name, "kickinpon-process-review");
  for (const file of filesUnder(folder)) assert.doesNotMatch(read(file), /mckinsey|deloitte|kpmg|\bbcg\b|boston consulting|\bbain\b|pwc|pricewaterhouse|ernst|accenture/i, file);
});
