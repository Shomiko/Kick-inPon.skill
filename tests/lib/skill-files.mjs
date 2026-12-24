// Shared helpers for the checks: read the skill files, parse frontmatter, pull operation calls out of examples.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../../", import.meta.url));
export const apiBase = "https://kickinpon.com/api/agent/v1";

export const describeSnapshot = JSON.parse(readFileSync(join(root, "tests/describe.snapshot.json"), "utf8"));
export const reportOptionsSnapshot = JSON.parse(readFileSync(join(root, "tests/report-options.snapshot.json"), "utf8"));

/** Every file under a folder, as paths relative to the repo root. */
export function filesUnder(dir) {
  const out = [];
  const walk = (abs) => {
    for (const name of readdirSync(abs).sort()) {
      const path = join(abs, name);
      if (statSync(path).isDirectory()) walk(path);
      else out.push(relative(root, path));
    }
  };
  walk(join(root, dir));
  return out;
}

export const read = (path) => readFileSync(join(root, path), "utf8");

/**
 * Whether a path exists under the root. The same checks also run in Kick-inPon against the skill originals
 * (agent-skill/, INC-52), where this repository's README.md, CLAUDE.md and .git are absent: checks on those
 * files apply only where the files are.
 */
export const has = (path) => existsSync(join(root, path));
/** The repository documents among the given names that are present. */
export const present = (...paths) => paths.filter(has);

/** Every file of the skills (SKILL.md and references). */
export const skillFiles = () => filesUnder("skills");

/** Split `---` frontmatter into ordered key/value pairs (single-line values only, as the skills use). */
export function frontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!m) return null;
  const pairs = [];
  for (const line of m[1].split("\n")) {
    const kv = /^([A-Za-z0-9_-]+):\s?(.*)$/.exec(line);
    if (!kv) return null;
    pairs.push([kv[1], kv[2]]);
  }
  return pairs;
}

/** Fenced code blocks: { lang, body }. */
export function codeBlocks(text) {
  const out = [];
  const re = /^```([a-z]*)\n([\s\S]*?)^```$/gm;
  let m;
  while ((m = re.exec(text))) out.push({ lang: m[1], body: m[2] });
  return out;
}

/**
 * Operation calls shown in examples:
 * - curl commands to the HTTP API (GET query string or POST with -d '<json>'),
 * - MCP JSON-RPC tools/call bodies.
 * Returns { file, op, method, args, url, via }.
 */
export function exampleCalls(file) {
  const calls = [];
  for (const block of codeBlocks(read(file))) {
    const joined = block.body.replace(/\\\n\s*/g, " ");
    if (block.lang === "sh") {
      for (const line of joined.split("\n")) {
        const um = /"(https:\/\/kickinpon\.com\/api\/agent\/v1\/([a-z_]*)(\?[^"]*)?)"/.exec(line);
        if (!um || !/\bcurl\b/.test(line)) continue;
        const op = um[2] === "" ? "describe" : um[2];
        const post = /-X POST/.test(line);
        let args = {};
        if (post) {
          const dm = /-d '([^']*)'/.exec(line);
          args = dm ? JSON.parse(dm[1]) : {};
        } else {
          for (const [k, v] of new URLSearchParams(um[3] ?? "")) args[k] = v;
        }
        calls.push({ file, op, method: post ? "POST" : "GET", args, url: um[1], via: "http" });
      }
    }
    if (block.lang === "json") {
      let body;
      try {
        body = JSON.parse(block.body);
      } catch {
        continue;
      }
      if (body.method === "tools/call") calls.push({ file, op: body.params.name, method: "MCP", args: body.params.arguments ?? {}, url: null, via: "mcp" });
    }
  }
  return calls;
}

/** Operations describe introduces first (describe + the fetch and help mechanism). */
export const operationNames = () => describeSnapshot.operations.map((o) => o.name);

/** Every operation in the snapshot: the main ones plus other_operations (still served, not taught). */
export const allOperations = () => [...describeSnapshot.operations, ...(describeSnapshot.other_operations?.operations ?? [])];
