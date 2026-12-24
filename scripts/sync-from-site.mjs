#!/usr/bin/env node
// Copies what kickinpon.com publishes about itself into a repository, so the text and the numbers are written once
// (Kick-inPon INC-52, PB-59). The site is the source; this repository's skills/, the two snapshots in tests/ and the
// marked blocks of a README are copies.
//
//   node scripts/sync-from-site.mjs --skills --snapshots --readme README.md      apply
//   node scripts/sync-from-site.mjs --skills --snapshots --readme README.md --check   report differences, write nothing
//
// --source <url or folder>   where to read from (default https://kickinpon.com). A folder with the same layout works
//                            offline: .well-known/kickinpon/entries.json, .well-known/agent-skills/index.json, archives.
// --root <folder>            the repository to write into (default: the current folder)
// --skills                   mirror skills/<name>/ from the site's skill archives
// --snapshots                refresh tests/describe.snapshot.json and tests/report-options.snapshot.json
// --readme <file>            replace the marked blocks of this README (repeatable):
//                            <!-- kickinpon:NAME --> ... <!-- /kickinpon:NAME -->, NAME being a key of entries.json's blocks
//
// It writes only: skills/<name>/..., the two snapshots, and the README files named. Anything else is refused before
// the first write. It reads public files with GET, sends nothing, and needs no key.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

export const defaultSource = "https://kickinpon.com";
export const entriesPath = ".well-known/kickinpon/entries.json";
export const skillsIndexPath = ".well-known/agent-skills/index.json";
export const entriesFormat = "kickinpon-entries/1";
export const snapshotPaths = { describe: "tests/describe.snapshot.json", report_options: "tests/report-options.snapshot.json" };
/** Folders inside a skill that belong to this repository, not to the site: never written, never deleted. */
export const keptFolders = [".tessl-plugin"];

const skillNamePattern = /^[a-z0-9][a-z0-9-]*$/;
const segmentPattern = /^[A-Za-z0-9._-]+$/;
const readmePattern = /^README(\.[A-Za-z0-9-]+)?\.md$/;
const markerPattern = /<!-- kickinpon:([a-z_]+) -->\n([\s\S]*?)<!-- \/kickinpon:\1 -->/g;

