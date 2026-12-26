#!/usr/bin/env node
// Local usage summary for the kickinpon-audit skill.
// Reads the records that coding agents keep on this machine and prints counts as JSON. more-records.mjs, next to this file,
// holds the readers for the tools other than Claude Code and Codex, for usage tables and for chat exports.
// It only reads local files and writes local output: it has no network code, and it never copies command
// arguments, file paths, script names, file contents or tool output into the summary (program names on the PATH are kept). User prompts are included only with --prompts, and conversation titles only with --titles.
// Node 18+ (22.13+ for the tools that keep a database, 22.15+ for compressed Codex logs), no dependencies.
//
// The summary format is kickinpon-usage-summary/4: it adds Antigravity, compressed Codex logs, and the share of the longest conversations and of subagents.
// Usage: node usage-summary.mjs [--days 30] [--only NAME,NAME] [--titles] [--prompts] [--schema] [--out FILE] [--dir NAME=DIR]
//        node usage-summary.mjs --table FILE --model-column NAME --usage-column NAME [--cost-column NAME] [--date-column NAME]
//        node usage-summary.mjs --chats FILE_OR_FOLDER [--titles]
// --only reads just the named tools. With --table or --chats and no --only, no tool records are read.
// --schema adds the structure of the log lines (key names and value types, never values), for fixing the script when a log format changes.
import { closeSync, createReadStream, existsSync, openSync, readSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { Buffer } from "node:buffer";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { defaultDirs, loadSqlite, readChats, readTable, recordFormats } from "./more-records.mjs";

export const FORMAT = "kickinpon-usage-summary/4";
const TITLE_CHARS = 100;
const TITLE_LIMIT = 200;
const PROMPT_CHARS = 300;
const PROMPT_LIMIT = 300;
const SAMPLE_SIZE = 20;
const LONGEST = 10;
// Subcommands kept in the shape: only these fixed, public names. Any other first argument (a script name, a package, a target) is dropped.
const SUBCOMMANDS = {
  git: "add am apply bisect blame branch checkout cherry-pick clean clone commit config describe diff fetch grep init log ls-files ls-remote ls-tree merge mv pull push rebase reflog remote reset restore rev-list rev-parse revert rm show stash status submodule switch tag worktree",
  gh: "api auth issue pr release repo run search workflow",
  npm: "ci exec init install link ls outdated pack publish run start test uninstall update version view",
  pnpm: "add dlx exec install remove run test update",
  yarn: "add install remove run test",
  docker: "build compose exec images inspect logs ps pull push rm rmi run start stop",
  cargo: "add bench build check clippy doc fmt install run test update",
  go: "build fmt generate get install mod run test vet",
  pip: "download freeze install list show uninstall",
  pip3: "download freeze install list show uninstall",
  uv: "add lock pip remove run sync tool venv",
  kubectl: "apply create delete describe exec get logs rollout scale",
  brew: "info install list search uninstall update upgrade",
};
for (const k of Object.keys(SUBCOMMANDS)) SUBCOMMANDS[k] = new Set(SUBCOMMANDS[k].split(" "));
const SCRIPT_FILE = /\.(sh|bash|zsh|py|js|mjs|cjs|ts|rb|pl|php|command)$/;
// Options of those programs that take a value: the value is skipped, so it is never read as the subcommand.
const VALUE_OPTIONS = new Set(["-C", "-c", "-n", "-f", "-w", "-p", "-R", "--namespace", "--context", "--prefix", "--cwd", "--dir", "--file", "--filter", "--workspace", "--project", "--repo", "--git-dir", "--work-tree", "--manifest-path", "--config", "--kubeconfig", "--host", "-H"]);
// Shell syntax words: not programs. Words in LEADING are dropped and the rest of the command is read; a command that starts with a word in SKIPPED is not counted.
const LEADING = new Set(["do", "then", "else", "!", "{", "if", "elif", "while", "until"]);
const SKIPPED = new Set(["for", "case", "esac", "fi", "done", "break", "continue", "exit", "return", "set", "export", "local", "unset", "}", "in", "function", "true", "false", ":"]);
const WRAPPERS = new Set(["sudo", "time", "env", "command", "exec", "nohup", "timeout", "nice", "xargs"]);
// Options of those wrappers that take a value.
const WRAPPER_VALUE_OPTIONS = new Set(["-u", "-g", "-k", "-s", "-n", "-C", "-I", "-P", "-L", "--user", "--group", "--signal", "--kill-after"]);

/** Split a shell line into simple commands on unquoted ; | & and newlines. Stops at a heredoc. */
export function splitCommands(line) {
  const out = [];
  let cur = "";
  let quote = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === "\\" && quote === '"') { cur += c + (line[i + 1] ?? ""); i++; continue; }
      if (c === quote) quote = null;
      cur += c;
    } else if (c === "'" || c === '"') { quote = c; cur += c; }
    else if (c === "\\") { cur += c + (line[i + 1] ?? ""); i++; }
    else if (c === "<" && line[i + 1] === "<") { break; }
    else if (c === "#" && (i === 0 || /\s/.test(line[i - 1]))) { while (i < line.length && line[i] !== "\n") i++; out.push(cur); cur = ""; }
    else if (c === "$" && line[i + 1] === "(") { cur += " "; i++; out.push(cur); cur = ""; }
    else if (c === "`") { out.push(cur); cur = ""; }
    else if (c === ";" || c === "|" || c === "&" || c === "\n" || c === "(" || c === ")") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}

