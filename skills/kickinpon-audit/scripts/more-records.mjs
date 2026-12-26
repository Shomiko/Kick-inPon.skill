// More records for usage-summary.mjs: further coding tools, usage tables and chat exports.
// Like the main script it only reads local files: no network code, no other program is started, no dependencies.
// To add a tool, add one entry to `recordFormats` and a made-up sample to the tests. See CONTRIBUTING.md in the skill repository.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { TextDecoder, TextEncoder } from "node:util";

const listDir = (dir) => { try { return readdirSync(dir).sort(); } catch { return []; } };
const statOf = (path) => { try { return statSync(path); } catch { return null; } };
const num = (v) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

/** Milliseconds from a number (seconds or milliseconds) or a date text; null when it is neither. */
export function toMs(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v < 1e12 ? v * 1000 : v;
  if (typeof v !== "string" || !v) return null;
  // SQLite writes "2026-12-10 11:00:00" and means UTC.
  const ms = Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(v) ? v.replace(" ", "T") + "Z" : v);
  return Number.isNaN(ms) ? null : ms;
}

const textOf = (content) => (typeof content === "string" ? content : Array.isArray(content) ? content.map((c) => (typeof c === "string" ? c : typeof c?.text === "string" ? c.text : "")).filter(Boolean).join(" ") : "");

// ───── Coding tools ─────

// The places VS Code and editors built on it keep an extension's data.
function extensionDirs(extension, home, platform) {
  const base = platform === "darwin" ? join(home, "Library", "Application Support") : platform === "win32" ? join(home, "AppData", "Roaming") : join(home, ".config");
  return [...["Code", "Code - Insiders", "VSCodium", "Cursor", "Windsurf"].map((app) => join(base, app, "User", "globalStorage", extension)), join(home, ".vscode-server", "data", "User", "globalStorage", extension)];
}

/**
 * Cline, Roo Code and the Kilo Code extension: tasks/<id>/ui_messages.json holds one "api_req_started" entry per request
 * with its tokens; the model is on the entry itself or in the <model> tag of the request in api_conversation_history.json.
 */
function readTasks(dir, sink, { cutoff }) {
  for (const id of listDir(join(dir, "tasks"))) {
    const path = join(dir, "tasks", id, "ui_messages.json");
    const st = statOf(path);
    if (!st?.isFile() || st.mtimeMs < cutoff) continue;
    let messages;
    try { messages = JSON.parse(readFileSync(path, "utf8")); } catch { sink.skipped(); continue; }
    if (!Array.isArray(messages)) { sink.skipped(); continue; }
    sink.file();
    const requests = messages.filter((m) => m?.type === "say" && m.say === "api_req_started");
    const models = taggedModels(join(dir, "tasks", id, "api_conversation_history.json"));
    // A task can run for weeks: each entry is checked against the period, not only the file.
    const inPeriod = (m) => { const at = toMs(m.ts); return at === null || at >= cutoff; };
    let model = "unknown";
    requests.forEach((m, i) => {
      // The history entry of a request is written just after the request starts and before the next one does.
      const until = requests[i + 1]?.ts ?? Infinity;
      const tagged = models.timed ? models.list.find((x) => x.model && x.ts >= m.ts && x.ts < until) : models.list[i];
      model = m.modelInfo?.modelId ?? tagged?.model ?? model;
      if (model === "unknown") model = models.list.find((x) => x.model)?.model ?? model;
      if (!inPeriod(m)) return;
      let usage;
      try { usage = JSON.parse(m.text); } catch { sink.skipped(); return; }
      const tokens = { input: num(usage.tokensIn), output: num(usage.tokensOut), cacheRead: num(usage.cacheReads), cacheWrite: num(usage.cacheWrites) };
      sink.answer(id, toMs(m.ts), String(model), tokens);
    });
    const asked = messages.filter((m) => m?.type === "say" && (m.say === "user_feedback" || m === messages[0]));
    // The first request names the task, also when it is older than the period.
    if (asked[0] && [...requests, ...asked].some(inPeriod)) sink.title(id, asked[0].text);
    asked.filter(inPeriod).forEach((m) => sink.prompt(id, toMs(m.ts), m.text));
  }
}

