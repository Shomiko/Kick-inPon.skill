# Where usage can be read

Checked 2026-12-25. Products change these pages: if a page looks different, go by the page. A tool that is not listed here is not a problem. Ask the three questions in Step 1 of the skill (split by model? by conversation? cost or quota?) and follow the steps there.

## Usage pages the user can open

| Tool | By model | By conversation | Cost or quota | Where |
| --- | --- | --- | --- | --- |
| Cursor | yes | [no](https://forum.cursor.com/t/token-usage-analytics-per-project-repo-cwd/167142) | cost | the usage page of the web dashboard, which exports a CSV ([third-party description](https://raw.githubusercontent.com/miiiiiiich/agent-walker/HEAD/docs/cursor.md)) |
| GitHub Copilot, personal plans | yes | no | cost | the billing pages of the GitHub account ([docs](https://docs.github.com/en/copilot/how-tos/manage-and-track-spending/monitor-ai-usage)) |
| Kilo Code, team plan | yes | not documented; by project | cost | the dashboard; use paid through another provider is not in it ([docs](https://kilo.ai/docs/plans/analytics)) |
| Antigravity | by model group | not documented | remaining quota | the usage command ([docs](https://antigravity.google/docs/cli/commands/usage)) |
| Devin | not documented | yes | use and remaining quota | the usage page ([docs](https://docs.devin.ai/admin/billing/usage.md)) |

## Records on this machine that the script reads

`usage-summary.mjs` finds these by itself. `<data>` is `$XDG_DATA_HOME`, or `~/.local/share`. `<storage>` is the `User/globalStorage` folder of VS Code, VS Code Insiders, VSCodium, Cursor or Windsurf.

| Name for `--only` | Record | Reader tried on |
| --- | --- | --- |
| `claude-code` | `~/.claude/projects` | real records |
| `codex` | `~/.codex/sessions` | real records |
| `cline` | `<storage>/saoudrizwan.claude-dev`, `~/.cline/data` | made-up samples |
| `roo-code` | `<storage>/rooveterinaryinc.roo-cline` | made-up samples |
| `kilo-code` | `<storage>/kilocode.kilo-code` | made-up samples |
| `kilo` | `<data>/kilo/kilo*.db` | made-up samples |
| `opencode` | `<data>/opencode/opencode*.db` | made-up samples |
| `gemini-cli` | `~/.gemini/tmp/<project>/chats` | made-up samples |
| `copilot-cli` | `~/.copilot/session-store.db` | made-up samples |

All of them record the model, the conversation and the tokens. The made-up samples follow the formats as two open-source programs read them ([codeburn](https://www.npmjs.com/package/codeburn) 0.9.29 and [tokscale](https://github.com/junhoyeo/tokscale) 4.27.2). If the numbers look wrong next to the tool's own usage page, use the page and say so in the report.

Cursor keeps no usable token counts on the machine: use its CSV.

## Chat exports

The user asks for the export in the app's own settings and unzips it. None of these holds token counts.

| App | How long it takes | What it names | Source |
| --- | --- | --- | --- |
| ChatGPT | up to 7 days | title, date, the model of each answer | [help page](https://help.openai.com/en/articles/7260999-how-can-i-export-my-data-from-chatgpt) |
| Claude | a link arrives by email | title, date; no model seen | [help page](https://support.claude.com/en/articles/9450526-export-your-claude-data.md) |
| Gemini | hours to days | the requests, date; no title and no model seen | [help page](https://support.google.com/gemini/answer/16920332) |

For Gemini, choose JSON instead of HTML in Google Takeout: the script reads JSON only ([third-party description](https://portable-ai-memory.pages.dev/providers/google/)). Business accounts may need their administrator to export.
