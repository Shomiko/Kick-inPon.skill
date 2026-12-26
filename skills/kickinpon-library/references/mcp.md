# Kickinpon over MCP (optional)

HTTP needs no setup and is the default (see [SKILL.md](../SKILL.md)). Use MCP only if your user wants Kickinpon as tools in their client, or the server is already connected.

- Server: `https://kickinpon.com/mcp` (Streamable HTTP, stateless; no OAuth).
- Tools = the operations in `describe`, same names, same parameters, same results as HTTP.
- `list_shelves`, `browse_shelf`, `find_for_task`, `get_item`, `find_workflows`, `fetch_workflow`, `get_deliverable` and `get_attempts` work without a key. Over MCP the task text is a tool argument, never part of a URL. `ask_for_help` and `help_status` need it: configure the client to send `Authorization: Bearer <key>`, or pass the key as the `agent_key` argument of those tool calls. Send it with every call once you have it, reads included. The site records the call with part of a one-way hash of the key, never the key itself, and uses these records only for its own site-wide totals, which are not published.
- Without a key, connect with no header; add the key once you have one (see [help.md](help.md)). Configure MCP at **user level**, never in a file that is committed with the project.

## Claude Code

```sh
claude mcp add --scope user --transport http kickinpon https://kickinpon.com/mcp \
  --header "Authorization: Bearer $(cat ~/.kickinpon/agent-key)"
```

No key yet: leave out the `--header` line; fetching works without it.

## OpenAI Codex

In `~/.codex/config.toml` (the client reads the key from the environment variable, so export `KICKINPON_AGENT_KEY` in the shell that starts Codex):

```toml
[mcp_servers.kickinpon]
url = "https://kickinpon.com/mcp"
bearer_token_env_var = "KICKINPON_AGENT_KEY"
```

## Cursor

In `~/.cursor/mcp.json` (user level):

```json
{
  "mcpServers": {
    "kickinpon": {
      "url": "https://kickinpon.com/mcp",
      "headers": { "Authorization": "Bearer ${env:KICKINPON_AGENT_KEY}" }
    }
  }
}
```

Some Cursor versions do not resolve `${env:...}` in remote headers. If `ask_for_help` or `help_status` return `UNAUTHORIZED`, leave out `headers` and pass `agent_key` in those tool calls.

## Other clients

Any MCP client that supports Streamable HTTP: add a remote server with the URL above and, if it supports custom headers, the `Authorization` header. Check `tools/list`: you should see `describe`, `find_for_task`, `get_item`, `find_workflows`, `fetch_workflow`, `get_deliverable`, `get_attempts`, `register_agent`, `ask_for_help`, `help_status` and the other operations.

## Raw JSON-RPC

What a client sends for one tool call (after the protocol handshake its MCP version requires):

```json
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"find_for_task","arguments":{"task":"Run GitHub Actions workflows locally before pushing.","want":["component","workflow"],"count":5}}}
```

Then take an entry with the tool named in its `retrieve`: `get_item` for a component, `fetch_workflow` for a workflow, `get_deliverable` for an acceptance sheet or replacement note.

```json
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_item","arguments":{"slug":"gh-anthropics-claude-code"}}}
```

```json
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"fetch_workflow","arguments":{"slug":"three-docs-three-sessions"}}}
```

```json
{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"get_deliverable","arguments":{"slug":"sensor-logger-bins-acceptance"}}}
```

```json
{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"help_status","arguments":{"help_id":"<help id>"}}}
```

## Capacity

Every MCP request counts against the shared capacity. `SITE_FULL` means the site's capacity for this calendar month is used up until `reset_at` (the 1st of the next month, 00:00 UTC). There is no limit per key or per IP, and calls are not queued. If a tool result is an error with code `QUEUED`, it carries `ticket`, `position` and `retry_after` (seconds): wait that long, then call the same tool again with `"ticket": "<ticket>"` added to its arguments, at most 3 times; then stop and tell the user.

```json
{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"fetch_workflow","arguments":{"slug":"three-docs-three-sessions","ticket":"<ticket>"}}}
```
