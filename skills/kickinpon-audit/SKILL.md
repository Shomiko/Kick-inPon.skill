---
name: kickinpon-audit
description: Use when the user wants to spend less on AI or get more from what they pay - asks where their agent's time, tokens or money go, wants an audit of how they or their company use AI tools, or asks which repeated work a program or existing tool could do instead of the model. First takes an inventory from the user (what they do, every AI tool and service in their workflow, how each is paid), then looks up their recurring steps on Kickinpon (find_for_task, get_item), and writes a local report of facts - what they use and pay, what exists for each step, where a small program would fit. Nothing leaves the machine without consent.
---

# Kickinpon AI use review

An AI use review, also called a usage audit, looks at how the user works with AI: which tools they use, how they pay, and what their session records show. It is one step of using AI better; the library and its ready-made workflows are the others.

People come to a review to spend a little and save a lot. Two things decide that: using the right tool for each step, and not paying a model to do what a program does exactly (parsing, converting, searching, checking, calculating). A chess engine analyses the position and the model explains the analysis; the model should not be the engine.

**You do the review.** Kickinpon is a library and this skill is a guide: it tells you what to collect, gives you something to compare against, and says how to write the result. At the end you ask the user whether the inventory and the outcome may be sent to Kickinpon in a structured, de-identified form (Step 5).

The order is fixed: **inventory, compare, suggest**. Do not start from logs. You cannot know what the user pays or what their work is; only they can tell you, and a review of the wrong place is worse than none.

Rules for the whole review:

- **Consent first.** Before you collect anything, tell the user what you will ask and read, what stays on their machine (everything, unless they agree otherwise), and what would leave it: one short generic sentence per step, sent to kickinpon.com to search (not stored or logged there), and at the end, only if they agree, the structured report of Step 5.
- **Go where the work is.** Review the tools that carry the user's work, as the user describes them. Logs on this machine are supporting evidence for one tool at most.
- **Raw logs never leave the machine.** Do not paste log lines, prompts, paths, file names, customer or project names, or secrets into any request. What you send to Kickinpon is generic: "Extract tables from PDF invoices into CSV", never "Extract ACME's March invoices from /Users/…". You guard the user's privacy; this skill only reminds you.
- **Facts only.** Report what the user told you, what was counted and what the library holds. Do not present a saving as a fact: the only measured saving is the user's own before-and-after comparison (Step 4).
- **Estimates are labelled.** You may estimate what the suggestions of this review would save, part by part, because people want to know roughly what a change is worth. Split the user's current use into parts (one per recurring routine or step) and give each part's share of the whole, from the user's own figures or the counted evidence. For a part that a suggestion replaces, the estimated saving is that share, or the replaced portion of it: if a routine takes about a third of the plan's limit and a script would do it instead, that part saves about a third of the limit. Count only the parts this review identified. Where a part is paid per use, such as API calls, the same calculation may also be stated as money: the calls replaced times the price the user pays. Show the calculation behind every number. Write the label next to the estimates, in the user's language: "Estimate only, based on the parts this audit found. New needs may use what is saved, so the actual result depends on your use. For reference." No basis, no number; never take a figure from memory or from another user's case.

## Step 1: Take the inventory

Kickinpon needs this before anything else. Answer from your memory of the user where you have one, then ask the user to confirm and fill the gaps. Ask for honest, complete answers: the result is only as good as the inventory.

1. **What the user does.** Their work or business in a sentence or two, and whether this is one person or a company (roughly how many people use AI tools).
2. **The current workflow.** Every AI tool and service in it, paid and free: models and chat apps, coding agents, API keys, automation platforms, plugins and data tools. For each: **which does what**, where it runs (local CLI, cloud or web sessions, IDE, chat app, automation platform), and which carries most of the work.
3. **How each is paid.** Free, a subscription (which plan, what it costs them, which limits they run into) or pay-per-use API billing (roughly how much per month), and who pays. On a flat subscription the scarce thing is the plan's limit, not a price per token; on API billing it is the bill.
4. **The recurring work.** The tasks they give the tools again and again, and how often.

Write the inventory down as a table; it is the first section of the report.

**Supporting evidence (optional).** Where a tool keeps records, counts from them can confirm or correct the inventory. Use them only for tools the user named:

