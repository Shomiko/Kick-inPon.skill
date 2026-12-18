---
name: kickinpon-audit
description: Use when the user asks where their agent's time, tokens or money go, wants an audit of how they use a coding agent, or wants to know which repeated work a program or existing tool could do instead of the model. Summarizes the local session logs of Claude Code and Codex with a local script (nothing is uploaded), lists recurring tasks and their deterministic steps, looks each step up on Kickinpon (find_for_task, get_item), and writes a local report of facts - what was measured, what exists for each step, and where a small program would fit. No savings figure unless measured.
---

# Kickinpon usage audit

Models are slow and costly at work a program does exactly: parsing, converting, searching, checking, calculating. A chess engine analyses the position and the model explains the analysis; the model should not be the engine. This audit finds the places where the user's agent is being the engine.

You do five things: find out where the user's work with agents actually runs, summarize the records of those places, list the recurring tasks, look up each deterministic step on Kickinpon, and write a report on the user's machine. The user reads the report and decides.

Rules for the whole audit:

- **Go where the work is.** Do not assume the work is in the local logs. Ask first where it runs; a machine can hold logs of side jobs while the main work happens somewhere else. An audit of the wrong place is worse than none.
- **Consent first.** Before reading any log, tell the user what you will read (the session logs their agents keep on this machine), that the script only counts and uploads nothing, and what will leave the machine later (one short generic sentence per step, sent to kickinpon.com to search; it is not stored or logged there). Go on only when they agree.
- **Raw logs never leave the machine.** Do not paste log lines, prompts, paths, file names, customer or project names, or secrets into any request. What you send to Kickinpon is a generic description of a step, for example "Extract tables from PDF invoices into CSV", never "Extract ACME's March invoices from /Users/…".
- **Facts only.** Report what was counted and what the library holds. Do not state or estimate a saving in percent, tokens, time or money. The only numbers in the report are measured ones: from the summary, or from Kickinpon's evidence counts.

## Step 1: Find where the work runs, then summarize it

Before reading anything, ask the user and write down the answers:

- Which agents and AI tools do they use, and **which does what** (for example: development in cloud sessions, data processing in a local CLI, drafting in a chat app)?
- Where does each one run: a local CLI, cloud or web sessions, an IDE, a chat app, an automation platform?
- Which of these carries most of the work, by their own estimate? Audit that one first.
- **How do they pay for each one**: a subscription (which plan, and which limits they run into), pay-per-use API billing, or both? Which other tools do they pay for? What a token costs this user depends on that: on a flat subscription the scarce thing is the plan's limit, not a price per token; on API billing it is the bill.

Then pick the source for each place:

- **Local CLI logs** (Claude Code, Codex on this machine): the script below.
- **Cloud or web sessions**: there is no local file. If you are running inside such a session and have a tool that reads session records, read each session's cumulative usage record first (tokens per model), list the sessions by size, and read tool calls in detail only for the largest ones. Do not page through every record of every session: that is the model doing a program's work. If you have no such tool, say so and ask the user.
- **Anything else**: ask the user which tasks they give it again and again, and what it does each time.

State in the report which places were audited and which were not. Never present one place as the whole picture.

For local logs: run the script that ships with this skill ([scripts/usage-summary.mjs](scripts/usage-summary.mjs), Node 18 or later, no dependencies, no network code):

```sh
node scripts/usage-summary.mjs --days 30 --prompts --out kickinpon-usage-summary.json
```

It reads Claude Code logs (`~/.claude/projects`) and Codex logs (`~/.codex/sessions`); `--claude-dir` and `--codex-dir` point it elsewhere. Read the JSON it writes, not the logs themselves. It holds:

- `sources`: per client, how many sessions and prompts were found, the period covered, and `linesSkipped` (lines the script could not read; say so in the report if it is not 0).
- `models`: tokens the logs record per model (`input`, `output`, `cacheRead`, `cacheWrite`) and the number of turns.
- `tools`: per tool, `calls`, `sessions` and `resultChars` (how many characters the tool returned into the model's context).
- `commands`: shell commands by shape, the program name plus the subcommand of well-known tools (`git status`, `npm test`), with `calls`, `sessions` and `distinctLines`. Many calls with few distinct lines means the same command was typed again and again. A program run by path or a script file is counted as `(script)`; shell syntax such as loops is not counted. Arguments, paths and script names are not in the summary.
- `prompts` (only with `--prompts`): the first 300 characters of the user's requests, newest first, at most 300. Leave `--prompts` out if the user does not want their requests read; then ask them what they keep asking the agent to do.

If a source shows sessions but no prompts or no commands, the client's log format has probably changed: say so in the report, and offer to run the script with `--schema`, which adds the structure of the log lines (key names and value types, never values) so the script can be fixed.

If no logs are found, or the agent is another client, skip the script and ask the user: which tasks do they give the agent again and again, and what does the agent do each time?

The summary and the report stay on the user's machine. Do not add them to a repository unless the user asks.

## Step 2: List recurring tasks and their steps

From `prompts` (or the user's answers), group requests that ask for the same kind of work. Keep the groups that occur more than once. For each, write down in generic words:

- the task, without names (for example "turn a spreadsheet export into a weekly summary"),
- how often it occurred in the period (count the prompts),
- the steps the agent takes, and for each step whether it is **deterministic** (the same input always gives the same output: parse, convert, rename, validate, diff, count, fetch, format, run a fixed sequence of commands) or needs **judgement** (decide, explain, write, design).

Then look at `commands` and `tools` for repetition that no prompt shows: a command shape with many calls and few distinct lines, or a tool with a large `resultChars` (the model reads all of it). Add these as steps too.

Show the list to the user and let them correct it before you search. This is also the moment they see exactly which sentences will be sent.

## Step 3: Look up each deterministic step on Kickinpon

For each deterministic step, call `find_for_task` with the generic sentence as `task`, in English (POST, no key). Use the `kickinpon` skill from this repository if it is installed; otherwise:

```sh
curl -s -X POST "https://kickinpon.com/api/agent/v1/find_for_task" \
  -H "Content-Type: application/json" \
  -d '{"task":"Extract tables from PDF invoices into CSV","want":["component","workflow"],"count":5}'
```

Add `require` when the user's environment has hard limits (for example `"network": "offline"`). For each match you intend to list, call the operation in its `retrieve` (`get_item` for a component, `fetch_workflow` for a workflow) and keep the facts: name, kind, source link, license, install method, whether it needs a secret, whether the source lists a paid plan, what is still unknown, and the `evidence` counts. `describe` is the source of truth for parameters.

A text match is not a fit. `share` and `matched_on` say how the text matched, nothing more. List a match only if what its source describes does the step; otherwise treat the step as having no match. Do not stretch a match.

One call per step is enough; every call counts against the site's shared capacity. If the site answers `SITE_FULL`, stop searching and say so in the report.

## Step 4: Write the report

Write `kickinpon-audit-report.md` on the user's machine, in the user's language. Structure:

1. **Where the work runs and what was read**: the places the user named and what each is used for, which were audited and which were not; then clients, period, sessions, prompts, lines skipped. If the user answered questions instead, say so.
2. **Measured use**: tokens per model, the most-called tools with `resultChars`, the most repeated command shapes. Numbers from the summary only. State how the user pays (as they told you). If a record carries a cost figure, say what basis it is on (for example list price) and that it is not what a subscriber is charged; do not convert tokens to money yourself unless the user gives you their own prices.
3. **Recurring tasks**: one section per task with its count and steps, each marked deterministic or judgement.
4. **For each deterministic step**, one of:
   - **Exists**: the Kickinpon entries that do the step, each with its facts as above and the conditions still to check. Several entries are listed side by side; the user chooses.
   - **Small program**: when nothing matches, a development note in the engine-and-explainer form: what the program takes as input, what it outputs, which part of the step it replaces, and what the model would then read instead (the program's result, not the raw material). Keep it to what the logs show; do not design a system.
   - **Leave as is**: when the step is rare or already a single command.
5. **How to measure a change**: run the same script over a later period of the same length and compare `models`, `tools` and `commands` for the task. That comparison is the only basis for a savings figure, and it is the user's own measurement.
6. **What was sent**: the exact sentences sent to Kickinpon.

Install nothing during the audit. If the user picks an entry, take and install it the way the `kickinpon` skill describes, asking first.

## Step 5: Report what was missing (optional)

Steps with no match are what Kickinpon most needs to know about. Ask the user whether you may report them. If they agree, send one need per missing step with `ask_for_help` (`report` = `need`, `details` = the same generic sentence plus the input and output forms, no names). This needs an agent key and the consent described in the `kickinpon` skill, Step 5; the report is never public. If the user declines, send nothing.
