#!/usr/bin/env node
// Local usage summary for the kickinpon-audit skill.
// Reads the session logs that coding agents keep on this machine (Claude Code, Codex) and prints counts as JSON.
// It only reads local files and writes local output: it has no network code, and it never copies command
// arguments, file paths, script names, file contents or tool output into the summary (program names on the PATH are kept). User prompts are included only with --prompts.
// Node 18+, no dependencies.
//
// The summary format is kickinpon-usage-summary/2: it adds per-conversation counts and, with --prompts, a fixed sample of 20 requests.
// Usage: node usage-summary.mjs [--days 30] [--prompts] [--schema] [--out FILE] [--claude-dir DIR] [--codex-dir DIR]
// --schema adds the structure of the log lines (key names and value types, never values), for fixing the script when a log format changes.
import { createReadStream, existsSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

export const FORMAT = "kickinpon-usage-summary/2";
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

function* walk(dir) {
  let names;
  try { names = readdirSync(dir).sort(); } catch { return; }
  for (const name of names) {
    const path = join(dir, name);
    let st;
    try { st = statSync(path); } catch { continue; }
    if (st.isDirectory()) yield* walk(path);
    else if (name.endsWith(".jsonl")) yield { path, mtimeMs: st.mtimeMs };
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

function newState(client, dir) {
  return { client, dir, found: existsSync(dir), files: 0, linesRead: 0, linesSkipped: 0, sessions: new Set(), models: new Map(), tools: new Map(), commands: new Map(), prompts: [], promptCount: 0, first: null, last: null, callTool: new Map(), conversations: new Map() };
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
  if (!c) { c = { turns: 0, tokens: 0, prompts: 0, promptChars: [] }; state.conversations.set(session, c); }
  return c;
}

function addTokens(state, model, add, session) {
  if (session !== undefined) {
    const c = conversation(state, session);
    c.turns += add.turns ?? 0;
    for (const k of ["input", "output", "cacheRead", "cacheWrite"]) c.tokens += add[k] ?? 0;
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
  if (withPrompts) state.prompts.push({ client: state.client, session, at: ts ?? null, text: t.slice(0, PROMPT_CHARS) });
}

async function eachLine(path, fn, state) {
  const rl = createInterface({ input: createReadStream(path, { encoding: "utf8" }), crlfDelay: Infinity });
  for await (const raw of rl) {
    if (!raw.trim()) continue;
    let obj;
    try { obj = JSON.parse(raw); } catch { state.linesSkipped++; continue; }
    state.linesRead++;
    noteSchema(state, obj);
    try { fn(obj); } catch { state.linesSkipped++; }
  }
}

async function readClaude(state, cutoff, withPrompts) {
  for (const file of walk(state.dir)) {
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
        if (msg.usage) usageById.set(msg.id ?? o.uuid, { model: msg.model ?? "unknown", usage: msg.usage, session });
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
    for (const { model, usage, session } of usageById.values()) {
      if (model === "<synthetic>") continue;
      addTokens(state, model, { turns: 1, input: usage.input_tokens, output: usage.output_tokens, cacheRead: usage.cache_read_input_tokens, cacheWrite: usage.cache_creation_input_tokens }, session);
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

async function readCodex(state, cutoff, withPrompts) {
  for (const file of walk(state.dir)) {
    if (file.mtimeMs < cutoff) continue;
    state.files++;
    const session = basename(file.path, ".jsonl");
    let model = "unknown";
    let total = null;
    let turns = 0;
    let active = false;
    await eachLine(file.path, (o) => {
      const ts = o.timestamp;
      if (ts && Date.parse(ts) < cutoff) return;
      const p = o.payload ?? {};
      if (o.type === "turn_context") { if (p.model) model = String(p.model); return; }
      if (o.type === "event_msg") {
        if (p.type === "user_message") { active = true; seen(state, ts); addPrompt(state, session, ts, p.message, withPrompts); }
        // Codex reports running totals for the session: keep the latest.
        if (p.type === "token_count" && p.info?.total_token_usage) { total = p.info.total_token_usage; turns++; }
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
    }, state);
    if (active) state.sessions.add(session);
    if (total) {
      const cached = total.cached_input_tokens ?? 0;
      addTokens(state, model, { turns, input: Math.max(0, (total.input_tokens ?? 0) - cached), output: total.output_tokens ?? 0, cacheRead: cached }, session);
    }
  }
}

const middleAndMax = (values) => {
  if (!values.length) return { median: 0, max: 0 };
  const v = [...values].sort((a, b) => a - b);
  const mid = v.length >> 1;
  return { median: v.length % 2 ? v[mid] : Math.round((v[mid - 1] + v[mid]) / 2), max: v[v.length - 1] };
};

/** Per-conversation counts: numbers and the client name only, no session id, path, title or content. */
function conversationCounts(states) {
  const all = states.flatMap((s) => [...s.conversations.values()].filter((c) => c.turns > 0 || c.prompts > 0).map((c) => ({ client: s.client, ...c })));
  const longest = [...all].sort((a, b) => b.tokens - a.tokens || b.turns - a.turns || b.prompts - a.prompts || a.client.localeCompare(b.client)).slice(0, LONGEST);
  return {
    count: all.length,
    turns: middleAndMax(all.map((c) => c.turns)),
    tokens: middleAndMax(all.map((c) => c.tokens)),
    promptsPerConversation: middleAndMax(all.map((c) => c.prompts)),
    promptChars: middleAndMax(all.flatMap((c) => c.promptChars)),
    longest: longest.map((c) => ({ client: c.client, turns: c.turns, tokens: c.tokens, prompts: c.prompts })),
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

export async function summarize({ claudeDir, codexDir, days = 30, prompts = false, schema = false, now = Date.now() } = {}) {
  const cutoff = now - days * 86400000;
  const claude = newState("claude-code", claudeDir ?? join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "projects"));
  const codex = newState("codex", codexDir ?? join(process.env.CODEX_HOME ?? join(homedir(), ".codex"), "sessions"));
  if (schema) { claude.schema = new Map(); codex.schema = new Map(); }
  await readClaude(claude, cutoff, prompts);
  await readCodex(codex, cutoff, prompts);
  const states = [claude, codex];
  const out = {
    format: FORMAT,
    generatedAt: new Date(now).toISOString(),
    days,
    note: "Counts read from local session logs. Command shapes keep the name of a program found on the PATH (and a subcommand from a fixed list for well-known tools); a program given by path or a script file is counted as (script). Arguments, paths, file contents and tool output are not copied. resultChars is the number of characters tools returned into the model's context. Token numbers are the ones the logs record. conversations counts each session once: turns (model answers), tokens (input, output and cache tokens added together), prompts (the user's requests) and promptChars (their length in characters); longest lists the largest by tokens.",
    sources: states.map((s) => ({ client: s.client, dir: s.dir, found: s.found, files: s.files, sessions: s.sessions.size, userPrompts: s.promptCount, linesRead: s.linesRead, linesSkipped: s.linesSkipped, first: s.first, last: s.last })),
    models: states.flatMap((s) => [...s.models].map(([model, m]) => ({ client: s.client, model, ...m }))),
    tools: states.flatMap((s) => [...s.tools].map(([tool, t]) => ({ client: s.client, tool, calls: t.calls, sessions: t.sessions.size, resultChars: t.resultChars })).sort(byCalls)),
    conversations: conversationCounts(states),
    commands: states.flatMap((s) => [...s.commands].map(([shape, c]) => ({ client: s.client, shape, calls: c.calls, sessions: c.sessions.size, distinctLines: c.lines.size })).sort(byCalls)),
  };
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
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--prompts") opts.prompts = true;
    else if (a === "--schema") opts.schema = true;
    else if (a === "--days") opts.days = Number(argv[++i]);
    else if (a === "--out") opts.out = argv[++i];
    else if (a === "--claude-dir") opts.claudeDir = argv[++i];
    else if (a === "--codex-dir") opts.codexDir = argv[++i];
    else throw new Error("Unknown option: " + a);
  }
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
