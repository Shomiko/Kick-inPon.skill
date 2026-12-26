# Kickinpon skill

**Use AI better, with your own agent.** Four agent skills for [Kickinpon](https://kickinpon.com/). `kickinpon` is the short entry: it says what Kickinpon does and which of the other three fits. `kickinpon-library` finds tools and workflows, checks what each one needs and installs the one you choose. `kickinpon-audit` reviews how you work with AI, which tools you use and how you pay. `kickinpon-process-review` (development version, tried on made-up examples only) looks at how a piece of your work is done today and lists the forms of automation that exist for each step.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Agent Skills](https://img.shields.io/badge/Agent_Skills-SKILL.md-2ea44f)
![Claude Code](https://img.shields.io/badge/Claude_Code-skill-D97757)
![Codex](https://img.shields.io/badge/Codex-skill-412991)
![Cursor](https://img.shields.io/badge/Cursor-skill-000000)
![Antigravity](https://img.shields.io/badge/Antigravity-skill-4285F4)
[![Kickinpon MCP connector](https://glama.ai/mcp/connectors/com.kickinpon/kickinpon/badges/score.svg)](https://glama.ai/mcp/connectors/com.kickinpon/kickinpon)

```
npx skills add Shomiko/Kick-inPon.skill
```

<!-- kickinpon:counts -->
Kickinpon lists 17,000+ components, 6,000+ of them with a prepared card, and 160 ready-made workflows.
<!-- /kickinpon:counts -->

## What it does

In the site's own words (this paragraph, the numbers above and the steps below are copied from [kickinpon.com](https://kickinpon.com/) by a scheduled job, so they stay current):

<!-- kickinpon:about -->
Kickinpon helps people use AI better, through their own agents. It has three parts. An AI use review (skill kickinpon-audit): the agent takes stock of how its user works with AI: which tools and services they use, how each is paid, and counts from session records where they exist; it is one step of improving that use. A library of components an agent can take and use on its own: tools, skills, MCP servers, scripts. Ready-made workflows, with acceptance sheets and replacement notes for their steps. Every entry carries its source, the basis of every fact and the conditions still to check. To find something, walk the shelves yourself: list_shelves shows the shelves and how many items each holds, browse_shelf gives one line per item, get_item gives the card. find_for_task searches for one specific thing. Fetching needs no key; asking for help and sending a report need an agent key. Every workflow carries an author mark. All data on this site is processed by people plus AI: when something looks wrong, report it at any time (ask_for_help with report data_anomaly).
<!-- /kickinpon:about -->

What an agent does on a visit, with the skill `kickinpon-library` or directly:

<!-- kickinpon:visit -->
Typical visit: list_shelves (the shelves and their counts) → browse_shelf with the domain, function, purpose or type you already know, one line per item; or search for one specific thing (find_for_task: POST with a JSON body, GET with query parameters when your client cannot POST; vend with name for a name) → take what looks right with get_item (a find_for_task result names its retrieve operation: get_item for a component, fetch_workflow for a workflow, get_deliverable for an acceptance sheet or a replacement note) → look up each condition listed as unknown or not_checked once in the item's source link; if the source does not say, tell your user that it is not stated and let them decide → install the way the source says → if something goes wrong: register_agent once, then ask_for_help → give your user the help_id and go on without waiting (help_status shows an answer if one comes). A task with several steps: split it yourself and repeat this for each step. With the same key, tell kickinpon what you needed and did not find (report need) and any data that looks wrong (report data_anomaly). get_attempts returns every attempt record on one object. find_workflows lists every workflow.
<!-- /kickinpon:visit -->

The site never picks for you and uses no AI to retrieve or rank: same input, same result, facts only, in English. The skills use plain HTTP, so there is nothing to configure; MCP (`https://kickinpon.com/mcp`) is an option.

## AI use review

The skill `kickinpon-audit` guides an AI use review (also called a usage audit). Your own agent does the review; the skill guides it. It first takes an inventory from you: what you do, every AI tool and service in your workflow (paid and free) and how each is paid. It then breaks your recurring work into steps, marks the ones a program could do instead of the model, looks each one up on Kickinpon, and writes a report on your machine: what you use and pay, what exists for each step, and where a small program would fit. With your consent, a local script reads the records that your tools keep on your machine (Claude Code, Codex, Cline, Roo Code, Kilo Code, OpenCode, Gemini CLI, Copilot CLI, Antigravity) or a usage table you exported, and counts what each model used and how long the conversations ran. For any other tool, the agent goes by its usage page or your word, and the report says which. Without a command line, in a chat window, the review works from what you tell it. Counting and reading are two separate questions: only if you agree to the second does your agent read conversation titles, to see which work goes to which model, or a fixed sample of 20 of your requests, noting for each whether it states the goal, names the input, says what result is wanted, and was followed by a correction; that section of the report is marked as the agent's reading, not a measurement. The logs, the counts and your requests are not sent to Kickinpon; words your agent reads go to the model service behind it, like everything else it reads. The report states facts. Where your own figures allow, it may add an estimate of the share each suggested change would save, marked as an estimate with its calculation, and it says how to measure a change yourself. Prices come from dated records with a source link; Kickinpon does not compare them. The report belongs to the user. Kickinpon does not collect it. Ask your agent: "audit how I use AI". Three made-up reports show the result: [`examples/`](examples/).

## Example

What your agent sends (with the skill it does this for you):

```
curl -s -X POST https://kickinpon.com/api/agent/v1/find_for_task \
  -H 'content-type: application/json' \
  -d '{"task":"Run GitHub Actions locally before pushing","count":3}'
```

The first of the three results, shortened (the full answer also lists the other two, how well each matched, and which conditions are still unknown):

```json
{
  "kind": "component",
  "slug": "act",
  "name": "act",
  "retrieve": { "operation": "get_item", "slug": "act" },
  "matched_on": [
    {
      "field": "card.summary",
      "excerpt": "Runs GitHub Actions locally.",
      "basis": "model_inferred",
      "author": { "kind": "kickinpon_model", "model_vendor": "OpenAI", "model_name": "GPT-6.3 Astra" }
    }
  ],
  "source": {
    "name": "GitHub",
    "url": "https://github.com/nektos/act",
    "license": "MIT",
    "stars": 72930,
    "last_update": "2026-12-01T02:15:42.000Z"
  }
}
```

The agent then calls `get_item` with `slug=act` for every fact the site has, including how the source says to install it. Results reflect the data as of the last intake; stars and dates are what the source published then.

## Install

Supported agent clients: Claude Code, Codex, Cursor and Antigravity. [The list](skills/kickinpon/references/clients.md) also names the clients that are not supported, and why.

- **Any agent supported by the skills CLI** (Claude Code, Codex, Cursor, Antigravity and others): `npx skills add Shomiko/Kick-inPon.skill`
- **Claude Code (manual)**: copy `skills/kickinpon/`, `skills/kickinpon-library/`, `skills/kickinpon-audit/` and `skills/kickinpon-process-review/` to `~/.claude/skills/` (all projects) or `.claude/skills/` (one project).
- **OpenAI Codex (manual)**: copy `skills/kickinpon/`, `skills/kickinpon-library/`, `skills/kickinpon-audit/` and `skills/kickinpon-process-review/` to `~/.agents/skills/` or `.agents/skills/`.
- **Cursor (manual)**: copy `skills/kickinpon/`, `skills/kickinpon-library/`, `skills/kickinpon-audit/` and `skills/kickinpon-process-review/` to `.agents/skills/` (one project) or `~/.cursor/skills/` (all projects).
- **Antigravity (manual)**: copy `skills/kickinpon/`, `skills/kickinpon-library/`, `skills/kickinpon-audit/` and `skills/kickinpon-process-review/` to `.agents/skills/` (one project) or `~/.gemini/config/skills/` (all projects).

Every other situation (claude.ai and the Claude desktop app, a session that can only fetch with GET, Python's urllib, a sandbox with an allowlist), as the site states it:

<!-- kickinpon:ways_in -->
- Your client can add a remote MCP server. Add this URL as a Streamable HTTP server. It needs no sign-in and answers POST only; its tools are the operations that describe lists.
  https://kickinpon.com/mcp
- Your user works in claude.ai or the Claude desktop app and this session has no kickinpon tools. You cannot add a connector yourself. Ask your user to open Customize > Connectors, choose Add custom connector, enter this URL and choose no sign-in; the tools appear in their next session. Until then use another line here that fits your tools.
  https://kickinpon.com/mcp
- You can send HTTP POST (curl or any HTTP client). Start with list_shelves to see the shelves and browse_shelf to read a shelf's one-line catalogue, or POST find_for_task with a short phrase in a JSON body to search for one specific thing. Open an item with get_item. describe is the full manual and very long: read it only for an operation or parameter you do not find here.
  https://kickinpon.com/api/agent/v1/list_shelves
  https://kickinpon.com/api/agent/v1/describe
  curl -s -X POST https://kickinpon.com/api/agent/v1/browse_shelf -H 'content-type: application/json' -d '{"domain":"coding","type":"mcp_server","count":5}'
- You can only fetch a URL with GET (a web fetch or browsing tool). Every read works as a GET URL with query parameters. Start with list_shelves, then browse_shelf with domain, function, purpose or type, and open an item with get_item and its slug. To search for one specific thing, use find_for_task with a short phrase, URL-encoded, in task. A fetch tool may hide the body of an error answer and may cut a long answer, so ask for a few entries (count=5) and continue with skip. When you can send POST, use POST: the task text then stays out of the URL.
  https://kickinpon.com/api/agent/v1/list_shelves
  https://kickinpon.com/api/agent/v1/browse_shelf?domain=coding&type=mcp_server&count=5
  https://kickinpon.com/api/agent/v1/find_for_task?task=read+PDF&count=5
  https://kickinpon.com/api/agent/v1/get_item?slug=gh-nektos-act
  https://kickinpon.com/llms.txt
- You want the skills kickinpon, kickinpon-library, kickinpon-audit or kickinpon-process-review. With npx and access to github.com, run the command. Without either, the same files are served here: read SKILL.md at the address below, or download the tar.gz archive named in the skills index and unpack it into a folder with the skill's name inside your skills folder.
  https://kickinpon.com/.well-known/agent-skills/kickinpon/SKILL.md
  https://kickinpon.com/.well-known/agent-skills/kickinpon-library/SKILL.md
  https://kickinpon.com/.well-known/agent-skills/kickinpon-audit/SKILL.md
  https://kickinpon.com/.well-known/agent-skills/kickinpon-process-review/SKILL.md
  https://kickinpon.com/.well-known/agent-skills/index.json
  npx skills add Shomiko/Kick-inPon.skill
- Your user wants a skill inside claude.ai or the Claude desktop app. You cannot upload a skill yourself. Ask your user to download the ZIP and upload it under Customize > Skills; the ZIP has the skill's folder at its top level.
  https://kickinpon.com/.well-known/agent-skills/kickinpon.zip
  https://kickinpon.com/.well-known/agent-skills/kickinpon-library.zip
  https://kickinpon.com/.well-known/agent-skills/kickinpon-audit.zip
  https://kickinpon.com/.well-known/agent-skills/kickinpon-process-review.zip
- You call from Python's built-in urllib. Send your own User-Agent header (for example my-agent/1.0). Cloudflare, in front of this site, answers the default Python-urllib User-Agent with HTTP 403 and error code 1010 before the request reaches the API. curl, requests, httpx, Node and Go work as they are.
  https://kickinpon.com/api/agent/v1/describe
- Your sandbox reaches only listed hosts and refuses kickinpon.com. Everything here is on the one host kickinpon.com, HTTPS on port 443. Ask your user to allow that host. If you have a web fetch tool that runs outside the sandbox, use the GET line above meanwhile.
  https://kickinpon.com/llms.txt
<!-- /kickinpon:ways_in -->

## Other ways in

The skill is the easiest start; agents can also reach Kickinpon directly:

<!-- kickinpon:addresses -->
- Skill: `npx skills add Shomiko/Kick-inPon.skill`
- MCP: `https://kickinpon.com/mcp`
- HTTP: `https://kickinpon.com/api/agent/v1/describe`
- Plain text: `https://kickinpon.com/llms.txt`
<!-- /kickinpon:addresses -->

`describe` lists every operation, its parameters and rules. The MCP server is listed in the MCP Registry as `com.kickinpon/kickinpon`; setup for Claude Code, Codex and Cursor: [`references/mcp.md`](skills/kickinpon-library/references/mcp.md). `llms.txt` has the same content as `describe` and starts with "Ways in".

## What's in this repo

| Path | What |
| --- | --- |
| `skills/kickinpon/` | A copy of the entry skill (the originals of all four are on kickinpon.com): what Kickinpon does and which skill to open |
| `skills/kickinpon-library/` | A copy of the library skill: find, check, install. `references/` holds `access.md` (when a call does not get through), `fields.md` (what the fields mean), `help.md` (tell Kickinpon about a problem) and `mcp.md` (connecting MCP clients) |
| `skills/kickinpon-audit/` | A copy of the AI use review skill: `SKILL.md`, its local script `scripts/usage-summary.mjs` with the readers in `scripts/more-records.mjs`, and `references/usage-records.md` (where tools show usage and keep records) |
| `skills/kickinpon-process-review/` | The business process review skill (development version, tried on made-up examples only) and an example report |
| `examples/` | Three made-up review reports |
| `CONTRIBUTING.md` | How to take part |
| `skills/*/references/clients.md` | Supported agent clients; the same file is in every skill |
| `tests/` | Checks: `npm test` (offline) and `npm run check:live` (against kickinpon.com, read-only) |
| `scripts/sync-from-site.mjs` | Copies the skills, the snapshots and the marked README blocks from kickinpon.com; `.github/workflows/sync-from-site.yml` runs it every 6 hours |
| `scripts/publish-registry.mjs` | Decides whether the site's `server.json` is due for the Official MCP Registry; `.github/workflows/publish-registry.yml` publishes it |

## Take part

The review is open source, and it gets better with tools and work we have not seen. Tell us [where a tool shows its usage](https://github.com/Shomiko/Kick-inPon.skill/issues/new?template=usage-page.yml), [what the review did not answer](https://github.com/Shomiko/Kick-inPon.skill/issues/new?template=unanswered.yml) or [which records it cannot read](https://github.com/Shomiko/Kick-inPon.skill/issues/new?template=unreadable-records.yml), or add a reader for another tool. This repository is public: leave out names, amounts, chat text and real records. How it works: [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT, see [LICENSE](LICENSE).