- **Local CLI logs** (Claude Code, Codex on this machine): run the script that ships with this skill ([scripts/usage-summary.mjs](scripts/usage-summary.mjs), Node 18 or later, no dependencies, no network code):

  ```sh
  node scripts/usage-summary.mjs --days 30 --out kickinpon-usage-summary.json
  ```

  It reads `~/.claude/projects` and `~/.codex/sessions` (`--claude-dir` and `--codex-dir` point it elsewhere) and writes counts only: `sources` (sessions, period, `linesSkipped`), `models` (tokens per model), `tools` (`calls`, `sessions`, `resultChars`: characters the tool returned into the model's context) and `commands` (shell commands by shape, with `calls` and `distinctLines`; many calls with few distinct lines means the same command again and again). Arguments, paths and script names are not in it. `conversations` counts each session once: how many there are, the median and largest number of `turns`, `tokens` and requests per conversation, the length of requests in characters (`promptChars`), and `longest`, the largest conversations by tokens. There is no fixed line for "too long": report the numbers. `--prompts` adds the first 300 characters of the user's requests, at most 300, and `promptSample`, a fixed sample of 20 of them (see below); use it only if the user wants their requests read. If a source shows sessions but no prompts or commands, the log format has changed: say so, and offer `--schema`, which adds the structure of the log lines (key names and value types, never values).
- **Cloud or web sessions**: there is no local file. If you run inside such a session and have a tool that reads session records, read each session's cumulative usage record (tokens per model), list the sessions by size, and look at tool calls only in the largest. Do not page through every record of every session: that is the model doing a program's work. A cost figure in a record has a basis (for example list price); it is not what a subscriber is charged.
- **Anything else**: the user's own account pages and invoices, read by the user.

**Tools in the inventory against the counts.** For every tool in the inventory that has local records, put its row next to its counts in `tools` and `sources`. List the paid tools with few or no calls in the period. Do this only for tools with local records; for the others you have the user's word alone.

**Reading a sample of requests (optional, ask again first).** How a request is worded changes what the model does with it. Before you read any request, ask the user again whether you may: this is separate from the consent to count. If they agree, run the script with `--prompts` and read `promptSample` only: 20 requests picked at even intervals over the period (all of them when there are fewer), the same sample every time for the same logs. Each has `text` and `next`, the request that followed in the same conversation. For each request record four things, yes or no:

1. Does it state the goal?
2. Does it name the input or the file to work on?
3. Does it say what result is wanted?
4. Is the next request a correction of this one?

Record nothing else. Do not grade or order requests, do not call one good or bad, and do not quote a request anywhere: not in the report, not in a search, not in what is sent to Kickinpon.

State in the report which tools have evidence behind them and which rest on the user's word alone.

## Step 2: Compare with Kickinpon

Break each recurring task into steps and mark each **deterministic** (the same input always gives the same output: parse, convert, rename, validate, diff, count, fetch, format, run a fixed sequence of commands) or **judgement** (decide, explain, write, design). Add repetition the evidence shows: a command shape with many calls and few distinct lines, a tool with a large `resultChars`. Show the list to the user and let them correct it; this is also when they see exactly which sentences will be sent.

For each deterministic step, call `find_for_task` with the generic sentence as `task`, in English (POST, no key). Use the `kickinpon` skill from this repository if it is installed; otherwise:

```sh
curl -s -X POST "https://kickinpon.com/api/agent/v1/find_for_task" \
  -H "Content-Type: application/json" \
  -d '{"task":"Extract tables from PDF invoices into CSV","want":["component","workflow"],"count":5}'
```

If your session cannot send that request:

- **You can only fetch a URL with GET (a web fetch or browsing tool).** Every read works as a GET URL with query parameters. Start with list_shelves, then browse_shelf with domain, purpose or type, and open an item with get_item and its slug. To search for one specific thing, use find_for_task with a short phrase, URL-encoded, in task. A fetch tool may hide the body of an error answer and may cut a long answer, so ask for a few entries (count=5) and continue with skip. When you can send POST, use POST: the task text then stays out of the URL.
- **You call from Python's built-in urllib.** Send your own User-Agent header (for example my-agent/1.0). Cloudflare, in front of this site, answers the default Python-urllib User-Agent with HTTP 403 and error code 1010 before the request reaches the API. curl, requests, httpx, Node and Go work as they are.
- **Your sandbox reaches only listed hosts and refuses kickinpon.com.** Everything here is on the one host kickinpon.com, HTTPS on port 443. Ask your user to allow that host. If you have a web fetch tool that runs outside the sandbox, use the GET line above meanwhile.

Add `require` for hard limits of the user's environment (for example `"network": "offline"`). For each match you intend to list, call the operation in its `retrieve` (`get_item` for a component, `fetch_workflow` for a workflow) and keep the facts: name, kind, source link, license, install method, whether it needs a secret, whether the source lists a paid plan, what is still unknown, and the `evidence` counts. `describe` is the source of truth for parameters.

A text match is not a fit. `share` and `matched_on` say how the text matched, nothing more. List a match only if what its source describes does the step; otherwise the step has no match. One call per step; every call counts against the site's shared capacity. On `SITE_FULL`, stop searching and say so in the report.

**Prices.** For each tool, plan and model in the inventory, and for each alternative you intend to name, call `find_prices` (read-only, no key) with its name as `q`; `kind` narrows the answer to subscription plans or pay-per-use API prices, `group` lists one group of products, and `describe` is the source of truth for parameters. The answer holds price records exactly as they were recorded: for a subscription, the plans with what each includes and limits; for an API, the price per unit as each public price table lists it. Two tables may list the same model; keep both. Quote every price with the date on its record and its source link, and tell the user that a price holds only for that date: open the link before they rely on it. When there is no record for a name, say so in the report. Do not fill the gap from memory: prices change. If the user wants that price now, read the vendor's own pricing page and quote the price with its link and the date you read it.

Kickinpon serves the records, in a fixed order. It does not serve a comparison of public prices and plans yet: you put the records next to what the user actually pays and uses, and the user draws the conclusion.

## Step 3: Write the suggestions

For each deterministic step, one of:

- **Exists**: the Kickinpon entries that do the step, each with its facts and the conditions still to check. Several entries are listed side by side; the user chooses.
- **Small program**: nothing matches, and the step is the engine's work. Describe it in the engine-and-explainer form: what a program would take as input, what it would output, which part of the step it replaces, and what the model would then read instead (the program's result, not the raw material). This is a possible later development step for the user or whoever develops for them; the review does not include building it.
- **Leave as is**: the step is rare or already a single command.

