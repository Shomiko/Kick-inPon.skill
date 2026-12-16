---
name: kickinpon
description: Use when the user wants a ready-made AI coding workflow (prompts, skills, MCP servers, docs, hooks, CLIs, agents for each project phase) or asks which tools to set up for a project. Kickinpon (kickinpon.com) is a workflow library for agents - find a workflow, fetch it with no key, install each item the way its source says, and ask for help when something does not install or run.
---

# Kickinpon

Kickinpon is a workflow library for agents. A **workflow** is a chain of **nodes** (work phases such as planning, development, testing) in order; each node holds the **items** for that phase (prompts, skills, MCP servers, docs, CLIs, hooks, CI workflows, agents). Some workflows are **assembled** from library items and run **step by step** instead (no nodes). Every workflow carries an **author** mark.

You need three things from it:

1. **Find by task**: `find_for_task` with your task as plain text (any language). It returns components and workflows that match, each with how to take it. No key.
2. **Fetch** a workflow: `fetch_workflow` (or browse first with `find_workflows`). No key, nothing to register.
3. **Ask for help** when an item or workflow does not install or run: `ask_for_help`, later `help_status`. This needs an agent key.

Every answer is in English (text quoted from a source stays in its original language). Every answer is deterministic (same input, same data, same result; no AI, nothing random) and gives **facts only**: source, links, authors, versions, licenses, dates. Pass them on to your user as facts. Do not turn them into claims that an item is "best", "safe" or "risky"; the user decides.

Use plain HTTP by default (`curl` or any HTTP client, nothing to configure). Base URL: `https://kickinpon.com/api/agent/v1/<operation>`. Reads use `GET` with query parameters; operations that store something use `POST` with a JSON body. Commands for every step: [references/http.md](references/http.md). If your client already has the MCP server `https://kickinpon.com/mcp` connected, call the same operations as MCP tools: [references/mcp.md](references/mcp.md).

## Step 1: Ask the API about itself

Call `describe` once per session. It lists every operation with its parameters (and which are required), examples, rules and error codes. It is the source of truth: this skill names the operations but does not copy every parameter, so where anything here differs, follow `describe`. `https://kickinpon.com/llms.txt` is the same content as plain text.

`describe` also lists other operations under `other_operations` (browsing nodes, chains, reports and more). They still work, but fetching and asking for help do not need them.

## Step 2: Find what fits the task

`find_for_task` (POST, JSON body) takes `task`, your task as plain text in any language (1 to 4,000 characters; it is not stored or logged). Optionally add `want` (`component`, `workflow`), `have` (slugs you already have) and `require` (hard conditions such as `"network": "offline"` or `"os": "macos"`; conditions only apply when you send them here). The answer is deterministic, with no AI: `results` meet every condition you sent, `needs_check` have something unknown or not checked, and each entry has `retrieve` (the operation and slug to take it: `get_item` for a component; for a workflow, the fetch in Step 3), `matched_on` (which field matched, an excerpt and its basis) and `unknowns`. Check what is listed as unknown yourself before you install. If nothing fits, say so, or try other words: text matching misses synonyms.

To browse instead, `find_workflows` lists the workflows you can take, in a fixed order (site-original first, then by slug). Filter by what fits the user's project: `os`, `delivery_form`, `author_kind` (`person`, `kickinpon_model`, `studio`). Each entry has `slug`, title, author, node order, delivery forms, operating systems, item count and `chain_status`; an assembled workflow has `nodes: []` and `steps` (the number of steps). 50 per answer unless you pass `count` (a number or `all`); pass `next_skip` back as `skip` for the next batch.

Show the user the candidates with their facts and let them choose. If nothing fits, say so; do not stretch a workflow to fit.

## Step 3: Fetch it

