// Kick-inPon INC-52 (PB-59): the copies in this repository come from the site. Checks U6 (the sync script), U7 (the
// sync workflow) and U10 (the Registry publish workflow and its planner). Offline: the "site" is a folder made here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { gzipSync } from "node:zlib";
import { read, root } from "./lib/skill-files.mjs";
import { decide, serverName } from "../scripts/publish-registry.mjs";

const script = join(root, "scripts/sync-from-site.mjs");

/** A minimal tar.gz of plain files. */
function tarGz(files) {
  const blocks = [];
  for (const [name, text] of Object.entries(files)) {
    const body = Buffer.from(text);
    const h = Buffer.alloc(512, 0);
    h.write(name, 0, "utf8");
    h.write("0000644\0", 100, "ascii");
    h.write("0000000\0", 108, "ascii");
    h.write("0000000\0", 116, "ascii");
    h.write(`${body.length.toString(8).padStart(11, "0")}\0`, 124, "ascii");
    h.write("00000000000\0", 136, "ascii");
    h.write("        ", 148, "ascii");
    h.write("0", 156, "ascii");
    h.write("ustar\0", 257, "ascii");
    h.write("00", 263, "ascii");
    h.write(`${[...h].reduce((a, b) => a + b, 0).toString(8).padStart(6, "0")}\0 `, 148, "ascii");
    blocks.push(h, body, Buffer.alloc((512 - (body.length % 512)) % 512, 0));
  }
  blocks.push(Buffer.alloc(1024, 0));
  return gzipSync(Buffer.concat(blocks));
}

const put = (dir, path, content) => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), content);
};

const blocks = { about: "About, from the site.", counts: "Kickinpon lists 1,000+ components.", ways_in: "- One way in.\n  https://kickinpon.com/mcp" };
const snapshots = { describe: { name: "kickinpon", data: { counts: { components: 1234 } } }, report_options: { note: "n", fields: [] } };

/** A sample site folder and a sample repository that is out of step with it. */
function sample(skillFiles = { "SKILL.md": "---\nname: demo\n---\nFrom the site.\n", "references/http.md": "http from the site\n" }) {
  const site = mkdtempSync(join(tmpdir(), "kickinpon-sync-site-"));
  const repo = mkdtempSync(join(tmpdir(), "kickinpon-sync-repo-"));
  const archive = tarGz(skillFiles);
  put(site, ".well-known/agent-skills/demo.tar.gz", archive);
  put(site, ".well-known/agent-skills/index.json", JSON.stringify({ skills: [{ name: "demo", type: "archive", url: "https://kickinpon.com/.well-known/agent-skills/demo.tar.gz", digest: `sha256:${createHash("sha256").update(archive).digest("hex")}` }] }));
  put(site, ".well-known/kickinpon/entries.json", JSON.stringify({ format: "kickinpon-entries/1", blocks, snapshots }));
  put(repo, "skills/demo/SKILL.md", "old\n");
  put(repo, "skills/demo/old-file.md", "to be removed\n");
  put(repo, "skills/demo/.tessl-plugin/plugin.json", "{}\n");
  put(repo, "tests/describe.snapshot.json", "{}\n");
  put(repo, "README.md", "# Title\n\nhand-written\n\n<!-- kickinpon:about -->\nold\n<!-- /kickinpon:about -->\n\n<!-- kickinpon:counts -->\n<!-- /kickinpon:counts -->\n\n<!-- kickinpon:ways_in -->\nold\nlines\n<!-- /kickinpon:ways_in -->\n\nfooter\n");
  put(repo, "LICENSE", "kept\n");
  return { site, repo };
}

const run = (site, repo, ...more) => spawnSync(process.execPath, [script, "--source", site, "--root", repo, "--skills", "--snapshots", "--readme", "README.md", ...more], { encoding: "utf8" });

function tree(dir) {
  const out = {};
  const walk = (abs) => {
    for (const name of readdirSync(abs).sort()) {
      const path = join(abs, name);
      if (statSync(path).isDirectory()) walk(path);
      else out[relative(dir, path)] = readFileSync(path, "utf8");
    }
  };
  walk(dir);
  return out;
}