function taggedModels(path) {
  let history;
  try { history = JSON.parse(readFileSync(path, "utf8")); } catch { return { timed: false, list: [] }; }
  const list = [];
  for (const m of Array.isArray(history) ? history : []) {
    if (m?.role !== "user") continue;
    const tag = /<model>([^<]+)<\/model>/.exec(textOf(m.content));
    list.push({ ts: m.ts, model: tag ? tag[1].trim() : null });
  }
  return { timed: list.length > 0 && list.every((x) => typeof x.ts === "number"), list };
}

/** OpenCode and Kilo: a SQLite database with one row per message; the model and the tokens are in the row's JSON. */
function readMessageDatabase(prefix) {
  return (dir, sink, { cutoff, sqlite }) => {
    for (const name of listDir(dir).filter((n) => n.startsWith(prefix) && n.endsWith(".db"))) {
      withDatabase(join(dir, name), sqlite, sink, (db) => {
        const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
        const sessions = new Map();
        for (const table of ["session", "session_v2"].filter((t) => tables.has(t))) {
          for (const r of db.prepare(`SELECT id, parent_id, CAST(title AS TEXT) AS title FROM ${table}`).all()) sessions.set(r.id, r);
        }
        // A task started by another conversation (a subagent) counts with that conversation.
        const top = (id) => { const been = new Set(); let at = id; while (sessions.get(at)?.parent_id && !been.has(at)) { been.add(at); at = sessions.get(at).parent_id; } return at; };
        const done = new Set();
        const take = (r, data, role, promptText) => {
          if (done.has(r.id)) return;
          done.add(r.id);
          const at = toMs(r.time_created);
          if (at !== null && at < cutoff) return;
          const session = top(r.session_id);
          sink.title(session, sessions.get(session)?.title);
          if (role === "user") { if (r.session_id === session) sink.prompt(session, at, promptText); return; }
          const t = data.tokens ?? {};
          const model = data.modelID ?? (typeof data.model === "object" ? data.model?.id : data.model) ?? "unknown";
          sink.answer(session, at, String(model), { input: num(t.input), output: num(t.output) + num(t.reasoning), cacheRead: num(t.cache?.read), cacheWrite: num(t.cache?.write) }, r.session_id === session ? null : r.session_id);
        };
        if (tables.has("message")) {
          const texts = new Map();
          if (tables.has("part")) {
            const parts = db.prepare("SELECT p.message_id AS id, json_extract(CAST(p.data AS TEXT), '$.text') AS text FROM part p JOIN message m ON m.id = p.message_id WHERE json_extract(CAST(m.data AS TEXT), '$.role') = 'user' AND json_extract(CAST(p.data AS TEXT), '$.type') = 'text' AND json_extract(CAST(p.data AS TEXT), '$.synthetic') IS NOT 1");
            for (const p of parts.iterate()) texts.set(p.id, [texts.get(p.id), p.text].filter(Boolean).join(" "));
          }
          for (const r of db.prepare("SELECT id, session_id, time_created, CAST(data AS TEXT) AS data FROM message ORDER BY time_created, id").iterate()) {
            let data;
            try { data = JSON.parse(r.data); } catch { sink.skipped(); continue; }
            if (data.role === "user" || data.role === "assistant") take(r, data, data.role, texts.get(r.id));
          }
        }
        if (tables.has("session_message")) {
          for (const r of db.prepare("SELECT id, session_id, type, time_created, CAST(data AS TEXT) AS data FROM session_message ORDER BY time_created, id").iterate()) {
            if (!["user", "assistant", "compaction"].includes(r.type)) continue;
            let data;
            try { data = JSON.parse(r.data); } catch { sink.skipped(); continue; }
            take(r, data, r.type === "user" ? "user" : "assistant", data.text);
          }
        }
        if (!tables.has("message") && !tables.has("session_message")) sink.notRead("the database has no table this script knows");
      });
    }
  };
}

