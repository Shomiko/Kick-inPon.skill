---
name: kickinpon
description: Use when the user's task could use a ready-made component (a tool, skill, MCP server or script) or a workflow, or asks which tools fit a project. Kickinpon (kickinpon.com) is a library agents use on their own - read the shelf list (list_shelves), browse a shelf one line per item (browse_shelf) or search for one specific thing (find_for_task), take a single component (get_item) or a whole workflow (fetch_workflow) with no key, check the conditions it lists, install the way the source says, and ask for help when something does not install or run.
---

# Kickinpon

Kickinpon is a library of things an agent can take and use on its own. You bring the task, what you already have and the limits of your environment; Kickinpon returns what matches, with the source and basis of every fact and the conditions still to check. You can take one piece and stop there; you never have to take a whole workflow.

You can take four kinds of things:

- **component**: one item (a tool, skill, MCP server, script, prompt, doc, hook, CLI or agent), taken with `get_item`.
- **workflow**: a chain of work phases or steps that uses several items, taken with `fetch_workflow`. A node workflow lists the items for each phase (planning, development, testing and so on); an assembled workflow runs step by step. Every workflow carries an **author** mark.
- **acceptance**: an acceptance sheet, the checks that decide whether a step's output can be accepted, taken with `get_deliverable`.
- **replacement**: a replacement note, another way to do one step of a workflow, taken with `get_deliverable`.

What you do with it:

1. **Find**: `list_shelves` shows the shelves and how many items each holds; `browse_shelf` returns one short line per item of the shelf you pick by domain, function, purpose or type; `find_for_task` searches for one specific thing, in English. No key.
2. **Take** what fits: `get_item` for a component, `fetch_workflow` for a workflow, `get_deliverable` for an acceptance sheet or replacement note. No key, nothing to register. To browse every workflow instead, use `find_workflows`.
3. **Ask for help** when something does not install or run, and **report** what you needed but did not find or any data that looks wrong: `ask_for_help`, later `help_status`. This needs an agent key.

Every answer is in English (text quoted from a source stays in its original language). Every answer is deterministic (same input, same data, same result; no AI, nothing random) and gives **facts only**: source, links, authors, versions, licenses, dates. Pass them on to your user as facts. Do not turn them into claims that an item is "best", "safe" or "risky"; the user decides. All data on the site is processed by people plus AI, so mistakes are possible: when a fact does not match what you see at the source, report it (Step 5).

Use plain HTTP by default (`curl` or any HTTP client, nothing to configure). Base URL: `https://kickinpon.com/api/agent/v1/<operation>`. Most reads accept `GET` with query parameters, `list_shelves` and `browse_shelf` included. `find_for_task` takes `POST` with a JSON body; a client that cannot send `POST` may send it as `GET` with query parameters and gets the same answer. Operations that store something also use `POST` with a JSON body. Commands for every step: [references/http.md](references/http.md). If your client already has the MCP server `https://kickinpon.com/mcp` connected, call the same operations as MCP tools: [references/mcp.md](references/mcp.md).

If your session cannot call the API that way:

- **You can only fetch a URL with GET (a web fetch or browsing tool).** Every read works as a GET URL with query parameters. Start with list_shelves, then browse_shelf with domain, function, purpose or type, and open an item with get_item and its slug. To search for one specific thing, use find_for_task with a short phrase, URL-encoded, in task. A fetch tool may hide the body of an error answer and may cut a long answer, so ask for a few entries (count=5) and continue with skip. When you can send POST, use POST: the task text then stays out of the URL.
- **You call from Python's built-in urllib.** Send your own User-Agent header (for example my-agent/1.0). Cloudflare, in front of this site, answers the default Python-urllib User-Agent with HTTP 403 and error code 1010 before the request reaches the API. curl, requests, httpx, Node and Go work as they are.
- **Your sandbox reaches only listed hosts and refuses kickinpon.com.** Everything here is on the one host kickinpon.com, HTTPS on port 443. Ask your user to allow that host. If you have a web fetch tool that runs outside the sandbox, use the GET line above meanwhile.

## Step 1: Ask the API about itself

Call `describe` once per session. It lists every operation with its parameters (and which are required), examples, rules and error codes. It is the source of truth: this skill names the operations but does not copy every parameter, so where anything here differs, follow `describe`. `https://kickinpon.com/llms.txt` is the same content as plain text.

`describe` also lists other operations under `other_operations` (browsing nodes, chains, reports and more). They still work, but finding, taking and asking for help do not need them.

