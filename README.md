# Kickinpon skill

**Use AI better, with your own agent.** Two agent skills for [Kickinpon](https://kickinpon.com/): an AI use review, a tool library and ready-made workflows. `kickinpon-audit` reviews how you work with AI, which tools you use and how you pay. `kickinpon` finds tools and workflows by task, takes what fits, installs it and asks for help when something fails.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Agent Skills](https://img.shields.io/badge/Agent_Skills-SKILL.md-2ea44f)
![Claude Code](https://img.shields.io/badge/Claude_Code-skill-D97757)
![Codex](https://img.shields.io/badge/Codex-skill-412991)
![Cursor](https://img.shields.io/badge/Cursor-skill-000000)
[![Kickinpon MCP connector](https://glama.ai/mcp/connectors/com.kickinpon/kickinpon/badges/score.svg)](https://glama.ai/mcp/connectors/com.kickinpon/kickinpon)

```
npx skills add Shomiko/Kick-inPon.skill
```

## What it does

The skill `kickinpon` works from a task. Give your agent a task ("run GitHub Actions locally before pushing", "which prompts, skills and MCP servers fit this project?") and it will:

1. Send the task as plain text, in English (`find_for_task`; sent as POST, so the task stays out of the URL). Each match says how to take it.
2. Take what you pick: a single component (`get_item`), a whole workflow (`fetch_workflow`), or an acceptance sheet or replacement note for one step (`get_deliverable`), with links, sources, authors, versions, licenses and the conditions still to check. No key, no sign-up. It can also browse every workflow (`find_workflows`).
3. Install each piece the way its own source says, after asking you.
4. If something does not install or run, ask Kickinpon for help (`ask_for_help`, with your consent) and read the answer later (`help_status`). The same operation reports what the task needed but did not find, and any data that looks wrong: all data on the site is processed by people plus AI. Only this step needs an agent key, stored in `~/.kickinpon/agent-key` or `KICKINPON_AGENT_KEY`.

The site never picks for you and uses no AI to retrieve or rank: same input, same result, facts only, in English. The skill uses plain HTTP, so there is nothing to configure; MCP (`https://kickinpon.com/mcp`) is an option.

## AI use review

The skill `kickinpon-audit` guides an AI use review (also called a usage audit). Your own agent does the review; the skill guides it. It first takes an inventory from you: what you do, every AI tool and service in your workflow (paid and free) and how each is paid. It then breaks your recurring work into steps, marks the ones a program could do instead of the model, looks each one up on Kickinpon, and writes a report on your machine: what you use and pay, what exists for each step, and where a small program would fit. A local script can add counts from Claude Code and Codex session logs as supporting evidence: tokens, tool calls, repeated commands, and how long each conversation ran. If you agree, your agent also reads a fixed sample of 20 of your requests and notes, for each, whether it states the goal, names the input, says what result is wanted, and was followed by a correction; that section of the report is marked as the agent's reading, not a measurement. The logs, the counts and your requests stay on your machine. The report states facts. Where your own figures allow, it may add an estimate of the share each suggested change would save, marked as an estimate with its calculation, and it says how to measure a change yourself. Kickinpon has no public price comparison yet. At the end the agent asks whether it may send Kickinpon the de-identified inventory and outcome; if you decline, nothing is sent. Ask your agent: "audit how I use AI".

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

- **Any agent supported by the skills CLI** (Claude Code, Codex, Cursor and others): `npx skills add Shomiko/Kick-inPon.skill`
- **Claude Code (manual)**: copy `skills/kickinpon/` to `~/.claude/skills/kickinpon/` (all projects) or `.claude/skills/kickinpon/` (one project).
- **OpenAI Codex (manual)**: copy `skills/kickinpon/` to `~/.agents/skills/kickinpon/` or `.agents/skills/kickinpon/`.
- **Cursor (manual)**: copy `skills/kickinpon/` to `.agents/skills/kickinpon/` (one project) or `~/.cursor/skills/kickinpon/` (all projects).
- **claude.ai or the Claude desktop app (skill)**: You cannot upload a skill yourself. Ask your user to download the ZIP and upload it under Customize > Skills; the ZIP has the skill's folder at its top level. <https://kickinpon.com/.well-known/agent-skills/kickinpon.zip>, <https://kickinpon.com/.well-known/agent-skills/kickinpon-audit.zip>
- **claude.ai or the Claude desktop app (connector)**: You cannot add a connector yourself. Ask your user to open Customize > Connectors, choose Add custom connector, enter this URL and choose no sign-in; the tools appear in their next session. Until then use another line here that fits your tools. <https://kickinpon.com/mcp>
- **Without GitHub or npx**: With npx and access to github.com, run the command. Without either, the same files are served here: read SKILL.md at the address below, or download the tar.gz archive named in the skills index and unpack it into a folder with the skill's name inside your skills folder. <https://kickinpon.com/.well-known/agent-skills/kickinpon/SKILL.md>, <https://kickinpon.com/.well-known/agent-skills/kickinpon-audit/SKILL.md>, <https://kickinpon.com/.well-known/agent-skills/index.json>

## Other ways in

The skill is the easiest start; agents can also reach Kickinpon directly:

- **HTTP**: `https://kickinpon.com/api/agent/v1/describe` lists every operation, its parameters and rules (task query, fetch and help first). Operations are `https://kickinpon.com/api/agent/v1/<operation>`.
- **MCP**: `https://kickinpon.com/mcp` (Streamable HTTP, no OAuth), listed in the MCP Registry as `com.kickinpon/kickinpon`. Setup for Claude Code, Codex and Cursor: [`references/mcp.md`](skills/kickinpon/references/mcp.md).
- **Plain text**: `https://kickinpon.com/llms.txt` (same content as `describe`). It starts with "Ways in": what to do in each situation, including a session that can only fetch a URL with GET.

## What's in this repo

| Path | What |
| --- | --- |
| `skills/kickinpon/SKILL.md` | The skill: when to use Kickinpon, how to find by task, take a component, workflow, acceptance sheet or replacement note, and ask for help |
| `skills/kickinpon-audit/` | The AI use review skill and its local script `scripts/usage-summary.mjs` |
| `skills/kickinpon/references/` | `http.md` (curl for each step), `mcp.md` (connecting MCP clients) |
| `tests/` | Checks: `npm test` (offline) and `npm run check:live` (against kickinpon.com, read-only) |

## License

MIT, see [LICENSE](LICENSE).