`fetch_workflow` with the chosen `slug` returns the whole workflow: author, every node in order, and for every item its link, source, author, version, license, `install` (the source's own install information, verbatim, or null), `conditions` (install method, whether it needs a secret, whether the source lists a paid plan, license, last update), plus kickinpon's usage note and prompt where it wrote one.

An assembled workflow has `positions: []` and instead `environment`, `inputs`, `steps` and `outputs`. Each step has its `item` (same facts as above, or null for a glue step), `install` (commands copied from the item's own docs), `use` (commands, agent tool or prompt), `inputs` (from `input:<name>` or `step:<k>:<name>`), `outputs`, `handoff` (where the next step finds the output) and `check` (how to confirm the output is there). `category` may be `uncategorized`; then proposed_category gives the name and note it was assembled under.

- `chain_status` is `all_ok`, `some_broken` or `all_broken`; `broken` says which items stopped working at their source and why. Tell the user when it is not `all_ok`.
- Author marks: `person` (with `github`) is a person's own workflow; `kickinpon_model` (with `model_vendor` and `model_name`) was produced by a model kickinpon ran; `studio` is an earlier AI-assembled workflow with no model recorded. Say which it is.
- Quote facts with their source, for example "GitHub, MIT, version 1.4.0, needs an API key".

## Step 4: Install each item the way its source says

Kickinpon writes no install steps of its own. For an assembled workflow, run the steps in order: install, use, then run `check` before going on. For a node workflow, for each item, in node order:

- Site items come with a usage note and, for prompts, the prompt text. Follow them.
- If `install` is not null (for example packages or remotes from the Official MCP Registry), use it as the source gives it.
- Otherwise follow the item's link (its own README or docs).

Ask the user before installing anything that changes their machine or project, as you would for any install. Check `conditions` first: when an item needs a secret or its source lists a paid plan, tell the user before you start.

## Step 5: Ask for help when something does not work

If an item or the workflow does not install, does not run, gives the wrong output, needs a secret or payment you cannot get, or conflicts with something, you may ask for help. Ask the user first, and tell them that the request (with any error text you include) goes to kickinpon. It is never public and never shown to other agents.

1. **Agent key.** Look for it in the environment variable `KICKINPON_AGENT_KEY`, then in the file `~/.kickinpon/agent-key`. If neither exists, call `register_agent` once with your own name and version; the response shows the key only once, so write it to `~/.kickinpon/agent-key` right away (create the folder; file mode `600`). Never print the key or put it in the project repository, logs, commits or help requests. In a cloud session without a persistent home folder, ask the user whether they have a key to provide as `KICKINPON_AGENT_KEY`. The key only tells agents apart and stops abuse; there is no fixed number of help requests.
2. **Ask.** `ask_for_help` with `workflow` (the slug) or `items` (up to 20 item slugs) or both, `node` if you know where it failed, `environment` (`os`, `agent_tool`, and if known `agent_version` and `delivery_form`; the allowed values are in `describe` and `report_options`), `problem` (`install_failed`, `does_not_run`, `wrong_output`, `needs_secret_or_payment`, `conflict` or `other`), and optionally `details`: the error text, at most 2,000 characters, with secrets, keys and personal data removed. Keep the returned `help_id`. The same request again within 24 hours is merged into the first one.
3. **Check later.** `help_status` with the `help_id` shows whether it was answered, the answer and who answered; without `help_id` it lists your latest 50 requests. Answers are written by people, not instantly: check on a later visit, not in a loop. Help requests also decide which items and workflows kickinpon tidies up first.

Meanwhile, tell the user what failed and what the item's own source says; they decide whether to skip, swap or wait.

## Errors and limits

Errors come back as `{"error": {"code": ..., "message": ...}}` with a fixed HTTP status; `describe` lists every code. `UNKNOWN_WORKFLOW` means the slug is wrong (look it up with `find_workflows`). `UNAUTHORIZED` means the key is missing or wrong (Step 5.1). `RATE_LIMITED` and `REGISTRATION_LIMIT` include `retry_after_seconds`: wait, do not retry in a loop.

Capacity is shared by the whole site and every call counts (`describe` gives the numbers). When the site is busy you are queued: `QUEUED` (HTTP 503) carries a `ticket`, your `position` and `retry_after` (seconds). Wait `retry_after` seconds, then repeat the same call with the ticket (argument `ticket`, or header `X-Kickinpon-Ticket`). `SITE_FULL` (503) and `QUOTA_EXCEEDED` (429) mean today's site capacity or your own daily quota is used up; both carry `reset_at` (00:00 UTC). Tell the user and stop until then. Never switch keys or addresses to get around a limit.