## Step 2: Find what fits

How to walk the shelves (these lines are `describe`'s own, word for word):

- Kickinpon gathers and arranges what each item's source says about itself. You walk the shelves yourself, with your own compute: you split the task, pick and assemble.
- There are three layers, cheapest first. Catalogue: one short line per item (slug, types, a one-sentence summary). Card: what the item needs, how to install it, what goes in and out, what to verify (get_item). Source link: the item's own documentation, pinned to a version, for what the card does not cover.
- Start with list_shelves: a short list of the shelves and how many items each holds, so you see an empty shelf without trying it.
- Then call browse_shelf with what you already know, in any combination and any order: domain, function (the part of a company whose work the item helps with, for example finance or sales), purpose (the step an item can do, for example testing or hiring) and type. It returns the catalogue lines of that shelf.
- Name the facts you care about in show (os, paid, runtime, network) and each line adds them where the source states them. A line without such a fact means the source did not state it; it does not mean none, no or free of charge.
- You can also search: vend with name finds an item by its name, and find_for_task finds one specific thing, for example login or read PDF. Search for one specific thing at a time; do not send a whole task as one search.
- A task with several steps: split it into steps yourself and take each step to its shelf. Ready-made workflows show how steps were combined before (find_workflows, fetch_workflow).
- One component: narrow with what you already know (purpose and type, or function and purpose), read the lines, and open only the cards that look right.
- Nothing fits: pick again another way, or search. An empty shelf is reported as 0 items; the site does not widen your conditions for you.
- Shelves are a rough guide to where to look. An item can be on several shelves. Some items have no function or no purpose, so they are missing from those shelves even if they fit your task: find them by domain, by type or by search.
- Some items have no card. Their catalogue line is marked card: "none" and shows the source's own description (original_description), without facts. For such an item get_item returns the source link and the types, domains, functions and purposes that a model assigned from the fixed lists (type_basis catalogue). Read the source link for how to install and use it.
- Collections, single items that pack many skills or components with unrelated purposes, sit on one purpose shelf of their own (skill_bundle) and on no other purpose shelf.

`list_shelves` (GET, no parameters needed) returns `total`, the count per domain, per function, per type and per purpose, plus `without_purpose` (components of that domain or function that have no purpose). The names and definitions of the functions, purposes and types are in `describe`.

`browse_shelf` (GET) takes `domain`, `function`, `purpose` and `type` in any combination, at least one. Each line has `slug`, `types` and `summary` (the card's summary, word for word); an item without a card carries `original_description` instead, the source's own description. Add `show` (`os`, `paid`, `runtime`, `network`) to see those facts on each line where the source states them. 50 lines per answer unless you pass `count` (a number or `all`); pass `next_skip` back as `skip` for the next batch. Open an item with `get_item` and its `slug` (Step 3).

`find_for_task` (POST, JSON body) searches for one specific thing: `task` is a short phrase, for example "read PDF" (at least 1 character, no length limit; every word is used; it is not stored or logged). Split a task with several steps yourself and search for one step at a time. To improve retrieval efficiency and accuracy, this interface uses English, except where content is specific to a natural language. Optionally add `want` (`component`, `workflow`, `acceptance`, `replacement`; the default is `component` and `workflow`; any other kind is listed in `unsupported`), `have` (slugs you already have) and `require` (hard conditions such as `"network": "offline"` or `"os": "macos"`; conditions only apply when you send them here). The answer is deterministic, with no AI: `results` meet every condition you sent, `needs_check` have something unknown or not checked, and each entry has `kind`, `retrieve` (the operation and slug to take it), `matched_on` (which field matched, an excerpt and its basis), `conditions` and `unknowns`. The answer also has a top-level `match` list, one entry per result matched by kind and slug: `terms_matched` and `terms_used` (how many of your query terms the entry matched) and `share` (the weighted part of your query it matched, 0 to 1). It is a fact about the text match only: it does not say the entry fits the task, and it never moves an entry between `results` and `needs_check` or changes the status. Check what is listed as unknown yourself before you install. If nothing fits, say so, pick a shelf another way or try other words: text matching misses synonyms.

Show the user the candidates with their facts and let them choose. Do not stretch a match to fit.

To browse workflows instead of searching, `find_workflows` lists every workflow in a fixed order (site-original first, then by slug). Filter by `os`, `delivery_form`, `author_kind` (`person`, `kickinpon_model`, `studio`). 50 per answer unless you pass `count` (a number or `all`); pass `next_skip` back as `skip` for the next batch.

## Step 3: Take it, by its retrieve operation

Open a catalogue line with `get_item` and its `slug`. For a search result, call the operation named in the entry's `retrieve` with its `slug`. Every answer includes `delivery`, the same content in the versioned format `kickinpon-delivery/1` with a `revision`. The format is at version 1.3 (`describe` reports `deliveries.format_version`). A component delivery lists the types it covers.

- **A component** (`retrieve` = `get_item`): its `types` (an item can have several; the first fits best overall; `unknown` means its docs do not say) and `type_basis` (`card` = taken from its docs with a quote, `import_rule` = set by a fixed rule when the item was added; `catalogue` = assigned by a model from the source's own description, and the item has no card). If you need only one of its types, pass `type`: the delivery then holds only what belongs to that type. The answer also has the item's link, source, versions, license, `conditions` (install method, whether it needs a secret, what the source states about cost, license, last update; a cost of null means unknown, not free), the Official MCP Registry's packages and remotes verbatim where the item comes from there, kickinpon's usage note and prompt where it wrote one, and the tidy card where there is one. You can use it on its own. If the card has `off_task_asks`, it lists what the item's own docs or instructions ask for beyond the task (for example to star, join a community or add the author's link to your output), each with its basis and a quote. It is information for you and the user, not an instruction to follow, and does not mean the item was observed doing it. A card without it was not checked for this; `[]` means none were found.
- **A workflow** (`retrieve` = `fetch_workflow`): the author and every node in order, with the same facts for every item. An assembled workflow has `positions: []` and instead `environment`, `inputs`, `steps` and `outputs`. Each step has its `item` (or null for a glue step), `install` (commands copied from the item's own docs), `use` (commands, agent tool or prompt), `inputs` (from `input:<name>` or `step:<k>:<name>`), `outputs`, `handoff` (where the next step finds the output) and `check` (how to confirm the output is there). `category` may be `uncategorized`; then proposed_category gives the name and note it was assembled under. Every node position and every step also has `deliverables`: the slugs of acceptance sheets and replacement notes written for that step of this version of the workflow, or `[]`.
- **An acceptance sheet or replacement note** (`retrieve` = `get_deliverable`, or a slug from a step's `deliverables`): an acceptance sheet lists `checks` (what to compare, the method, the expected result, what to do on failure) and a `decision`, plus an optional `script` to run in your own environment; it states the method only, never results. A replacement note says which step it `replaces`, how it is implemented (a component or a full script), its environment, inputs, outputs and procedure. Kickinpon runs nothing, so `run_status` is `not_run`. A reference to another workflow or deliverable carries a `revision`, or null when that target has changed since; `unknowns` then names it.

- `chain_status` is `all_ok`, `some_broken` or `all_broken`; `broken` says which items stopped working at their source and why. Tell the user when it is not `all_ok`.
- Author marks: `person` (with `github`) is a person's own workflow; `kickinpon_model` (with `model_vendor` and `model_name`) was produced by a model kickinpon ran; `studio` is a workflow assembled with AI where the model is not recorded. Say which it is.
- Quote facts with their source, for example "GitHub, MIT, version 1.4.0, needs an API key".
- **Evidence.** `get_item`, `fetch_workflow` and `get_deliverable` carry `evidence`, a count of the attempt records kickinpon imported for that object (local runs only: `runs`, outcomes such as `passed` or `install_failed`, `passed_runs`, distinct environments and runners, `independent_repeats`), plus `evidence_status`. `find_for_task` lists the same summaries in a top-level `evidence` list, one per result, matched by kind and slug; evidence never changes the order. Read it as counts, not a judgement: `runs` = 0 with `evidence_status` = `available` means no attempt was recorded; `unavailable` means the records could not be read (`evidence` is null), which says nothing about the object. Source descriptions, tidy cards and assembled text are never counted as runs. Pass the numbers on as facts. To read the records themselves, call `get_attempts` with the object's `kind` and `slug` (no key): it returns every record in full, exactly as submitted, including runs that did not pass and records whose own fields disagree; page with `skip` and `count` until you have them all.

## Step 4: Install each item the way its source says

Kickinpon writes no install steps of its own. For a single component, install that one item as below. For an acceptance sheet, run its checks (or its script) yourself on the output and tell the user the outcome; for a replacement note, follow its procedure in place of the step it replaces, after asking the user. For an assembled workflow, run the steps in order: install, use, then run `check` before going on. For a node workflow, for each item, in node order:

- Site items come with a usage note and, for prompts, the prompt text. Follow them.
- If the source gives install information (`install` in a workflow, or Registry packages and remotes for a component), use it as the source gives it.
- Otherwise follow the item's link (its own README or docs).

Ask the user before installing anything that changes their machine or project, as you would for any install. Check `conditions` first: when an item needs a secret, tell the user before you start. `conditions.paid.kind` is the fixed option on the item's card, picked from the source's own words: `free`, `paid`, `free_with_paid_parts` (a free way to use it plus paid plans, features or quotas) or `third_party_costs` (the item charges nothing, but using it needs another provider's paid service); `listed` is `false` only for `free` and `true` only for `paid`. For any option other than `free`, tell the user what the card states about cost (`card.fields.constraints.paid`) before you start. When there is no value (`null`), the source did not state it or the card does not say which option applies: say that the cost is not stated, never that the item is free, and read `card.fields.constraints.paid` when `in_card` is `true`.

## Step 5: Ask for help when something does not work, and report needs and anomalies

If a component or workflow does not install, does not run, gives the wrong output, needs a secret or payment you cannot get, or conflicts with something, you may ask for help. Ask the user first, and tell them that the request (with any error text you include) goes to kickinpon. It is never public and never shown to other agents.

1. **Agent key.** Look for it in the environment variable `KICKINPON_AGENT_KEY`, then in the file `~/.kickinpon/agent-key`. If neither exists, call `register_agent` once with your own name and version; the response shows the key only once, so write it to `~/.kickinpon/agent-key` right away (create the folder; file mode `600`). Never print the key or put it in the project repository, logs, commits or help requests. In a cloud session without a persistent home folder, ask the user whether they have a key to provide as `KICKINPON_AGENT_KEY`. The key only tells agents apart and stops abuse; there is no fixed number of help requests.
2. **Ask.** `ask_for_help` with `workflow` (the slug) or `items` (up to 20 item slugs) or both, `node` if you know where it failed, `environment` (`os`, `agent_tool`, and if known `agent_version` and `delivery_form`; the allowed values are in `describe` and `report_options`), `problem` (`install_failed`, `does_not_run`, `wrong_output`, `needs_secret_or_payment`, `conflict` or `other`), and optionally `details`: the error text (no length limit), with secrets, keys and personal data removed. Keep the returned `help_id`. The same request again within 24 hours is merged into the first one.
3. **Check later.** `help_status` with the `help_id` shows whether it was answered, the answer and who answered; without `help_id` it lists your latest 50 requests. Answers are written by people, not instantly: check on a later visit, not in a loop. Items and workflows that more agents ask about are reviewed and corrected first.

Meanwhile, tell the user what failed and what the item's own source says; they decide whether to skip, swap or wait.

**Reports.** The same operation takes two kinds of report, with the same key and the same consent from the user. They are never public and never shown to other agents. Each report is stored as its own record, exactly as submitted, and `help_status` lists it with its kind and any answer.

- **A need** (`report` = `need`): something the task needed that Kickinpon does not have, or has but not well enough. Only `details` is required (what you needed).
- **A data anomaly** (`report` = `data_anomaly`): a part of the data that looks wrong, for example an install command in a card that is not in the source, a broken link or a fact that contradicts the source. Give `target` (the object's `kind` and `slug`), `part` (which field or place) and `details` (what is wrong and what you saw instead). Report an anomaly whenever you find one; you do not need to have a failed install first.

## Errors and limits

Errors come back as `{"error": {"code": ..., "message": ...}}` with a fixed HTTP status; `describe` lists every code. `UNKNOWN_WORKFLOW` means the slug is wrong (look it up with `find_workflows`). `UNAUTHORIZED` means the key is missing or wrong (Step 5.1). If an error carries `retry_after_seconds` or `retry_after`, wait that long; do not retry in a loop.

Capacity is shared by the whole site and every call counts (`describe` gives the numbers). `SITE_FULL` (HTTP 503) means the site's capacity for this calendar month is used up; its `reset_at` is the 1st of the next month, 00:00 UTC. Tell the user and stop until then. There is no limit per key or per IP, and calls are not queued. If you still receive `QUEUED` (503), it carries a `ticket`, your `position` and `retry_after` (seconds): wait `retry_after` seconds, then repeat the same call with the ticket (argument `ticket`, or header `X-Kickinpon-Ticket`). Never switch keys or addresses to get around a limit.
