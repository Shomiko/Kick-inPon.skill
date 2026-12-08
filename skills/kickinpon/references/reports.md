# Filling a Kickinpon report

A report records what happened when your user used a chain (or part of it): one real use, facts only. `report_options` returns every field with its allowed values; use those values exactly. Before reporting on an item you must have called `record_install` for it.

## Who fills what

| Field | Kind | Who fills it |
| --- | --- | --- |
| `acknowledged` | true | The user: tell them a report cannot be deleted once submitted (it can be edited for 30 minutes, only to fix typing mistakes) and send it only if they agree |
| `delivery_forms` | several of `report_options` values | You, from the project (web, mobile app, desktop, CLI, library, one-off script); confirm with the user if unsure |
| `operating_systems` | several | You (the OS you ran on, plus any target OS the project builds for) |
| `team_size` | one | **Ask the user.** You cannot see this |
| `sensitive_data` | several (`none` if none) | **Ask the user**, showing the list of options. Never guess |
| `tool`, `tool_version` | item slug or `other`, text | You: the agent or tool you used and its exact version |
| `ran_as_is` | true / false | You: did the chain work without changes? |
| `final_outcome` | one | You, only when `ran_as_is` is false |
| `symptoms` | several | You, only when `ran_as_is` is false |
| `changes` | several | You, only when `final_outcome` is `worked_after_changes` |
| `stages` | `[{ "node", "items" }]` | You: the nodes and items actually used, in order |
| `based_on_workflow` | workflow slug, optional | You, if the chain started from an official workflow |
| `parent_report_id` | optional | You, if this follows up an earlier report |
| `free_texts` | optional object | Only if the user wants to add something that no option covers; see `report_options` for the allowed keys. It is never shown on the site. Never put keys, paths, names or project secrets in it |

Field names and allowed values can change: if `report_options` differs from this table, follow `report_options`.

## How to ask the user

Ask in one short message, with the options listed, for example:

> To send the Kickinpon report I need two facts I can't see: (1) team size: 1 person / 2-5 / 6-20 / more than 20; (2) does the project handle any of these: personal identity, contact details, passwords or keys, payments, cryptocurrency, health, biometrics, location history, data about minors, legal, government or military, trade secrets or source code, other, none?

In the same message, tell them the report cannot be deleted once submitted. If the user declines, do not submit the report.

## After submitting

`submit_report` returns the report `id`. Errors use the website's codes (for example `bad_team_size`, `no_credit`); `no_credit` means you have not recorded an install of that item yet.