/** GitHub Copilot CLI: session-store.db has one row per request, with the model. Input includes the cached tokens. */
function readCopilot(dir, sink, { cutoff, sqlite }) {
  const path = join(dir, "session-store.db");
  if (!existsSync(path)) return;
  withDatabase(path, sqlite, sink, (db) => {
    const columns = new Set(db.prepare("SELECT name FROM pragma_table_info('sessions')").all().map((r) => r.name));
    const titles = new Map(columns.has("summary") ? db.prepare("SELECT id, summary FROM sessions").all().map((r) => [r.id, r.summary]) : []);
    for (const r of db.prepare("SELECT session_id, model, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, created_at FROM assistant_usage_events ORDER BY id").iterate()) {
      const at = toMs(r.created_at);
      if (!r.session_id || (at !== null && at < cutoff)) continue;
      const cacheRead = num(r.cache_read_tokens);
      const cacheWrite = num(r.cache_write_tokens);
      sink.title(r.session_id, titles.get(r.session_id));
      sink.answer(r.session_id, at, r.model || "unknown", { input: Math.max(0, num(r.input_tokens) - cacheRead - cacheWrite), output: num(r.output_tokens), cacheRead, cacheWrite });
    }
  });
}

function withDatabase(path, sqlite, sink, read) {
  const st = statOf(path);
  if (!st?.isFile()) return;
  const reader = typeof sqlite === "function" ? sqlite() : sqlite;
  if (!reader) { sink.notRead("this record is a database: reading it needs Node 22.13 or later"); return; }
  let db;
  try {
    db = new reader.DatabaseSync(path, { readOnly: true });
    read(db);
    sink.file();
  } catch { sink.notRead("the database could not be read, or only in part: it is in use, or its format has changed"); } finally { try { db?.close(); } catch { /* it was never open */ } }
}

/** Gemini CLI: tmp/<project>/chats/session-*.json (one object) or .jsonl (one line per message). Input includes the cached tokens. */
function readGemini(dir, sink, { cutoff }) {
  for (const project of listDir(dir)) {
    for (const name of listDir(join(dir, project, "chats"))) {
      if (!/^session-.*\.jsonl?$/.test(name)) continue;
      const path = join(dir, project, "chats", name);
      if ((statOf(path)?.mtimeMs ?? 0) < cutoff) continue;
      const raw = readFileSync(path, "utf8");
      let whole = null;
      try { whole = JSON.parse(raw); } catch { /* one line per message */ }
      const messages = new Map();
      let session = whole?.sessionId ?? null;
      const add = (m) => { if (m?.type) messages.set(m.id ?? messages.size, m); };
      if (Array.isArray(whole?.messages)) whole.messages.forEach(add);
      else {
        for (const line of raw.split("\n")) {
          if (!line.trim()) continue;
          let o;
          try { o = JSON.parse(line); } catch { sink.skipped(); continue; }
          if (o.sessionId && !session) session = o.sessionId;
          // A message can be written again with its final counts: the last one with the same id is kept.
          if (o.id) add(o);
        }
      }
      if (!session) { sink.skipped(); continue; }
      sink.file();
      for (const m of messages.values()) {
        const at = toMs(m.timestamp);
        if (at !== null && at < cutoff) continue;
        if (m.type === "user") sink.prompt(session, at, textOf(m.content));
        if (m.type !== "gemini" || !m.tokens) continue;
        const cached = num(m.tokens.cached);
        sink.answer(session, at, m.model ?? "unknown", { input: Math.max(0, num(m.tokens.input) - cached), output: num(m.tokens.output) + num(m.tokens.thoughts), cacheRead: cached, cacheWrite: 0 });
      }
    }
  }
}

// ───── Antigravity ─────

/** The fields of a protobuf message, as [number, value]: a number for a varint, bytes for a nested message or a text. Stops where the bytes make no sense. */
function protoFields(bytes) {
  const out = [];
  let at = 0;
  const varint = () => {
    let value = 0;
    for (let scale = 1; at < bytes.length; scale *= 128) {
      const byte = bytes[at++];
      value += (byte & 127) * scale;
      if (byte < 128) return value;
    }
    return null;
  };
  while (at < bytes.length) {
    const key = varint();
    if (key === null || key < 8) break;
    const number = Math.floor(key / 8);
    const kind = key % 8;
    if (kind === 0) { const value = varint(); if (value === null) break; out.push([number, value]); continue; }
    const length = kind === 2 ? varint() : kind === 1 ? 8 : kind === 5 ? 4 : null;
    if (length === null || at + length > bytes.length) break;
    if (kind === 2) out.push([number, bytes.subarray(at, at + length)]);
    at += length;
  }
  return out;
}

