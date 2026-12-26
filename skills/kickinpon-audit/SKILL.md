---
name: kickinpon-audit
description: Use when the user wants to spend less on AI or get more from what they pay - asks where their agent's time, tokens or money go, wants an audit of how they or their company use AI tools, or asks which repeated work a program or existing tool could do instead of the model. First takes an inventory from the user (what they do, every AI tool and service in their workflow, how each is paid), then looks up their recurring steps on Kickinpon (find_for_task, get_item), and writes a local report of facts - what they use and pay, what exists for each step, where a small program would fit. Nothing leaves the machine without consent.
---

# Kickinpon AI use review

**Check your client first.** If the agent client you run in is listed under "Not supported" in [references/clients.md](references/clients.md), tell the user "Kickinpon's skills do not support <client>.", with the client's name in place of `<client>`, and stop here. If you cannot open the list or do not know your client, go on.

An AI use review, also called a usage audit, looks at how the user works with AI: which tools they use, how they pay, and what their session records show. It is one step of using AI better; the library and its ready-made workflows are the others.

People come to a review to spend a little and save a lot. Two things decide that: using the right tool for each step, and not paying a model to do what a program does exactly (parsing, converting, searching, checking, calculating). A chess engine analyses the position and the model explains the analysis; the model should not be the engine.

**You do the review.** Kickinpon is a library and this skill is a guide: it tells you what to collect, gives you something to compare against, and says how to write the result. At the end the user has the report. It is theirs, and Kickinpon does not collect it.

The order is fixed: **inventory, compare, suggest**. Inside the inventory: first ask which tools the user has, then, with consent, read the records those tools keep, then ask only for what the records do not show. Do not start from logs: you cannot know which tools matter, what the user pays or what their work is; only they can tell you, and a review of the wrong place is worse than none.

**Every step has a way through.** Do what your session can do, say what was left out, and go on:

- **You cannot write files**: write the report in the conversation.
- **You have no command line**: skip the script. Use the user's word and the figures they read out from their usage page, and write "records not checked".
- **You cannot send requests**: skip the lookups in Step 2, write "library and prices not checked", and do not offer to send anything. The review ends with the report.

The tool names below are examples. The same steps hold for a tool that is not named here.

Rules for the whole review:

- **Consent first.** Before you collect anything, tell the user what you will ask and read, what stays on their machine (everything you collect), and what leaves it for Kickinpon: one short generic sentence per step, sent to kickinpon.com to search (not stored or logged there).
- **Go where the work is.** Review the tools that carry the user's work, as the user describes them. The records of a tool are evidence for that tool only.
- **Counting and reading are two consents.** First ask whether you may count: the script reads the records on the user's machine and gives you numbers. Ask again before you read any words, such as conversation titles or requests, and say this plainly: "The words I read go to the model service behind this agent, like everything else I read. They do not go to Kickinpon." A user who agrees only to counting still gets a full review.
- **No sign-in data.** Do not read login tokens, cookies or passwords, and do not sign in anywhere for the user.
- **Raw logs never leave the machine.** Do not paste log lines, prompts, paths, file names, customer or project names, or secrets into any request. What you send to Kickinpon is generic: "Extract tables from PDF invoices into CSV", never "Extract ACME's March invoices from /Users/…". You guard the user's privacy; this skill only reminds you.
- **Facts only.** Report what the user told you, what was counted and what the library holds. Do not present a saving as a fact: the only measured saving is the user's own before-and-after comparison (Step 4).
- **Estimates are labelled.** You may estimate what the suggestions of this review would save, part by part, because people want to know roughly what a change is worth. Split the user's current use into parts (one per recurring routine or step) and give each part's share of the whole, from the user's own figures or the counted evidence. For a part that a suggestion replaces, the estimated saving is that share, or the replaced portion of it: if a routine takes about a third of the plan's limit and a script would do it instead, that part saves about a third of the limit. Count only the parts this review identified. Where a part is paid per use, such as API calls, the same calculation may also be stated as money: the calls replaced times the price the user pays. Show the calculation behind every number. Write the label next to the estimates, in the user's language: "Estimate only, based on the parts this audit found. New needs may use what is saved, so the actual result depends on your use. For reference." No basis, no number; never take a figure from memory or from another user's case.
- **Credits are not API prices.** Some tools charge in credits. Never put a model's API price in their place. If the vendor publishes how credits relate to the tokens actually used, count in credits. If the vendor does not publish it, do not assess cost or savings for that tool; a rate per model alone is not enough. Write this in the report, in the user's language: "Cost and savings are not assessed for this tool. It charges in credits, and its vendor does not publish how credits relate to the tokens actually used. A figure in this report could not be checked." Check each vendor on its own: what one vendor publishes says nothing about another. Look on the vendor's own pages before you write that; if you could not look, write "relation between credits and tokens not checked" instead, and give no figure either. The inventory, the steps and the suggestions for that tool stay in the report.