test("U6 sync: the copies equal the sample site; a second run changes nothing; --check writes nothing", () => {
  const { site, repo } = sample();
  const before = tree(repo);

  const check = run(site, repo, "--check");
  assert.equal(check.status, 1, check.stdout + check.stderr);
  assert.deepEqual(tree(repo), before, "--check writes nothing");

  const first = run(site, repo);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  const after = tree(repo);
  assert.equal(after["skills/demo/SKILL.md"], "---\nname: demo\n---\nFrom the site.\n");
  assert.equal(after["skills/demo/references/http.md"], "http from the site\n");
  assert.ok(!("skills/demo/old-file.md" in after), "a file the site does not have is removed");
  assert.equal(after["skills/demo/.tessl-plugin/plugin.json"], "{}\n", "the repository's own folder is kept");
  assert.deepEqual(JSON.parse(after["tests/describe.snapshot.json"]), snapshots.describe);
  assert.deepEqual(JSON.parse(after["tests/report-options.snapshot.json"]), snapshots.report_options);
  for (const [name, text] of Object.entries(blocks)) assert.ok(after["README.md"].includes(`<!-- kickinpon:${name} -->\n${text}\n<!-- /kickinpon:${name} -->`), name);
  assert.ok(after["README.md"].startsWith("# Title\n\nhand-written\n") && after["README.md"].endsWith("\nfooter\n"), "the rest of the README is untouched");
  assert.equal(after.LICENSE, "kept\n");

  const second = run(site, repo);
  assert.equal(second.status, 0);
  assert.match(second.stdout, /nothing to change/);
  assert.deepEqual(tree(repo), after);
  assert.equal(run(site, repo, "--check").status, 0);

  // A new data.version alone is not a difference; a new count is.
  const entries = (data) => put(site, ".well-known/kickinpon/entries.json", JSON.stringify({ format: "kickinpon-entries/1", blocks, snapshots: { ...snapshots, describe: { name: "kickinpon", data } } }));
  entries({ version: "another-build", counts: { components: 1234 } });
  assert.equal(run(site, repo, "--check").status, 0);
  entries({ version: "another-build", counts: { components: 1235 } });
  assert.equal(run(site, repo, "--check").status, 1);
});