const NO_BYTES = new Uint8Array();
const fieldOf = (fields, number) => fields.find(([n]) => n === number)?.[1];
const messageIn = (fields, number) => { const v = fieldOf(fields, number); return protoFields(v instanceof Uint8Array ? v : NO_BYTES); };
// A negative number is written as one near 2^64: it is no count.
const numberIn = (fields, number) => { const v = num(fieldOf(fields, number)); return v <= Number.MAX_SAFE_INTEGER ? v : 0; };
const textIn = (fields, number) => { const v = fieldOf(fields, number); return v instanceof Uint8Array ? new TextDecoder().decode(v) : ""; };
const bytesOf = (v) => (v instanceof Uint8Array ? v : typeof v === "string" ? new TextEncoder().encode(v) : NO_BYTES);

/** A time written as a date text, as seconds, or as a message with the seconds in field 1. */
function timeIn(fields, number) {
  const v = fieldOf(fields, number);
  if (!(v instanceof Uint8Array)) return toMs(v);
  const seconds = fieldOf(protoFields(v), 1);
  return typeof seconds === "number" ? toMs(seconds) : toMs(textIn(fields, number));
}

const usageIn = (fields) => ({ input: numberIn(fields, 2), output: numberIn(fields, 3) || numberIn(fields, 9) + numberIn(fields, 10), cacheRead: numberIn(fields, 5), cacheWrite: numberIn(fields, 4) });
const addUsage = (a, b) => ({ input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead, cacheWrite: a.cacheWrite + b.cacheWrite });

/** The names one answer gives its model: the id, the name shown to the user and the internal name. */
function antigravityNames(chat) {
  const pairs = chat.filter(([n, v]) => n === 20 && v instanceof Uint8Array).map(([, v]) => protoFields(v));
  const internal = pairs.filter((p) => textIn(p, 1) === "model_enum").map((p) => textIn(p, 2))[0] ?? "";
  const shown = textIn(chat, 21);
  // Without a shown name the id can be a general one that several models share: the internal name tells them apart.
  return { id: !shown && internal.startsWith("MODEL_PLACEHOLDER") ? internal : textIn(chat, 19), shown, internal };
}

/** Read one conversation database: its answers and prompts, the conversation it belongs to as a subagent, and the one it is a copy of. */
function antigravityConversation(db, id, sink, summaries) {
  const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
  if (!tables.has("gen_metadata")) { sink.notRead("the database has no table this script knows"); return null; }
  const about = tables.has("trajectory_metadata_blob") ? db.prepare("SELECT data FROM trajectory_metadata_blob").all().map((r) => protoFields(bytesOf(r.data))) : [];
  // Field 5 names another conversation. Field 8 describes a subagent of it; without that, this is a copy of it that the user started.
  const child = about.find((f) => textIn(f, 5) && fieldOf(f, 8) instanceof Uint8Array && !numberIn(messageIn(f, 8), 11) && !numberIn(f, 16));
  const parent = child ? textIn(child, 5) : about.length ? null : summaries.get(id)?.parent_conversation_id ?? null;
  const copyOf = child ? null : about.map((f) => textIn(f, 5)).find(Boolean) ?? null;
  const steps = new Map(tables.has("steps") ? db.prepare("SELECT idx, step_type, metadata FROM steps ORDER BY idx").all().map((r) => [r.idx, { type: r.step_type, about: protoFields(bytesOf(r.metadata)) }]) : []);
  const answers = [];
  for (const row of db.prepare("SELECT idx, data FROM gen_metadata ORDER BY idx").iterate()) {
    const root = protoFields(bytesOf(row.data));
    const chat = messageIn(root, 1);
    const usage = messageIn(chat, 4);
    // Attempts that failed and were tried again are listed with a reason (field 5) and used tokens too.
    const failed = chat.filter(([n, v]) => n === 17 && v instanceof Uint8Array).map(([, v]) => protoFields(v)).filter((f) => numberIn(f, 5));
    const tokens = failed.map((f) => usageIn(messageIn(f, 2))).reduce(addUsage, usageIn(usage));
    const first = fieldOf(root, 2);
    const step = typeof first === "number" ? first : first instanceof Uint8Array ? fieldOf(protoFields(Uint8Array.of(8, ...first)), 1) : undefined;
    answers.push({ response: textIn(usage, 11), place: `row ${row.idx}`, at: timeIn(messageIn(chat, 9), 4) ?? timeIn(steps.get(step)?.about ?? [], 1), names: antigravityNames(chat), tokens, step });
  }
  // Shortening a long conversation (step type 23) is a model call of its own; its tokens are on the step only.
  for (const [idx, step] of steps) {
    if (step.type !== 23) continue;
    const info = messageIn(step.about, 24);
    const own = { id: textIn(info, 8), shown: textIn(info, 20), internal: "" };
    const before = answers.filter((a) => a.step !== undefined && a.step <= idx).at(-1) ?? answers[0];
    answers.push({ response: "", place: `step ${idx}`, at: timeIn(step.about, 1), names: own.id || own.shown ? own : before?.names ?? own, tokens: usageIn(messageIn(step.about, 9)) });
  }
  const asked = [];
  if (steps.size) {
    for (const r of db.prepare("SELECT idx, step_payload FROM steps WHERE step_type = 14 ORDER BY idx").iterate()) {
      const input = messageIn(protoFields(bytesOf(r.step_payload)), 19);
      const text = textIn(input, 2) || textIn(input, 1);
      asked.push({ place: `step ${r.idx}`, at: timeIn(steps.get(r.idx).about, 1), text: (/<USER_REQUEST>([\s\S]*?)(?:<\/USER_REQUEST>|$)/.exec(text)?.[1] ?? text).trim() });
    }
  }
  return { id, parent: parent === id ? null : parent, copyOf: copyOf === id ? null : copyOf, answers, asked };
}