/** The shape of one simple command: program name, plus the subcommand for well-known tools. No other arguments. Null for shell syntax (loops, conditions, assignments). */
export function commandShape(simple) {
  const words = simple.split(/\s+/).filter(Boolean);
  let i = 0;
  while (i < words.length && LEADING.has(words[i])) i++;
  if (i >= words.length || SKIPPED.has(words[i]) || /^[A-Za-z_][A-Za-z0-9_]*=[^\s]*$/.test(words.slice(i).join(" ")) || /^[^\s]*\)$/.test(words[i])) return null;
  for (; i < words.length; i++) {
    if (WRAPPER_VALUE_OPTIONS.has(words[i])) { i++; continue; }
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i]) || WRAPPERS.has(words[i]) || /^-/.test(words[i]) || /^\d+(\.\d+)?[smhd]?$/.test(words[i])) continue;
    break;
  }
  const first = words[i];
  if (!first || !/^[A-Za-z0-9_./@+~-]+$/.test(first)) return "(other)";
  // A path or a script file is the user's own program: its name is not kept.
  const program = basename(first);
  if (!program) return "(other)";
  const known = SUBCOMMANDS[program];
  if (!known) return first.includes("/") || SCRIPT_FILE.test(program) ? "(script)" : program;
  for (let j = i + 1; j < words.length; j++) {
    if (VALUE_OPTIONS.has(words[j])) { j++; continue; }
    if (/^-/.test(words[j])) continue;
    return known.has(words[j]) ? program + " " + words[j] : program;
  }
  return program;
}

function* walk(dir, endings = [".jsonl"]) {
  let names;
  try { names = readdirSync(dir).sort(); } catch { return; }
  for (const name of names) {
    const path = join(dir, name);
    let st;
    try { st = statSync(path); } catch { continue; }
    if (st.isDirectory()) yield* walk(path, endings);
    // A log and its compressed copy are the same conversation: the copy is left out.
    else if (endings.some((e) => name.endsWith(e)) && !(name.endsWith(".zst") && names.includes(name.slice(0, -4)))) yield { path, mtimeMs: st.mtimeMs };
  }
}

const textLength = (v) => (v == null ? 0 : typeof v === "string" ? v.length : Array.isArray(v) ? v.reduce((n, x) => n + textLength(typeof x === "object" && x ? x.text ?? x.content ?? x.output ?? "" : x), 0) : typeof v === "object" ? textLength(v.text ?? v.content ?? v.output ?? "") : String(v).length);