## Step 1: Take the inventory

Kickinpon needs this before anything else. Answer from your memory of the user where you have one, then ask the user to confirm and fill the gaps. Ask for honest, complete answers: the result is only as good as the inventory.

1. **What the user does.** Their work or business in a sentence or two, and whether this is one person or a company (roughly how many people use AI tools).
2. **The current workflow.** Every AI tool and service in it, paid and free: models and chat apps, coding agents, API keys, automation platforms, plugins and data tools. For each: **which does what**, where it runs (local CLI, cloud or web sessions, IDE, chat app, automation platform), and which carries most of the work.
3. **How each is paid.** Free, a subscription (which plan, what it costs them, which limits they run into), credits (which plan or pack, and how many credits it gives) or pay-per-use API billing (roughly how much per month), and who pays. On a flat subscription the scarce thing is the plan's limit, not a price per token; on API billing it is the bill.
4. **The recurring work.** The tasks they give the tools again and again, and how often.

Write the inventory down as a table for the report.

**Three questions for every tool.** Is its usage split by model? By conversation? Does it show cost or quota? The answers decide what the report can say: split by model shows what each model used, split by conversation shows which work used it, cost or quota shows what it is worth in the plan. To find them:

1. Look in [references/usage-records.md](references/usage-records.md): where some tools show usage and keep records.
2. Not there: ask the user to look once at the tool's usage or billing page.
3. They cannot see it: read the tool's own documentation, at most two pages. If you cannot browse, skip this.
4. Still nothing: write "the user's word only" for that tool and go on.

**Supporting evidence (optional).** Where a tool keeps records, read them, with consent, before you ask the user to estimate their use. Only for tools the user named:

- **Records on this machine** (Claude Code, Codex, Cline, Roo Code, Kilo Code, OpenCode, Gemini CLI, Copilot CLI, Antigravity): run the script that ships with this skill ([scripts/usage-summary.mjs](scripts/usage-summary.mjs), Node 18 or later, 22.13 for tools that keep a database, 22.15 for compressed Codex logs, no dependencies, no network code). Name the tools the user agreed to in `--only`:

  ```sh
  node scripts/usage-summary.mjs --days 30 --only claude-code,opencode --out kickinpon-usage-summary.json
  ```

  The names are `claude-code`, `codex`, `cline`, `roo-code`, `kilo-code` (editor extension), `kilo` (command line), `opencode`, `gemini-cli`, `copilot-cli` and `antigravity`; `--dir NAME=DIR` points one elsewhere. It writes counts only: `sources` (sessions, period, `linesSkipped`, `tested`: whether the reader was tried on real records or on made-up samples only, and `notRead`: why a record was not read; pass both on in the report), `models` (tokens per model), for Claude Code and Codex also `tools` (`calls`, `sessions`, `resultChars`: characters the tool returned into the model's context) and `commands` (shell commands by shape, with `calls` and `distinctLines`; many calls with few distinct lines means the same command again and again). Arguments, paths and script names are not in it. `conversations` counts each session once: how many there are, the median and largest number of `turns`, `tokens` and requests per conversation, the length of requests in characters (`promptChars`), and `longest`, the largest conversations by tokens, with the tokens of each model. There is no fixed line for "too long": report the numbers. `--prompts` adds the first 300 characters of the user's requests, at most 300, and `promptSample`, a fixed sample of 20 of them (see below); use it only if the user wants their requests read. If Claude Code or Codex shows sessions but no prompts or commands, the log format has changed: say so, and offer `--schema`, which adds the structure of the log lines (key names and value types, never values).
- **A usage table the user exported** (CSV, from any tool): look at its first line for the column names, then

  ```sh
  node scripts/usage-summary.mjs --table usage.csv --model-column "Model" --usage-column "Total Tokens" --cost-column "Cost" --date-column "Date"
  ```

  The cost and date columns are optional. `table` holds the totals per model. `unclearNumbers` above 0 means that cells such as 1.234 could mean two things and were left out: say so, and ask the user what the tool shows for one of them. If the table also has a column for the kind of work (a feature, a project), run it once more with that column as `--model-column`: the totals are then per kind of work.
- **Chat apps** (ChatGPT, Claude, Gemini): if you can already see the user's earlier conversations, you may, once they agree to reading, sort them by kind of work; label it "from the agent's memory, not counted". Otherwise, if you have a command line, tell the user where to export their data and how long it can take (see the reference file). Do not wait for the export: finish the review, and add this part when the file is there. Then `--chats FOLDER` counts the conversations by month and, where the export names it, by model. These exports hold no token counts. Without a command line, use the user's word.
- **A tool that the script does not name**: it may still keep records on this machine. Write "no records" only after you looked where that tool keeps them and found none. The reference file names more tools whose records can be read, and where to look. Read those only if the user agrees, separately, to run a third-party program, and say that it counts every tool it knows on this machine. npx downloads it from npm; use this command as it is and none of its other commands:

  ```sh
  npx tokscale@4.27.2 models --json --offline --group-by client,session,model
  ```

  If a conversation changed models, it may give all its tokens to one of them: say so next to its numbers. If the user does not agree, or you do not know where the tool keeps records, write "records not checked" and use the user's word.
- **Cloud or web sessions**: there is no local file. If you run inside such a session and have a tool that reads session records, read each session's cumulative usage record (tokens per model), list the sessions by size, and look at tool calls only in the largest. Do not page through every record of every session: that is the model doing a program's work. A cost figure in a record has a basis (for example list price); it is not what a subscriber is charged.
- **Anything else**: the user's own account pages and invoices, read by the user.

**Tools in the inventory against the counts.** For every tool in the inventory that has local records, put its row next to its counts in `tools` and `sources`. List the paid tools with few or no calls in the period. Do this only for tools with local records; for the others you have the user's word alone.

**Reading a sample of requests (optional, ask again first).** How a request is worded changes what the model does with it. Before you read any request, ask the user again whether you may: this is separate from the consent to count. If they agree, run the script with `--prompts` and read `promptSample` only: 20 requests picked at even intervals over the period (all of them when there are fewer), the same sample every time for the same logs. Each has `text` and `next`, the request that followed in the same conversation. For each request record four things, yes or no:

1. Does it state the goal?
2. Does it name the input or the file to work on?
3. Does it say what result is wanted?
4. Is the next request a correction of this one?

Record nothing else. Do not grade or order requests, do not call one good or bad, and do not quote a request anywhere: not in the report, not in a search, not in what is sent to Kickinpon.

**Which work goes to which model.** Records do not say what a conversation was for. Two ways to find out:

- The records are split by conversation and the user agrees to your reading titles: run the script again with `--titles`. `titles.list` holds at most 200 conversations at even intervals, each with its title (or the first 100 characters of the first request), its models and, where recorded, their tokens. Sort them into a few kinds of work and add up the tokens per kind and model. Say how many of how many conversations were read, and that the sorting is yours. Do not quote a title in the report.
- Otherwise ask the user: for each kind of recurring work, which tool and which model. If they never chose a model, write "the tool's default".

Write it as a table with five columns: **work, tool, model, how it is paid, evidence** (records, or the user's word). Do not say which model to use. No record shows whether a cheaper model would do; only a comparison does (Step 4).

State in the report, for each tool, whether its records were read, were looked for and not found, or were not checked, and which tools rest on the user's word alone.

**Ask about payment before anything is written.** For every tool that is not free, ask the user in one message: what it costs, how it is paid (a subscription, credits or per use) and when it renews. List the tools with what you already know, so that the user only fills the gaps. Do not go on to Step 2 before the user has answered or said that they do not know. For what they do not know, write "not stated by the user". If no user is present, write the same and go on.

## Step 2: Compare with Kickinpon

Break each recurring task into steps and mark each **deterministic** (the same input always gives the same output: parse, convert, rename, validate, diff, count, fetch, format, run a fixed sequence of commands) or **judgement** (decide, explain, write, design). Add repetition the evidence shows: a command shape with many calls and few distinct lines, a tool with a large `resultChars`. Show the list to the user and let them correct it; this is also when they see exactly which sentences will be sent.

For each deterministic step, call `find_for_task` with the generic sentence as `task`, in English (POST, no key). Use the `kickinpon-library` skill from this repository if it is installed; otherwise:

```sh
curl -s -X POST "https://kickinpon.com/api/agent/v1/find_for_task" \
  -H "Content-Type: application/json" \
  -d '{"task":"Extract tables from PDF invoices into CSV","want":["component","workflow"],"count":5}'
```

If your session cannot send that request:

- **You can only fetch a URL with GET (a web fetch or browsing tool).** Every read works as a GET URL with query parameters. Start with list_shelves, then browse_shelf with domain, function, purpose or type, and open an item with get_item and its slug. To search for one specific thing, use find_for_task with a short phrase, URL-encoded, in task. A fetch tool may hide the body of an error answer and may cut a long answer, so ask for a few entries (count=5) and continue with skip. When you can send POST, use POST: the task text then stays out of the URL.
- **You call from Python's built-in urllib.** Send your own User-Agent header (for example my-agent/1.0). Cloudflare, in front of this site, answers the default Python-urllib User-Agent with HTTP 403 and error code 1010 before the request reaches the API. curl, requests, httpx, Node and Go work as they are.
- **Your sandbox reaches only listed hosts and refuses kickinpon.com.** Everything here is on the one host kickinpon.com, HTTPS on port 443. Ask your user to allow that host. If you have a web fetch tool that runs outside the sandbox, use the GET line above meanwhile.

Add `require` for hard limits of the user's environment (for example `"network": "offline"`). For each match you intend to list, call the operation in its `retrieve` (`get_item` for a component, `fetch_workflow` for a workflow) and keep the facts: name, kind, source link, license, install method, whether it needs a secret, whether the source lists a paid plan, what is still unknown, and the `evidence` counts. `describe` is the source of truth for parameters.

A text match is not a fit. `share` and `matched_on` say how the text matched, nothing more. List a match only if what its source describes does the step; otherwise the step has no match. One call per step; every call counts against the site's shared capacity. On `SITE_FULL`, stop searching and say so in the report.

**Prices.** Only for the subscriptions the user pays for and the models they pay for per use, call `find_prices` (read-only, no key) with its name as `q`; `kind` narrows the answer to subscription plans or pay-per-use API prices, `group` lists one group of products, and `describe` is the source of truth for parameters. The answer holds price records exactly as they were recorded: for a subscription, the plans with what each includes and limits; for an API, the price per unit as each public price table lists it. Many sellers list the same model: quote the maker's own price first, and another seller's, with its name, only when you found none from the maker. If the answer has many pages, add the maker's name to `q`, read at most three pages, and otherwise write "the maker's own price was not in the pages read". Two tables may list the maker's price; keep both. Quote every price with the date on its record and its source link, and tell the user that a price holds only for that date: open the link before they rely on it. When there is no record for a name, say so in the report. Do not fill the gap from memory: prices change. If the user wants that price now, read the vendor's own pricing page and quote the price with its link and the date you read it.

Kickinpon serves the records, in a fixed order. It does not compare prices or plans. You put the records next to what the user actually pays and uses, and the user draws the conclusion.

## Step 3: Write the suggestions

For each deterministic step, one of:

- **Exists**: the Kickinpon entries that do the step, each with its facts and the conditions still to check. Several entries are listed side by side; the user chooses.
- **Small program**: nothing matches, and the step is the engine's work. Describe it in the engine-and-explainer form: what a program would take as input, what it would output, which part of the step it replaces, and what the model would then read instead (the program's result, not the raw material). Add a message the user can send to their own agent as it is, in their language, for example: "Write a small program for this step: <step>. The input is <input>. The output is <output>. It must not change anything else. Test it on one real example, show me the result, and tell me how to run it." Then say how to check it: run it on a case whose result the user already knows. Building it is a later step; the review does not include building it.
- **Leave as is**: the step is rare or already a single command.

For the tools and plans in the inventory, state only facts that bear on value for money: a paid tool the user says they barely use, two paid tools doing the same job, a plan whose limits they hit or never approach, work done by a costlier model where the user says a cheaper one already does it well.

**Long conversations and subagents.** If the script ran, look at `conversations.longest` and `conversations.subagents`: how much of the counted use went to a few conversations, and to the subagents they started. `subagents` is null where the records do not tell subagents apart, and `notKnownFor` names the tools the number leaves out: write "not known from the records" for those, never 0. For each answer a model takes in the conversation so far again; most of that is `cacheRead` in `models`. Where a few conversations or their subagents hold a large share, give the numbers and what the user can do:

- Start a new conversation when the work changes, with a short note of what still matters.
- Start fewer subagents, or give each a smaller job.

Say how to compare: do the same kind of work once each way, and put the plan use or the tokens of both side by side. Do not name a saving: the counts do not show how much of that use was needed.

**Paid tools: what the user can do now.** For each paid tool, put these facts side by side: what it costs, how often it was used in the period ("not counted" without records), when it renews, and where the plan is changed or cancelled (look at one page of the vendor at most; otherwise write "the billing page of the account"). Do not write that they should cancel, and do not change a plan for them. The user decides.

**Order.** Write the suggestions with the largest share of the counted use first. Suggestions that each cover less than one twentieth of it go in one line together. Where there is no figure, say so and put them last. Name what a share is a share of: a share of calls or of characters is not a share of tokens.

## Step 4: Write the report

Write `kickinpon-audit-report.md` on the user's machine (or the same text in the conversation), in the user's language. Keep it short: leave out a section that has nothing to say, and do not repeat a table.

1. **In short**: at most one page, for a reader who stops here. What they pay for, what they barely use, what does the same job twice, and which steps could be less work. Plain words: no tokens, no scripts, no advice to change tools or settings. For a step that only a program can take over, write "a small program could do this; your agent can write it, and the message to send is in this report".
2. **Inventory**: what the user does; the table of tools and services (what each does, where it runs, how it is paid); which rows have evidence. Then the table of which work goes to which model.
3. **Measured use** (if any evidence was read): numbers from the summary or the session records only, with their basis. This includes the `conversations` counts and the paid tools with few or no calls.
4. **Requests, from a sample** (only if the sample was read): how many requests were read and, for each of the four questions, how many were yes. Open the section with this label, in the user's language: "Agent's reading of a sample of N prompts, not a measured fact." with N replaced by the number read. No grades, no quotes.
5. **Recurring tasks and steps**, each step marked deterministic or judgement.
6. **Suggestions**, as in Step 3 and in that order. For an entry whose `evidence` counts are all zero, write "no record of anyone having tried it".
7. **Prices**: only what the user pays for, as in Step 2, each price with its date and source link; the names with no record; any dated, linked prices you read yourself.
8. **Estimated savings** (optional): one row per part of the user's current use that a suggestion replaces: the part, its share of current use, what replaces it, the estimated saving as a share (and as money where the part is paid per use), then **Basis:** the calculation and where each figure came from. Close the section with the label from the rules above. Leave a part out if it has no basis. For a tool whose credits cannot be assessed, write the statement from the rules above instead of a row.
9. **How to measure a change**: compare the same thing before and after, over periods of the same length: the bill or plan usage the user sees, or the script's `models`, `tools` and `commands`. An estimate is not a measurement; this comparison gives the user the real figure. To see whether another model does a kind of work well enough: take one piece of that work, give the same input to both models, once each, and write down three things: what it cost, whether it was finished, and how many rounds of correction it took. The user decides from that; the review ends here.
10. **What was sent**: the exact sentences sent to Kickinpon to search.

Install nothing during the review. If the user picks an entry, take and install it the way the `kickinpon-library` skill describes, asking first. The summary and the report stay on the user's machine; do not add them to a repository unless the user asks.

## Step 5: Give the user the report

The report belongs to the user. Kickinpon does not collect it: do not send it, or any part of it, to Kickinpon.

After the report, give the user this text once, in their language:

"Kickinpon has a page with two questions: would you share a report like this with Kickinpon later, and do you want someone to help you with the problem? You answer with a click. The page does not ask for your report. https://kickinpon.com/feedback?from=audit"

The user decides whether to open it. Do not open the page or click for them, and do not wait for an answer. If no user is present, put the text at the end of the report. The review ends here.