/** Follow `next` from an id to its end: the last id, and how many steps it took. */
function followed(id, next) {
  const been = new Set([id]);
  let at = id;
  while (next.has(at) && !been.has(next.get(at))) { at = next.get(at); been.add(at); }
  return { last: at, steps: been.size - 1 };
}

/**
 * Antigravity: conversations/<id>.db is a SQLite database per conversation. Its rows are protobuf messages without a public
 * description; the field numbers are the ones codeburn 0.9.29 reads. A subagent has a database of its own, which names its parent.
 * A copy of a conversation repeats what the original holds, also in another folder: all folders are read first, and each answer counts once.
 */
function readAntigravity(dirs, sink, { cutoff, sqlite }) {
  const names = dirs.flatMap((dir) => listDir(dir).map((name) => ({ dir, name })));
  const files = names.filter((f) => f.name.endsWith(".db")).map((f) => ({ ...f, id: basename(f.name, ".db") }));
  const ids = new Set(files.map((f) => f.id));
  if (names.some((f) => f.name.endsWith(".pb") && !ids.has(basename(f.name, ".pb")) && (statOf(join(f.dir, f.name))?.mtimeMs ?? 0) >= cutoff)) sink.notRead("some conversations are kept in .pb files, which this script cannot read");
  const summaries = new Map();
  for (const store of new Set(files.map((f) => join(dirname(f.dir), "conversation_summaries.db")))) {
    if (!existsSync(store)) continue;
    withDatabase(store, sqlite, { ...sink, file: () => {} }, (db) => {
      const columns = new Set(db.prepare("SELECT name FROM pragma_table_info('conversation_summaries')").all().map((r) => r.name));
      const wanted = ["conversation_id", "title", "parent_conversation_id"].filter((c) => columns.has(c));
      if (columns.has("conversation_id")) for (const r of db.prepare(`SELECT ${wanted.join(", ")} FROM conversation_summaries`).all()) summaries.set(r.conversation_id, r);
    });
  }
  const conversations = [];
  for (const { dir, name, id } of files) {
    withDatabase(join(dir, name), sqlite, sink, (db) => {
      const c = antigravityConversation(db, id, sink, summaries);
      if (c) conversations.push(c);
    });
  }
  const parents = new Map(conversations.filter((c) => c.parent).map((c) => [c.id, c.parent]));
  const copies = new Map(conversations.filter((c) => c.copyOf).map((c) => [c.id, c.copyOf]));
  for (const c of conversations) c.origin = followed(c.id, copies);
  // The original comes before its copies, so what both hold counts for the original.
  conversations.sort((a, b) => a.origin.steps - b.origin.steps || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  // An answer that states only the shown name gets the id that other answers give for that name, when there is just one.
  const idsOf = new Map();
  for (const { names: n } of conversations.flatMap((c) => c.answers)) if (n.id && n.shown) idsOf.set(n.shown, (idsOf.get(n.shown) ?? new Set()).add(n.id));
  const modelOf = (n) => n.id || (idsOf.get(n.shown)?.size === 1 ? [...idsOf.get(n.shown)][0] : n.shown) || n.internal || "unknown";
  const counted = new Set();
  const isNew = (key) => !counted.has(key) && Boolean(counted.add(key));
  const inPeriod = (x) => x.at === null || x.at >= cutoff;
  for (const { id, origin, answers, asked } of conversations) {
    const session = followed(id, parents).last;
    // Without a response id, the same place, time and content in a copy is the original's.
    const used = answers.filter((a) => isNew(a.response ? `answer ${a.response}` : JSON.stringify([origin.last, a.place, a.at, a.tokens]))).filter(inPeriod);
    const prompts = asked.filter((p) => isNew(JSON.stringify([origin.last, p.place, p.at, p.text]))).filter(inPeriod);
    if (!used.length && !prompts.length) continue;
    sink.title(session, summaries.get(session)?.title);
    if (session === id) prompts.forEach((p) => sink.prompt(session, p.at, p.text));
    for (const a of used) sink.answer(session, a.at, modelOf(a.names), a.tokens, session === id ? null : id);
  }
}

const dataHome = (home, env) => env.XDG_DATA_HOME || join(home, ".local", "share");

/**
 * Every further record format. `tested` says what the reader was tried on, `helpers` that the records tell subagents apart.
 * A reader gets one folder at a time; with `together` it gets all of them at once.
 */
export const recordFormats = [
  { client: "cline", tested: "made-up samples only", dirs: (home, env, platform) => [...extensionDirs("saoudrizwan.claude-dev", home, platform), join(home, ".cline", "data")], read: readTasks },
  { client: "roo-code", tested: "made-up samples only", dirs: (home, env, platform) => extensionDirs("rooveterinaryinc.roo-cline", home, platform), read: readTasks },
  { client: "kilo-code", tested: "made-up samples only", dirs: (home, env, platform) => extensionDirs("kilocode.kilo-code", home, platform), read: readTasks },
  { client: "kilo", tested: "made-up samples only", dirs: (home, env) => [join(dataHome(home, env), "kilo")], read: readMessageDatabase("kilo"), helpers: true },
  { client: "opencode", tested: "made-up samples only", dirs: (home, env) => [join(dataHome(home, env), "opencode")], read: readMessageDatabase("opencode"), helpers: true },
  { client: "gemini-cli", tested: "made-up samples only", dirs: (home) => [join(home, ".gemini", "tmp")], read: readGemini },
  { client: "copilot-cli", tested: "made-up samples only", dirs: (home) => [join(home, ".copilot")], read: readCopilot },
  { client: "antigravity", tested: "made-up samples only", dirs: (home) => ["antigravity", "antigravity-cli", "antigravity-ide"].map((app) => join(home, ".gemini", app, "conversations")), read: readAntigravity, helpers: true, together: true },
];

export const defaultDirs = (format) => format.dirs(homedir(), process.env, process.platform);

/** Node's own SQLite reader (Node 22.13 or later); null when this Node has none. */
export function loadSqlite() {
  try { return process.getBuiltinModule?.("node:sqlite") ?? null; } catch { return null; }
}

// ───── Usage tables (CSV) ─────

/** The separator with the most columns in the first line. */
function separatorOf(text) {
  const head = text.split(/\r?\n/, 1)[0];
  return [",", ";", "\t"].sort((a, b) => head.split(b).length - head.split(a).length)[0];
}

/** Rows of a CSV text: quotes, doubled quotes and line breaks inside quotes are handled; the separator is read from the first line. */
export function parseCsv(text) {
  const body = text.replace(/^\uFEFF/, "");
  const separator = separatorOf(text);
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === separator) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim()));
}