/** Structure of a value with every string, number and name of a free key replaced by its type. Used by --schema only. */
function shapeOf(v, depth = 0) {
  if (v === null) return "null";
  if (Array.isArray(v)) return v.length ? [shapeOf(v[0], depth + 1)] : [];
  if (typeof v === "string") { try { const j = JSON.parse(v); if (j && typeof j === "object") return { "(json string)": shapeOf(j, depth + 1) }; } catch { /* not JSON: a plain string */ } return "string"; }
  if (typeof v !== "object") return typeof v;
  if (depth > 4) return "object";
  const out = {};
  for (const k of Object.keys(v).sort()) out[/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(k) ? k : "(key)"] = k === "type" || k === "role" ? String(v[k]).slice(0, 40) : shapeOf(v[k], depth + 1);
  return out;
}

function noteSchema(state, o) {
  if (!state.schema) return;
  const p = o.payload ?? o.message ?? {};
  const kind = [o.type, p.type ?? p.role, /call/.test(String(p.type)) ? p.name : null].filter(Boolean).join("/");
  const text = JSON.stringify(shapeOf(o));
  const e = state.schema.get(kind) ?? { lines: 0, shapes: new Map() };
  e.lines++;
  if (e.shapes.size < 3 || e.shapes.has(text)) e.shapes.set(text, (e.shapes.get(text) ?? 0) + 1);
  state.schema.set(kind, e);
}

function newState(client, dirs, tested) {
  const found = dirs.filter((d) => existsSync(d));
  return { client, dir: found.length > 1 ? found : found[0] ?? dirs[0], dirs: found, tested, notRead: null, found: found.length > 0, files: 0, linesRead: 0, linesSkipped: 0, sessions: new Set(), models: new Map(), tools: new Map(), commands: new Map(), prompts: [], promptCount: 0, first: null, last: null, callTool: new Map(), conversations: new Map() };
}

function seen(state, ts) {
  if (!ts) return;
  if (!state.first || ts < state.first) state.first = ts;
  if (!state.last || ts > state.last) state.last = ts;
}

function addTool(state, session, tool, callId) {
  const t = state.tools.get(tool) ?? { calls: 0, sessions: new Set(), resultChars: 0 };
  t.calls++;
  t.sessions.add(session);
  state.tools.set(tool, t);
  if (callId) state.callTool.set(callId, tool);
}

function addResult(state, callId, chars) {
  const tool = state.callTool.get(callId);
  if (tool && state.tools.has(tool)) state.tools.get(tool).resultChars += chars;
}

function addCommandLine(state, session, line) {
  if (typeof line !== "string" || !line.trim()) return;
  for (const simple of splitCommands(line)) {
    const shape = commandShape(simple);
    if (shape === null) continue;
    const c = state.commands.get(shape) ?? { calls: 0, sessions: new Set(), lines: new Set() };
    c.calls++;
    c.sessions.add(session);
    c.lines.add(simple);
    state.commands.set(shape, c);
  }
}

function conversation(state, session) {
  let c = state.conversations.get(session);
  if (!c) { c = { turns: 0, tokens: 0, prompts: 0, promptChars: [], models: new Map(), helpers: new Map(), at: null, title: null, firstPrompt: null }; state.conversations.set(session, c); }
  return c;
}

const noteTime = (c, ts) => { if (ts && (!c.at || ts < c.at)) c.at = ts; };