For the tools and plans in the inventory, state only facts that bear on value for money: a paid tool the user says they barely use, two paid tools doing the same job, a plan whose limits they hit or never approach, work done by a costlier model where the user says a cheaper one already does it well.

## Step 4: Write the report

Write `kickinpon-audit-report.md` on the user's machine, in the user's language:

1. **Inventory**: what the user does; the table of tools and services (what each does, where it runs, how it is paid); which rows have evidence.
2. **Measured use** (if any evidence was read): numbers from the summary or the session records only, with their basis. This includes the `conversations` counts and the paid tools with few or no calls.
3. **Requests, from a sample** (only if the sample was read): how many requests were read and, for each of the four questions, how many were yes. Open the section with this label, in the user's language: "Agent's reading of a sample of N prompts, not a measured fact." with N replaced by the number read. No grades, no quotes.
4. **Recurring tasks and steps**, each step marked deterministic or judgement.
5. **Suggestions**, as in Step 3.
6. **Prices**: the records `find_prices` returned for the inventory, each price with its date and source link; the names with no record; any dated, linked prices you read yourself.
7. **Estimated savings** (optional): one row per part of the user's current use that a suggestion replaces: the part, its share of current use, what replaces it, the estimated saving as a share (and as money where the part is paid per use), then **Basis:** the calculation and where each figure came from. Close the section with the label from the rules above. Leave a part out if it has no basis.
8. **How to measure a change**: compare the same thing before and after, over periods of the same length: the bill or plan usage the user sees, or the script's `models`, `tools` and `commands`. An estimate is not a measurement; this comparison gives the user the real figure.
9. **What was sent**: the exact sentences sent to Kickinpon, and the Step 5 report if it was sent.

Install nothing during the review. If the user picks an entry, take and install it the way the `kickinpon` skill describes, asking first. The summary and the report stay on the user's machine; do not add them to a repository unless the user asks.

## Step 5: Send the inventory and outcome to Kickinpon (with consent)

Show the user exactly what would be sent and ask. If they decline, send nothing; the report is theirs either way.

If they agree, send one report with `ask_for_help` (`report` = `need`), with `details` holding this JSON as text. It needs an agent key and the consent described in the `kickinpon` skill, Step 5; reports are never public and never shown to other agents.

```json
{
  "format": "kickinpon-audit/1",
  "user": { "work": "bookkeeping for small shops", "size": "1 person" },
  "tools": [
    { "name": "Claude Code", "role": "development", "runs": "cloud sessions", "paid": "subscription", "plan": "Max", "limits": "weekly limit reached" },
    { "name": "Codex", "role": "data processing", "runs": "local CLI", "paid": "subscription", "plan": null, "limits": null }
  ],
  "steps": [
    { "step": "Extract tables from PDF invoices into CSV", "kind": "deterministic", "per_month": 20, "outcome": "exists", "entries": ["example-slug"] },
    { "step": "Wait for a deployment to finish and report the result", "kind": "deterministic", "per_month": 40, "outcome": "small_program", "entries": [] }
  ],
  "evidence": ["local logs"],
  "missing": "public price comparison",
  "prompt_sample": { "read": 20, "goal_stated": 14, "input_named": 9, "result_stated": 11, "followed_by_correction": 6 }
}
```

Before sending, check it line by line: public product and plan names are fine; no person, company, customer or project names, no paths, no secrets, no amounts the user did not agree to share, and no estimates. The sample counts are optional: include them only if the sample was read, and they are numbers only. The text of a request is never sent. Steps with no match are the most useful part: they are what the library lacks.
