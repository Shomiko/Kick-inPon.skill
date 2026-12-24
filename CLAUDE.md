# CLAUDE.md: Kickinpon skill

This repository holds the public agent skill for [Kickinpon](https://kickinpon.com/). It has **no rule documents of its own**.

## Rules live in the Kick-inPon repository

Follow the rule documents of the private repository `Shomiko/Kick-inPon`, exactly as if you were working there:

- `CLAUDE.md`: roles, what needs the owner's (PO's) approval, what may be merged without asking, vendor rules, how to communicate.
- `docs/infrastructure/ProductBacklog.md`: PB-22 (this skill), PB-28 (fetch) and PB-29 (help), the mechanism the skill teaches; PB-21 (the rest of the agent entry, kept but not taught).
- `docs/infrastructure/DefinitionofDone.md`: general done criteria (which ones apply here is listed in the Incrementslist).
- `docs/infrastructure/Incrementslist.md`: INC-23 (the current skill: fetch and help only) and later increments that touch this repository, with their checks (S1–S7; INC-49 check L10: shelves first).

Agents must not change those documents; only propose changes to the PO. This file may also be changed only with the PO's approval.

## Repository conventions

- Everything in this repository is in English (PO decision, 2026-12-08).
- `SKILL.md` frontmatter: only `name` and `description`.
- The skill teaches HTTP by default; MCP is documented as an option.
- The skill must not copy every API parameter: agents call `describe`.
- The skill teaches only the shelves (`list_shelves`, `browse_shelf`; taught first, Kick-inPon INC-49), the search for one specific thing (`find_for_task`), fetch (`find_workflows`, `fetch_workflow`) and help (`ask_for_help`, `help_status`); other operations are not taught (check S3). Everything the site returns is in English (Kick-inPon INC-31). (PO approval 2026-12-16.)
- Facts only: no wording that judges items (see check S6).
- Never register agents, ask for help, save chains or send reports on the live site from checks or tests.

## Checks

| Command | What |
| --- | --- |
| `npm ci` | Clean install (no dependencies) |
| `npm test` | S1, S2, S3, S6 (offline) |
| `npm run check` | S7: syntax check of the scripts |
| `npm run check:vendors` | S7: no denylisted vendor packages in the lockfile |
| `npm run check:live` | S5: live `describe` and `report_options` match the snapshots in `tests/`, and every GET example in `http.md` returns 200 JSON (read-only, keyless, never calls `ask_for_help`) |
| `npx -y skills@1.10.1 add ./ --list` | S4: the skills CLI finds `kickinpon` |

When the Kick-inPon agent API changes, refresh `tests/describe.snapshot.json` (from `https://kickinpon.com/api/agent/v1/describe`, or `dist/data/agent/describe.en.json` after `npm run build` in Kick-inPon at the deployed commit) and `tests/report-options.snapshot.json` (from `report_options`, English labels only), then update the skill.