/** `helper` names the subagent that used the tokens, when the records tell it apart from the conversation that started it. */
function addTokens(state, model, add, session, helper) {
  if (session !== undefined) {
    const c = conversation(state, session);
    c.turns += add.turns ?? 0;
    let sum = 0;
    for (const k of ["input", "output", "cacheRead", "cacheWrite"]) sum += add[k] ?? 0;
    c.tokens += sum;
    if (helper) c.helpers.set(helper, (c.helpers.get(helper) ?? 0) + sum);
    c.models.set(model, (c.models.get(model) ?? 0) + sum);
  }
  const m = state.models.get(model) ?? { turns: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  m.turns += add.turns ?? 0;
  for (const k of ["input", "output", "cacheRead", "cacheWrite"]) m[k] += add[k] ?? 0;
  state.models.set(model, m);
}

function addPrompt(state, session, ts, text, withPrompts) {
  if (typeof text !== "string") return;
  const t = text.trim();
  if (!t || t.startsWith("<") || t.startsWith("Caveat:")) return;
  state.promptCount++;
  const c = conversation(state, session);
  c.prompts++;
  c.promptChars.push(t.length);
  c.firstPrompt ??= t.slice(0, TITLE_CHARS);
  noteTime(c, ts);
  if (withPrompts) state.prompts.push({ client: state.client, session, at: ts ?? null, text: t.slice(0, PROMPT_CHARS) });
}

/**
 * Whether a compressed log is whole. Node's reader gives no error for a file that was cut off, so the sizes written in the
 * file are followed to its end: a file is a row of parts, and each part a header and blocks (RFC 8878).
 */
function isWhole(path) {
  const { size } = statSync(path);
  const fd = openSync(path, "r");
  const bytes = Buffer.alloc(8);
  const read = (at, count) => at + count <= size && readSync(fd, bytes, 0, count, at) === count;
  try {
    let at = 0;
    while (at < size) {
      if (!read(at, 4)) return false;
      const magic = bytes.readUInt32LE(0);
      if (magic >= 0x184d2a50 && magic <= 0x184d2a5f) {
        if (!read(at + 4, 4)) return false;
        at += 8 + bytes.readUInt32LE(0);
        if (at > size) return false;
        continue;
      }
      if (magic !== 0xfd2fb528 || !read(at + 4, 1)) return false;
      const flags = bytes[0];
      const single = (flags & 32) !== 0;
      at += 5 + (single ? 0 : 1) + [0, 1, 2, 4][flags & 3] + [single ? 1 : 0, 2, 4, 8][flags >> 6];
      for (let last = false; !last;) {
        if (!read(at, 3)) return false;
        const head = bytes.readUIntLE(0, 3);
        last = (head & 1) === 1;
        // A block of type 1 is one byte, repeated.
        at += 3 + (((head >> 1) & 3) === 1 ? 1 : head >> 3);
      }
      if (flags & 4) at += 4;
      if (at > size) return false;
    }
    return true;
  } finally { closeSync(fd); }
}

/** The bytes of a compressed log. Node's reader stops after one compressed part, and a log can hold several: go on where it stopped. */
async function* unpacked(path, unzstd) {
  const { size } = statSync(path);
  for (let start = 0; start < size;) {
    const out = unzstd();
    const raw = createReadStream(path, { start });
    raw.on("error", (e) => out.destroy(e));
    raw.pipe(out);
    yield* out;
    raw.destroy();
    if (!(out.bytesWritten > 0)) throw new Error("not a compressed log");
    start += out.bytesWritten;
  }
  if (!isWhole(path)) throw new Error("the log was cut off");
}

async function eachLine(path, fn, state, unzstd) {
  const input = path.endsWith(".zst") ? Readable.from(unpacked(path, unzstd)) : createReadStream(path, { encoding: "utf8" });
  // Not every Node version passes an error of the input on through readline: remember it and end the lines.
  let failure = null;
  const rl = createInterface({ input, crlfDelay: Infinity });
  input.on("error", (e) => { failure = e; rl.close(); });
  try {
    for await (const raw of rl) {
      if (!raw.trim()) continue;
      let obj;
      try { obj = JSON.parse(raw); } catch { state.linesSkipped++; continue; }
      state.linesRead++;
      noteSchema(state, obj);
      try { fn(obj); } catch { state.linesSkipped++; }
    }
  } catch (e) { failure = e; }
  if (failure) state.notRead = "a log could not be read to its end";
}

async function readClaude(state, cutoff, withPrompts) {
  for (const file of state.dirs.flatMap((d) => [...walk(d)])) {
    if (file.mtimeMs < cutoff) continue;
    state.files++;
    const usageById = new Map();
    const fallback = basename(file.path, ".jsonl");
    await eachLine(file.path, (o) => {
      const ts = o.timestamp;
      if (ts && Date.parse(ts) < cutoff) return;
      const session = o.sessionId ?? fallback;
      const msg = o.message;
      if (o.type === "assistant" && msg) {
        state.sessions.add(session);
        seen(state, ts);
        for (const block of Array.isArray(msg.content) ? msg.content : []) {
          if (block?.type !== "tool_use") continue;
          addTool(state, session, String(block.name), block.id);
          if (block.name === "Bash") addCommandLine(state, session, block.input?.command);
        }
        // One API answer is written as several lines with the same message id and the same usage: count it once.
        if (msg.usage) usageById.set(msg.id ?? o.uuid, { model: msg.model ?? "unknown", usage: msg.usage, session, helper: o.isSidechain ? o.agentId ?? fallback : null });
      } else if (o.type === "user" && msg) {
        seen(state, ts);
        if (typeof msg.content === "string") {
          if (!o.isMeta && !o.isSidechain) addPrompt(state, session, ts, msg.content, withPrompts);
        } else if (Array.isArray(msg.content)) {
          for (const block of msg.content) {
            if (block?.type === "tool_result") addResult(state, block.tool_use_id, textLength(block.content));
            else if (block?.type === "text" && !o.isMeta && !o.isSidechain) addPrompt(state, session, ts, block.text, withPrompts);
          }
        }
      }
    }, state);
    for (const { model, usage, session, helper } of usageById.values()) {
      if (model === "<synthetic>") continue;
      addTokens(state, model, { turns: 1, input: usage.input_tokens, output: usage.output_tokens, cacheRead: usage.cache_read_input_tokens, cacheWrite: usage.cache_creation_input_tokens }, session, helper);
    }
  }
}

function codexCommand(args) {
  const c = args?.command ?? args?.cmd;
  if (typeof c === "string") return c;
  if (!Array.isArray(c)) return null;
  if (c.length >= 3 && /^(-lc|-c)$/.test(c[1])) return String(c[2]);
  return c.join(" ");
}

async function readCodex(state, cutoff, withPrompts, unzstd) {
  for (const file of state.dirs.flatMap((d) => [...walk(d, [".jsonl", ".jsonl.zst"])])) {
    if (file.mtimeMs < cutoff) continue;
    if (file.path.endsWith(".zst")) {
      if (!unzstd) { state.notRead = "some logs are compressed (.zst): reading them needs Node 22.15 or later"; continue; }
      state.tested = "real records; compressed logs on made-up samples only";
    }
    state.files++;
    const session = basename(basename(file.path, ".zst"), ".jsonl");
    let model = "unknown";
    let before = { input: 0, output: 0, cacheRead: 0 };
    let active = false;
    await eachLine(file.path, (o) => {
      const ts = o.timestamp;
      const old = ts && Date.parse(ts) < cutoff;
      const p = o.payload ?? {};
      if (o.type === "event_msg" && p.type === "token_count" && p.info?.total_token_usage) {
        // Codex reports running totals for the session: each change belongs to the model in use at that moment.
        const t = p.info.total_token_usage;
        const cached = t.cached_input_tokens ?? 0;
        const now = { input: Math.max(0, (t.input_tokens ?? 0) - cached), output: t.output_tokens ?? 0, cacheRead: cached };
        // A total that went down means the count started again.
        const restarted = Object.keys(now).some((k) => now[k] < before[k]);
        const add = Object.fromEntries(Object.keys(now).map((k) => [k, restarted ? now[k] : now[k] - before[k]]));
        before = now;
        if (!old && add.input + add.output + add.cacheRead > 0) addTokens(state, model, { turns: 1, ...add }, session);
        return;
      }
      if (old && o.type !== "turn_context") return;
      if (o.type === "turn_context") { if (p.model) model = String(p.model); return; }
      if (o.type === "event_msg") {
        if (p.type === "user_message") { active = true; seen(state, ts); addPrompt(state, session, ts, p.message, withPrompts); }
        return;
      }
      if (o.type !== "response_item") return;
      if (p.type === "function_call" || p.type === "custom_tool_call" || p.type === "local_shell_call") {
        active = true;
        seen(state, ts);
        const name = p.type === "local_shell_call" ? "shell" : String(p.name);
        addTool(state, session, name, p.call_id);
        let args = p.type === "local_shell_call" ? p.action : p.arguments;
        if (typeof args === "string") { try { args = JSON.parse(args); } catch { args = null; } }
        const line = codexCommand(args);
        if (line) addCommandLine(state, session, line);
      } else if (p.type === "function_call_output" || p.type === "custom_tool_call_output") {
        addResult(state, p.call_id, textLength(p.output));
      }
    }, state, unzstd);
    if (active) state.sessions.add(session);
  }
}

const iso = (ms) => (ms === null || ms === undefined ? null : new Date(ms).toISOString());

/** What a reader in more-records.mjs may write to: counts, prompts and titles, never paths or contents. */
function sinkOf(state, withPrompts) {
  return {
    file: () => { state.files++; },
    skipped: () => { state.linesSkipped++; },
    notRead: (reason) => { state.notRead = reason; },
    title: (session, text) => { if (typeof text === "string" && text.trim()) conversation(state, session).title = text.trim().slice(0, TITLE_CHARS); },
    prompt: (session, ms, text) => { state.sessions.add(session); seen(state, iso(ms)); addPrompt(state, session, iso(ms), text, withPrompts); },
    answer: (session, ms, model, tokens, helper) => {
      if (!(tokens.input + tokens.output + tokens.cacheRead + tokens.cacheWrite > 0)) return;
      state.linesRead++;
      state.sessions.add(session);
      seen(state, iso(ms));
      addTokens(state, model, { turns: 1, ...tokens }, session, helper);
      noteTime(conversation(state, session), iso(ms));
    },
  };
}

const byAmount = (map, name) => [...map].map(([model, n]) => ({ model, [name]: n })).sort((a, b) => b[name] - a[name] || a.model.localeCompare(b.model));

/** Titles of conversations, at most TITLE_LIMIT, evenly spaced in time order: the same records give the same list. */
function titleList(states, chats) {
  const all = [
    ...states.flatMap((s) => [...s.conversations.values()].filter((c) => c.turns > 0 || c.prompts > 0).map((c) => ({ client: s.client, at: c.at, title: c.title ?? c.firstPrompt, tokens: c.tokens, models: byAmount(c.models, "tokens") }))),
    ...chats.map((c) => ({ client: c.client, at: iso(c.at), title: (c.title?.trim() || c.text?.trim() || "").slice(0, TITLE_CHARS) || null, tokens: null, models: byAmount(c.models, "answers") })),
  ];
  const titled = all.filter((c) => c.title).sort((a, b) => String(a.at).localeCompare(String(b.at)) || a.client.localeCompare(b.client) || a.title.localeCompare(b.title));
  const picks = titled.length <= TITLE_LIMIT ? titled : Array.from({ length: TITLE_LIMIT }, (_, i) => titled[Math.floor((i * titled.length) / TITLE_LIMIT)]);
  return { conversations: all.length, withoutTitle: all.length - titled.length, listed: picks.length, list: picks.map((c) => ({ ...c, at: c.at?.slice(0, 10) ?? null })) };
}

const middleAndMax = (values) => {
  if (!values.length) return { median: 0, max: 0 };
  const v = [...values].sort((a, b) => a - b);
  const mid = v.length >> 1;
  return { median: v.length % 2 ? v[mid] : Math.round((v[mid - 1] + v[mid]) / 2), max: v[v.length - 1] };
};

/** Per-conversation counts: numbers and the client name only, no session id, path, title or content. subagents is null where the records do not tell them apart. */
function conversationCounts(states) {
  const told = (client) => client === "claude-code" || recordFormats.some((f) => f.client === client && f.helpers === true);
  const all = states.flatMap((s) => [...s.conversations.values()].filter((c) => c.turns > 0 || c.prompts > 0).map((c) => ({ client: s.client, ...c })));
  const longest = [...all].sort((a, b) => b.tokens - a.tokens || b.turns - a.turns || b.prompts - a.prompts || a.client.localeCompare(b.client)).slice(0, LONGEST);
  const total = all.reduce((n, c) => n + c.tokens, 0);
  const share = (n) => (total ? Math.round((n / total) * 1000) / 1000 : 0);
  const helpersOf = (c) => (told(c.client) ? { count: c.helpers.size, tokens: [...c.helpers.values()].reduce((a, b) => a + b, 0) } : null);
  const notKnownFor = [...new Set(all.map((c) => c.client))].filter((client) => !told(client));
  const known = all.map(helpersOf).filter(Boolean);
  const helpers = known.reduce((a, b) => ({ count: a.count + b.count, tokens: a.tokens + b.tokens }), { count: 0, tokens: 0 });
  return {
    count: all.length,
    totalTokens: total,
    subagents: known.length ? { ...helpers, share: share(helpers.tokens), notKnownFor } : null,
    turns: middleAndMax(all.map((c) => c.turns)),
    tokens: middleAndMax(all.map((c) => c.tokens)),
    promptsPerConversation: middleAndMax(all.map((c) => c.prompts)),
    promptChars: middleAndMax(all.flatMap((c) => c.promptChars)),
    longest: longest.map((c) => ({ client: c.client, turns: c.turns, tokens: c.tokens, share: share(c.tokens), prompts: c.prompts, subagents: helpersOf(c), models: byAmount(c.models, "tokens") })),
  };
}

/** A fixed sample: evenly spaced over the prompts in time order, so the same logs give the same sample. `next` is the request that followed in the same conversation. */
function promptSample(all) {
  const ordered = [...all].sort((a, b) => String(a.at).localeCompare(String(b.at)) || a.client.localeCompare(b.client) || a.text.localeCompare(b.text));
  const n = ordered.length;
  const picks = n <= SAMPLE_SIZE ? ordered.map((_, i) => i) : Array.from({ length: SAMPLE_SIZE }, (_, i) => Math.floor((i * n) / SAMPLE_SIZE));
  return picks.map((i) => {
    const p = ordered[i];
    const next = ordered.slice(i + 1).find((q) => q.client === p.client && q.session === p.session);
    return { client: p.client, text: p.text, next: next ? next.text : null };
  });
}

const byCalls = (a, b) => b.calls - a.calls || (a.tool ?? a.shape).localeCompare(b.tool ?? b.shape);

/** Every tool whose records can be read, by the name used with --only and --dir. */
export const clients = ["claude-code", "codex", ...recordFormats.map((f) => f.client)];

export async function summarize({ claudeDir, codexDir, dirs = {}, only, table, chats, titles = false, days = 30, prompts = false, schema = false, now = Date.now(), sqlite = loadSqlite, unzstd = zlib.createZstdDecompress } = {}) {
  const cutoff = now - days * 86400000;
  const wanted = only ?? (table || chats ? [] : clients);
  for (const name of [...wanted, ...Object.keys(dirs)]) if (!clients.includes(name)) throw new Error(`Unknown tool: ${name}. Known: ${clients.join(", ")}`);
  const states = [];
  const start = (client, defaults, tested) => {
    const state = newState(client, dirs[client] ? [dirs[client]].flat() : defaults, tested);
    if (schema) state.schema = new Map();
    states.push(state);
    return state;
  };
  if (wanted.includes("claude-code")) await readClaude(start("claude-code", [claudeDir ?? join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "projects")], "real records"), cutoff, prompts);
  if (wanted.includes("codex")) await readCodex(start("codex", [codexDir ?? join(process.env.CODEX_HOME ?? join(homedir(), ".codex"), "sessions")], "real records"), cutoff, prompts, unzstd);
  for (const f of recordFormats.filter((x) => wanted.includes(x.client))) {
    const state = start(f.client, defaultDirs(f), f.tested);
    for (const dir of f.together ? [state.dirs] : state.dirs) {
      try { f.read(dir, sinkOf(state, prompts), { cutoff, sqlite }); } catch { state.notRead = "the records could not be read, or only in part: their format may have changed"; }
    }
  }
  const exported = chats ? readChats(chats) : null;
  const out = {
    format: FORMAT,
    generatedAt: new Date(now).toISOString(),
    days,
    note: "Counts read from local session logs. Command shapes keep the name of a program found on the PATH (and a subcommand from a fixed list for well-known tools); a program given by path or a script file is counted as (script). Arguments, paths, file contents and tool output are not copied. resultChars is the number of characters tools returned into the model's context. Token numbers are the ones the logs record. conversations counts each session once: turns (model answers), tokens (input, output and cache tokens added together), prompts (the user's requests) and promptChars (their length in characters); longest lists the largest by tokens, with the tokens of each model. A share is a part of totalTokens, from 0 to 1. subagents counts the helpers that a conversation started; their tokens are part of that conversation. It is null where the records do not tell them apart, which is not the same as none: only Claude Code, OpenCode, Kilo and Antigravity do. notKnownFor names the counted tools it leaves out. tools and commands are counted for Claude Code and Codex only. tested says whether the reader of a source was tried on real records or on made-up samples only; notRead says why a record that exists was not read.",
    sources: states.map((s) => ({ client: s.client, dir: s.dir, found: s.found, tested: s.tested, notRead: s.notRead, files: s.files, sessions: s.sessions.size, userPrompts: s.promptCount, linesRead: s.linesRead, linesSkipped: s.linesSkipped, first: s.first, last: s.last })),
    models: states.flatMap((s) => [...s.models].map(([model, m]) => ({ client: s.client, model, ...m }))),
    tools: states.flatMap((s) => [...s.tools].map(([tool, t]) => ({ client: s.client, tool, calls: t.calls, sessions: t.sessions.size, resultChars: t.resultChars })).sort(byCalls)),
    conversations: conversationCounts(states),
    commands: states.flatMap((s) => [...s.commands].map(([shape, c]) => ({ client: s.client, shape, calls: c.calls, sessions: c.sessions.size, distinctLines: c.lines.size })).sort(byCalls)),
  };
  if (table) out.table = readTable(table.file, table);
  if (exported) out.chats = exported.summary;
  if (titles) out.titles = titleList(states, exported?.conversations ?? []);
  if (schema) {
    out.schema = states.flatMap((s) => [...s.schema].map(([kind, e]) => ({ client: s.client, kind, lines: e.lines, shapes: [...e.shapes].map(([text, lines]) => ({ lines, shape: JSON.parse(text) })) })));
  }
  if (prompts) {
    const all = states.flatMap((s) => s.prompts).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    out.prompts = all.slice(0, PROMPT_LIMIT);
    out.promptsOmitted = Math.max(0, all.length - PROMPT_LIMIT);
    out.promptSample = promptSample(out.prompts);
  }
  return out;
}