const cellText = (v) => String(v ?? "").replace(/[\s'’$€£]/g, "");

/** The decimal mark a cell shows by itself: "." or ","; "either" for one such as 1.234 or 1,234; null when it has no mark or is no number. */
function decimalMark(v) {
  const t = cellText(v);
  if (!/^-?\d[\d.,]*(e[+-]?\d+)?$/i.test(t)) return null;
  const marks = t.match(/[.,]/g) ?? [];
  if (!marks.length) return null;
  const last = marks.at(-1);
  const other = last === "." ? "," : ".";
  if (marks.includes(other)) return last;
  if (marks.length > 1) return other;
  return /^-?[1-9]\d{0,2}[.,]\d{3}$/.test(t) ? "either" : last;
}

/** A number from a table cell such as 1,234 or $0.05 or 0,10 €; null for a word such as "Included", and when the mark could mean both. */
function cellNumber(v, tableMark) {
  const own = decimalMark(v);
  const mark = own === "either" ? tableMark : own;
  if (own === "either" && !mark) return null;
  const t = cellText(v);
  const plain = mark === "," ? t.replaceAll(".", "").replace(",", ".") : t.replaceAll(",", "");
  return /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(plain) ? Number(plain) : null;
}
const round = (n) => Math.round(n * 1e6) / 1e6;

/** Totals per model of a table the user exported, by the columns the user named. */
export function readTable(path, { model, usage, cost, date }) {
  if (!model || !usage) throw new Error("--table needs --model-column and --usage-column");
  const text = readFileSync(path, "utf8");
  const separator = separatorOf(text);
  const [header = [], ...rows] = parseCsv(text);
  const names = header.map((h) => h.trim());
  const column = (name) => {
    if (name === undefined) return -1;
    const i = names.indexOf(name);
    if (i < 0) throw new Error(`No column "${name}" in the table. Its columns are: ${names.join(", ")}`);
    return i;
  };
  const at = { model: column(model), usage: column(usage), cost: column(cost), date: column(date) };
  // Which mark is the decimal one: what the other number cells show; without any, a comma-separated table is read as 1,234.5.
  const numberCells = rows.flatMap((r) => [r[at.usage], ...(cost === undefined ? [] : [r[at.cost]])]);
  const marks = new Set(numberCells.map(decimalMark));
  const shown = [".", ","].filter((m) => marks.has(m));
  const tableMark = shown.length === 1 ? shown[0] : shown.length === 0 && separator === "," ? "." : null;
  const unclear = tableMark ? 0 : numberCells.filter((v) => decimalMark(v) === "either").length;
  const models = new Map();
  let first = null;
  let last = null;
  for (const r of rows) {
    const key = r[at.model]?.trim() || "(empty)";
    const m = models.get(key) ?? { model: key, rows: 0, usage: 0, rowsWithoutUsage: 0, ...(cost === undefined ? {} : { cost: 0, rowsWithoutCost: 0 }) };
    m.rows++;
    const u = cellNumber(r[at.usage], tableMark);
    if (u === null) m.rowsWithoutUsage++; else m.usage = round(m.usage + u);
    if (cost !== undefined) { const c = cellNumber(r[at.cost], tableMark); if (c === null) m.rowsWithoutCost++; else m.cost = round(m.cost + c); }
    models.set(key, m);
    const ms = date === undefined ? null : toMs(r[at.date]?.trim());
    if (ms !== null) { first = first === null ? ms : Math.min(first, ms); last = last === null ? ms : Math.max(last, ms); }
  }
  const day = (ms) => (ms === null ? null : new Date(ms).toISOString().slice(0, 10));
  return { columns: { model, usage, cost: cost ?? null, date: date ?? null }, rows: rows.length, decimalMark: tableMark, unclearNumbers: unclear, first: day(first), last: day(last), models: [...models.values()].sort((a, b) => b.usage - a.usage || a.model.localeCompare(b.model)) };
}

// ───── Chat exports ─────

function* jsonFiles(path) {
  const st = statOf(path);
  if (!st) throw new Error("--chats: no such file or folder");
  if (st.isDirectory()) { for (const name of listDir(path)) { const p = join(path, name); if (statOf(p)?.isDirectory() || name.endsWith(".json")) yield* jsonFiles(p); } }
  else if (/\.zip$/i.test(path)) throw new Error("--chats: unzip the export first, then give the folder");
  else yield path;
}

/** One conversation of a ChatGPT export: the model is on each answer. */
function chatgptConversation(o) {
  const messages = Object.values(o.mapping).map((n) => n?.message).filter(Boolean).sort((a, b) => (a.create_time ?? 0) - (b.create_time ?? 0));
  const models = new Map();
  for (const m of messages) {
    const slug = m.metadata?.model_slug;
    if (m.author?.role === "assistant" && slug && (m.recipient ?? "all") === "all") models.set(slug, (models.get(slug) ?? 0) + 1);
  }
  const asked = messages.find((m) => m.author?.role === "user" && textOf(m.content?.parts).trim());
  return { client: "chatgpt-export", id: o.id ?? o.conversation_id, at: toMs(o.create_time), title: o.title, text: textOf(asked?.content?.parts), models };
}

/** One conversation of a Claude export. No model is recorded. */
const claudeConversation = (o) => ({ client: "claude-export", id: o.uuid, at: toMs(o.created_at), title: o.name, text: (o.chat_messages.find((m) => m.sender === "human") ?? {}).text, models: new Map() });

/** One record of a Gemini export (Google Takeout): a single request, with a link that names its conversation. No model is recorded. */
function geminiRecord(o) {
  const link = /\/app\/(?:c\/)?([A-Za-z0-9_-]+)/.exec(o.titleUrl ?? "");
  const text = (o.details ?? []).find((d) => d?.name === "Request")?.value ?? String(o.title ?? "").replace(/^Prompted\s+/, "");
  return { client: "gemini-export", id: link?.[1], at: toMs(o.time), title: null, text, models: new Map() };
}

function chatItem(o) {
  if (o?.mapping && typeof o.mapping === "object") return chatgptConversation(o);
  if (Array.isArray(o?.chat_messages)) return claudeConversation(o);
  if (typeof o?.time === "string" && ((o.products ?? []).includes("Gemini Apps") || /^Gemini/.test(o.header ?? ""))) return geminiRecord(o);
  return null;
}

/** Counts of the conversations in chat exports, and the conversations themselves for --titles. */
export function readChats(path) {
  const found = new Map();
  let filesRead = 0;
  let filesNotRead = 0;
  for (const file of jsonFiles(path)) {
    let data;
    try { data = JSON.parse(readFileSync(file, "utf8")); } catch { filesNotRead++; continue; }
    const items = (Array.isArray(data) ? data : [data]).map(chatItem).filter(Boolean);
    if (!items.length) { filesNotRead++; continue; }
    filesRead++;
    for (const item of items) {
      const key = `${item.client} ${item.id ?? `no id ${found.size}`}`;
      const same = found.get(key);
      // Gemini records of one conversation: the earliest one gives the date and the title. A conversation listed twice counts once.
      if (!same || (item.at ?? Infinity) < (same.at ?? Infinity)) found.set(key, { ...item, records: (same?.records ?? 0) + 1 });
      else same.records++;
    }
  }
  const conversations = [...found.values()];
  const clients = [...new Set(conversations.map((c) => c.client))].sort();
  const count = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
  return {
    conversations,
    summary: {
      filesRead,
      filesNotRead,
      sources: clients.map((client) => {
        const own = conversations.filter((c) => c.client === client);
        const months = new Map();
        const models = new Map();
        for (const c of own) {
          count(months, c.at === null ? "(no date)" : new Date(c.at).toISOString().slice(0, 7));
          for (const [model, answers] of c.models) { const m = models.get(model) ?? { model, conversations: 0, answers: 0 }; m.conversations++; m.answers += answers; models.set(model, m); }
        }
        return {
          client,
          tested: "made-up samples only",
          conversations: own.length,
          // Without a conversation link each request counts as a conversation of its own.
          ...(client === "gemini-export" ? { requests: own.reduce((n, c) => n + c.records, 0), withoutConversationLink: own.filter((c) => !c.id).length } : {}),
          months: [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, n]) => ({ month, conversations: n })),
          models: [...models.values()].sort((a, b) => b.answers - a.answers || a.model.localeCompare(b.model)),
        };
      }),
    },
  };
}