/** A reader for the source: a site (GET) or a folder with the same layout. */
export function sourceReader(source) {
  if (/^https?:\/\//.test(source)) {
    const base = source.replace(/\/+$/, "");
    return async (path) => {
      const url = `${base}/${path}`;
      const res = await fetch(url, { headers: { "user-agent": "kickinpon-sync/1.0", accept: "*/*" } });
      if (!res.ok) throw new Error(`GET ${url} returned ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    };
  }
  return async (path) => readFileSync(join(source, path));
}

/** The regular files of a .tar.gz, as relative path → bytes. Anything but plain files and folders is refused. */
export function untar(archive) {
  const tar = gunzipSync(archive);
  const files = new Map();
  for (let at = 0; at + 512 <= tar.length; ) {
    const header = tar.subarray(at, at + 512);
    if (header.every((b) => b === 0)) break;
    const text = (from, to) => header.subarray(from, to).toString("utf8").replace(/\0.*$/s, "");
    const prefix = text(345, 500);
    const name = prefix ? `${prefix}/${text(0, 100)}` : text(0, 100);
    const size = Number.parseInt(text(124, 136).trim() || "0", 8);
    const type = String.fromCharCode(header[156] || 48);
    if (!Number.isFinite(size) || size < 0) throw new Error(`archive entry ${name}: bad size`);
    at += 512;
    if (type === "0") files.set(name, Buffer.from(tar.subarray(at, at + size)));
    else if (type !== "5") throw new Error(`archive entry ${name}: type ${type} is not a plain file or folder`);
    at += Math.ceil(size / 512) * 512;
  }
  return files;
}

function safeRelative(path, what) {
  const parts = path.split("/");
  if (path === "" || parts.some((p) => p === "." || p === ".." || !segmentPattern.test(p))) throw new Error(`${what}: path not allowed: ${JSON.stringify(path)}`);
  if (parts.some((p) => keptFolders.includes(p))) throw new Error(`${what}: ${path} is inside a folder this repository keeps for itself`);
  return path;
}

function filesUnder(dir, prefix = "") {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    if (prefix === "" && keptFolders.includes(name)) continue;
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) out.push(...filesUnder(abs, `${prefix}${name}/`));
    else out.push(`${prefix}${name}`);
  }
  return out;
}

function withoutDataVersion(doc) {
  if (doc === null || typeof doc !== "object" || doc.data === null || typeof doc.data !== "object") return doc;
  const { version: _version, ...data } = doc.data;
  return { ...doc, data };
}

/** Replace the marked blocks of a README with the blocks from entries.json. Unknown markers are an error. */
export function fillReadme(text, blocks, file = "README") {
  let found = 0;
  const filled = text.replace(markerPattern, (_all, name) => {
    found += 1;
    if (typeof blocks[name] !== "string") throw new Error(`${file}: no block named ${name} in entries.json`);
    return `<!-- kickinpon:${name} -->\n${blocks[name]}\n<!-- /kickinpon:${name} -->`;
  });
  if (found === 0) throw new Error(`${file}: no <!-- kickinpon:NAME --> block to fill`);
  return filled;
}

/**
 * Work out every write and delete without touching the repository. Throws before returning if anything is outside
 * what this script may write.
 */
export async function planSync({ source = defaultSource, root, skills = false, snapshots = false, readmes = [] }) {
  const get = sourceReader(source);
  const writes = new Map(); // relative path → Buffer
  const deletes = [];
  const entries = JSON.parse((await get(entriesPath)).toString("utf8"));
  if (entries.format !== entriesFormat) throw new Error(`entries.json format is ${entries.format}, this script reads ${entriesFormat}`);

  if (skills) {
    const index = JSON.parse((await get(skillsIndexPath)).toString("utf8"));
    if (!Array.isArray(index.skills) || index.skills.length === 0) throw new Error("the skills index lists no skill");
    const listed = new Set();
    for (const skill of index.skills) {
      if (!skillNamePattern.test(skill.name ?? "")) throw new Error(`skills index: name not allowed: ${JSON.stringify(skill.name)}`);
      listed.add(skill.name);
      const archivePath = `.well-known/agent-skills/${skill.name}.tar.gz`;
      if (new URL(skill.url).pathname !== `/${archivePath}`) throw new Error(`skills index: ${skill.name} points at ${skill.url}`);
      const archive = await get(archivePath);
      const digest = `sha256:${createHash("sha256").update(archive).digest("hex")}`;
      if (digest !== skill.digest) throw new Error(`${archivePath}: digest ${digest} is not the ${skill.digest} the index gives`);
      const files = untar(archive);
      if (!files.has("SKILL.md")) throw new Error(`${archivePath}: no SKILL.md`);
      const base = `skills/${skill.name}`;
      for (const [name, bytes] of files) writes.set(`${base}/${safeRelative(name, archivePath)}`, bytes);
      for (const name of filesUnder(join(root, base))) if (!files.has(name)) deletes.push(`${base}/${name}`);
    }
    const here = existsSync(join(root, "skills")) ? readdirSync(join(root, "skills")).filter((n) => statSync(join(root, "skills", n)).isDirectory()) : [];
    const extra = here.filter((n) => !listed.has(n));
    if (extra.length > 0) throw new Error(`skills/ has folders the site does not list: ${extra.join(", ")}. Remove them by hand or add them on the site.`);
  }

  if (snapshots) {
    for (const [key, path] of Object.entries(snapshotPaths)) {
      const next = entries.snapshots?.[key];
      if (next === undefined || next === null) throw new Error(`entries.json has no snapshots.${key}`);
      const abs = join(root, path);
      const same = existsSync(abs) && isDeepStrictEqual(withoutDataVersion(JSON.parse(readFileSync(abs, "utf8"))), withoutDataVersion(next));
      // Same content keeps the file's bytes as they are, whatever its formatting. data.version alone is not a
      // difference (tests/live.mjs leaves it out too): it is an identifier of the build, and the counts beside it
      // already change when the data does.
      writes.set(path, same ? readFileSync(abs) : Buffer.from(`${JSON.stringify(next)}\n`));
    }
  }

  for (const file of readmes) {
    if (!readmePattern.test(file)) throw new Error(`--readme ${file}: only a README*.md at the top of the repository can be filled`);
    writes.set(file, Buffer.from(fillReadme(readFileSync(join(root, file), "utf8"), entries.blocks ?? {}, file)));
  }

  // Last line of defence: every path is one of the three kinds this script may write.
  for (const path of [...writes.keys(), ...deletes]) {
    const ok = /^skills\/[a-z0-9][a-z0-9-]*\/.+/.test(path) || Object.values(snapshotPaths).includes(path) || readmePattern.test(path);
    if (!ok || path.split("/").some((p) => p === ".." || p === ".")) throw new Error(`refusing to touch ${path}`);
  }
  const changed = [...writes].filter(([path, bytes]) => !existsSync(join(root, path)) || !readFileSync(join(root, path)).equals(bytes)).map(([path]) => path);
  return { writes, deletes, changed: [...changed, ...deletes].sort() };
}

export function applySync(root, plan) {
  for (const path of plan.deletes) rmSync(join(root, path));
  for (const path of plan.changed.filter((p) => plan.writes.has(p))) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), plan.writes.get(path));
  }
}

function parseArgs(argv) {
  const opts = { source: defaultSource, root: process.cwd(), skills: false, snapshots: false, readmes: [], check: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = () => {
      i += 1;
      if (argv[i] === undefined) throw new Error(`${arg} needs a value`);
      return argv[i];
    };
    if (arg === "--source") opts.source = value();
    else if (arg === "--root") opts.root = value();
    else if (arg === "--readme") opts.readmes.push(value());
    else if (arg === "--skills") opts.skills = true;
    else if (arg === "--snapshots") opts.snapshots = true;
    else if (arg === "--check") opts.check = true;
    else throw new Error(`unknown argument ${arg}`);
  }
  if (!opts.skills && !opts.snapshots && opts.readmes.length === 0) throw new Error("nothing to do: give --skills, --snapshots or --readme <file>");
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const plan = await planSync(opts);
  if (plan.changed.length === 0) {
    console.log("in step with the site: nothing to change");
    return;
  }
  for (const path of plan.changed) console.log(`${plan.deletes.includes(path) ? "delete" : "update"} ${path}`);
  if (opts.check) {
    console.error(`${plan.changed.length} file(s) differ from ${opts.source}`);
    process.exitCode = 1;
    return;
  }
  applySync(opts.root, plan);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(`sync-from-site: ${error.message}`);
    process.exitCode = 1;
  });
}
