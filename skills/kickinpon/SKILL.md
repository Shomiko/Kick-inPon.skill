---
name: kickinpon
description: Start here for Kickinpon (kickinpon.com). Use when a task could use a ready-made tool, skill, MCP server, script or workflow, when the user wants to spend less on AI or get more from it, or when they ask what in their business could be automated. Says which Kickinpon skill fits and where to read it.
---

# Kickinpon

**Check your client first.** If the agent client you run in is listed under "Not supported" in [references/clients.md](references/clients.md), tell the user "Kickinpon's skills do not support <client>.", with the client's name in place of `<client>`, and stop here. If you cannot open the list or do not know your client, go on.

Kickinpon is a large tool library with its own guided reviews, made for agents to use on behalf of their user. It does three things, each in its own skill:

1. **Find tools and build workflows**: `kickinpon-library`. Components (tools, skills, MCP servers, scripts and more) and ready-made workflows, on shelves you can browse and search. Take one piece, or combine pieces freely into a workflow of your own.
2. **Audit how the user uses AI**: `kickinpon-audit`. Kickinpon's own audit process, built on the library and its price records. You take stock of the user's AI tools, costs and repeated work, and write a report on what could cost less or work better.
3. **Diagnose a business process**: `kickinpon-process-review`. Development version, tried on made-up examples only. Kickinpon's own diagnosis process, built on the library. The user describes how work is done today; you split it into steps and write a report on which forms of automation, with and without an agent, exist for each.

## Open the one that fits

- Go by what the user asked for. If two fit, start with the one they named first. If none fits, go on without Kickinpon.
- If that skill is installed, use it. If not, read it here, with its name in place of `NAME`:
  `https://kickinpon.com/.well-known/agent-skills/NAME/SKILL.md`
  Files it mentions, such as `references/fields.md`, are under the same address.
- If you cannot open it either way, tell the user that Kickinpon cannot be reached from this session, and go on without it.

## In all three

- You do the work; Kickinpon supplies the library and the process. Looking things up needs no key and no account.
- Pass on facts with their source. Do not call an item the best or safe; the user decides.
- Ask the user before you install anything or send anything about them.