test("U6 sync: a path outside the list, a wrong digest or an unknown block stops the run before any write", () => {
  for (const bad of ["../outside.md", "/abs.md", ".tessl-plugin/plugin.json", "a/../../b.md"]) {
    const { site, repo } = sample({ "SKILL.md": "x\n", [bad]: "bad\n" });
    const before = tree(repo);
    const r = run(site, repo);
    assert.equal(r.status, 1, `${bad}: ${r.stdout}${r.stderr}`);
    assert.deepEqual(tree(repo), before, `${bad}: nothing written`);
    assert.ok(!existsSync(join(repo, "..", "outside.md")));
  }
  {
    const { site, repo } = sample();
    put(site, ".well-known/agent-skills/demo.tar.gz", tarGz({ "SKILL.md": "tampered\n" }));
    const before = tree(repo);
    assert.equal(run(site, repo).status, 1);
    assert.deepEqual(tree(repo), before);
  }
  {
    const { site, repo } = sample();
    put(repo, "README.md", "<!-- kickinpon:no_such_block -->\n<!-- /kickinpon:no_such_block -->\n");
    const before = tree(repo);
    assert.equal(run(site, repo).status, 1);
    assert.deepEqual(tree(repo), before);
  }
  {
    const { site, repo } = sample();
    const r = spawnSync(process.execPath, [script, "--source", site, "--root", repo, "--readme", "docs/notes.md"], { encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /only a README/);
  }
});

test("U6: this repository's README has the marked blocks the sync fills", () => {
  const readme = read("README.md");
  for (const name of ["counts", "about", "visit", "ways_in", "addresses"]) {
    assert.ok(readme.includes(`<!-- kickinpon:${name} -->\n`) && readme.includes(`\n<!-- /kickinpon:${name} -->`), name);
  }
});

test("U7 sync workflow: every 6 hours and by hand, contents: write only, no secret", () => {
  const wf = read(".github/workflows/sync-from-site.yml");
  assert.match(wf, /schedule:\n\s+- cron: "\d+ \*\/6 \* \* \*"/);
  assert.match(wf, /\n {2}workflow_dispatch:/);
  assert.match(wf, /\n {2}workflow_call:/);
  assert.match(wf, /\npermissions:\n {2}contents: write\n\n/);
  assert.equal(wf.match(/^\s*[a-z-]+: (write|read)$/gm).length, 1, "one permission only");
  assert.doesNotMatch(wf, /secrets\.|MCP_PRIVATE_KEY|pull_request/);
  assert.match(wf, /if: github\.ref == 'refs\/heads\/main'/);
});

test("U10 publish workflow: schedule and manual only, the only user of MCP_PRIVATE_KEY, pinned and verified publisher", () => {
  const wf = read(".github/workflows/publish-registry.yml");
  const triggers = wf.slice(wf.indexOf("\non:\n"), wf.indexOf("\npermissions:"));
  assert.deepEqual([...triggers.matchAll(/^ {2}([a-z_]+):/gm)].map((m) => m[1]), ["schedule", "workflow_dispatch"]);
  assert.match(wf, /\npermissions:\n {2}contents: read\n/);
  assert.match(wf, /if: github\.ref == 'refs\/heads\/main'/);
  assert.match(wf, /MCP_PUBLISHER_VERSION: v\d+\.\d+\.\d+\n/);
  assert.match(wf, /cosign verify-blob/);
  assert.doesNotMatch(wf, /releases\/latest/);
  assert.equal(wf.match(/secrets\.[A-Z_]+/g).join(), "secrets.MCP_PRIVATE_KEY", "one secret, read once");
  assert.doesNotMatch(wf, /echo[^\n]*\$\{?MCP_PRIVATE_KEY|set -x/, "the key is never printed");
  // No other workflow, and no script, reads the key.
  const dir = join(root, ".github/workflows");
  for (const name of readdirSync(dir).filter((n) => n !== "publish-registry.yml")) assert.doesNotMatch(readFileSync(join(dir, name), "utf8"), /MCP_PRIVATE_KEY/, name);
  for (const name of readdirSync(join(root, "scripts"))) assert.doesNotMatch(readFileSync(join(root, "scripts", name), "utf8"), /MCP_PRIVATE_KEY|secrets\./, name);
});

test("U10 publish planner: same version publishes nothing; another version publishes the site's file byte for byte", () => {
  const site = Buffer.from(`{\n  "name": "${serverName}",\n  "description": "One line.",\n  "version": "1.0.2",\n  "remotes": []\n}\n`);
  const registry = (version, description, extra = []) => ({ servers: [...extra, { server: { name: serverName, version, description }, _meta: { "io.modelcontextprotocol.registry/official": { isLatest: true } } }] });
  const older = { server: { name: serverName, version: "1.0.2", description: "One line." }, _meta: { "io.modelcontextprotocol.registry/official": { isLatest: false } } };

  assert.deepEqual({ publish: decide(site, registry("1.0.2", "One line.")).publish, inStep: decide(site, registry("1.0.2", "One line.")).inStep }, { publish: false, inStep: true });
  assert.equal(decide(site, registry("1.0.1", "Old line.")).publish, true);
  assert.equal(decide(site, registry("1.0.1", "Old line.", [older])).publish, true, "only the latest entry counts");
  assert.equal(decide(site, { servers: [] }).publish, true);
  assert.deepEqual({ publish: decide(site, registry("1.0.2", "Other.")).publish, inStep: decide(site, registry("1.0.2", "Other.")).inStep }, { publish: false, inStep: false });

  const dir = mkdtempSync(join(tmpdir(), "kickinpon-registry-"));
  put(dir, "site.json", site);
  const planner = join(root, "scripts/publish-registry.mjs");
  const plan = (reg, out) => {
    put(dir, "registry.json", JSON.stringify(reg));
    return spawnSync(process.execPath, [planner, "--plan", "--out", join(dir, out), "--site", join(dir, "site.json"), "--registry", join(dir, "registry.json")], { encoding: "utf8", env: { ...process.env, GITHUB_OUTPUT: join(dir, `${out}.output`) } });
  };
  assert.equal(plan(registry("1.0.2", "One line."), "same").status, 0);
  assert.ok(!existsSync(join(dir, "same/server.json")));
  assert.equal(readFileSync(join(dir, "same.output"), "utf8"), "publish=false\n");
  assert.equal(plan(registry("1.0.1", "Old line."), "due").status, 0);
  assert.ok(readFileSync(join(dir, "due/server.json")).equals(site), "the file to publish is the site's, unchanged");
  assert.equal(readFileSync(join(dir, "due.output"), "utf8"), "publish=true\n");
  assert.equal(plan(registry("1.0.2", "Other."), "clash").status, 1, "a changed description under the same version is an error, not a publish");
  execFileSync(process.execPath, ["--check", planner]);
});