function parseArgs(argv) {
  const opts = {};
  const table = {};
  const value = (name, i) => { if (argv[i] === undefined) throw new Error(name + " needs a value"); return argv[i]; };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--prompts") opts.prompts = true;
    else if (a === "--schema") opts.schema = true;
    else if (a === "--titles") opts.titles = true;
    else if (a === "--only") opts.only = value(a, ++i).split(",").map((x) => x.trim()).filter(Boolean);
    else if (a === "--dir") { const [, name, dir] = /^([^=]+)=(.+)$/.exec(value(a, ++i)) ?? []; if (!name) throw new Error("--dir needs NAME=DIR"); opts.dirs = { ...opts.dirs, [name]: dir }; }
    else if (a === "--chats") opts.chats = value(a, ++i);
    else if (a === "--table") table.file = value(a, ++i);
    else if (a === "--model-column") table.model = value(a, ++i);
    else if (a === "--usage-column") table.usage = value(a, ++i);
    else if (a === "--cost-column") table.cost = value(a, ++i);
    else if (a === "--date-column") table.date = value(a, ++i);
    else if (a === "--days") opts.days = Number(argv[++i]);
    else if (a === "--out") opts.out = argv[++i];
    else if (a === "--claude-dir") opts.claudeDir = argv[++i];
    else if (a === "--codex-dir") opts.codexDir = argv[++i];
    else throw new Error("Unknown option: " + a);
  }
  if (table.file) opts.table = table;
  if (opts.days !== undefined && !(opts.days > 0)) throw new Error("--days needs a positive number");
  return opts;
}

const startedDirectly = () => {
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
};

if (process.argv[1] && startedDirectly()) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    const text = JSON.stringify(await summarize(opts), null, 2) + "\n";
    if (opts.out) { writeFileSync(opts.out, text, { mode: 0o600 }); console.error("Wrote " + opts.out); }
    else process.stdout.write(text);
  } catch (e) {
    console.error(String(e.message ?? e));
    process.exit(1);
  }
}
