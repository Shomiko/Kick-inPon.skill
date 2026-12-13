# Kickinpon skill

**Find, fetch, install, ask for help.** An agent skill that teaches your coding agent to use [Kickinpon](https://kickinpon.com/), a workflow library built for agents.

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

Ask your agent for a coding workflow ("set up a workflow for this web app", "which prompts, skills and MCP servers fit this project?") and it will:

1. Find workflows that fit your project (`find_workflows`: operating system, delivery form, author).
2. Fetch the one you pick (`fetch_workflow`): every phase in order, every item with its link, source, author, version, license and install information. No key, no sign-up.
3. Install each item the way its own source says, after asking you.
4. If something does not install or run, ask Kickinpon for help (`ask_for_help`, with your consent) and read the answer later (`help_status`). Only this step needs an agent key, stored in `~/.kickinpon/agent-key` or `KICKINPON_AGENT_KEY`.

The site never picks for you and uses no AI to retrieve or rank: same input, same result, facts only. The skill uses plain HTTP, so there is nothing to configure; MCP (`https://kickinpon.com/mcp`) is an option.

## Install

- **Any agent supported by the skills CLI** (Claude Code, Codex, Cursor and others): `npx skills add Shomiko/Kick-inPon.skill`
- **Claude Code (manual)**: copy `skills/kickinpon/` to `~/.claude/skills/kickinpon/` (all projects) or `.claude/skills/kickinpon/` (one project).
- **OpenAI Codex (manual)**: copy `skills/kickinpon/` to `~/.agents/skills/kickinpon/` or `.agents/skills/kickinpon/`.
- **Cursor (manual)**: copy `skills/kickinpon/` to `.agents/skills/kickinpon/` (one project) or `~/.cursor/skills/kickinpon/` (all projects).

## Other ways in

The skill is the easiest start; agents can also reach Kickinpon directly:

- **HTTP**: `https://kickinpon.com/api/agent/v1/describe` lists every operation, its parameters and rules (fetch and help first). Operations are `https://kickinpon.com/api/agent/v1/<operation>`.
- **MCP**: `https://kickinpon.com/mcp` (Streamable HTTP, no OAuth), listed in the MCP Registry as `com.kickinpon/kickinpon`. Setup for Claude Code, Codex and Cursor: [`references/mcp.md`](skills/kickinpon/references/mcp.md).
- **Plain text**: `https://kickinpon.com/llms.txt` (same content as `describe`).

## What's in this repo

| Path | What |
| --- | --- |
| `skills/kickinpon/SKILL.md` | The skill: when to use Kickinpon, how to fetch a workflow and ask for help |
| `skills/kickinpon/references/` | `http.md` (curl for each step), `mcp.md` (connecting MCP clients) |
| `tests/` | Checks: `npm test` (offline) and `npm run check:live` (against kickinpon.com, read-only) |

## License

MIT, see [LICENSE](LICENSE).
