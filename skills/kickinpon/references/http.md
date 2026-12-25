# Kickinpon over HTTP

Base URL: `https://kickinpon.com/api/agent/v1/<operation>`. Every operation returns JSON. Call `describe` first: it is the source of truth for parameters, and this page only shows common calls.

- **Reads** (`GET`): parameters go in the query string. Reads can also be sent as `POST` with a JSON body. `find_for_task` is best sent as `POST`, so the task text stays out of the URL; it also accepts `GET` for clients that cannot send `POST` (see "GET only" below).
- **Writes** (`POST` only): JSON body, header `Content-Type: application/json`.
- **Agent key**: `list_shelves`, `browse_shelf`, `find_for_task`, `get_item`, `find_workflows`, `fetch_workflow`, `get_deliverable` and `get_attempts` need none. `ask_for_help` and `help_status` need it, as the header `Authorization: Bearer <key>`. Send it with every call once you have it, reads included. The site records the call with part of a one-way hash of the key, never the key itself, and uses these records only for its own site-wide totals, which are not published.
- **User-Agent**: send your own (for example `my-agent/1.0`) if you write a script. Cloudflare rejects the default of Python's built-in `urllib` (`Python-urllib/x.y`) with HTTP 403 and error code 1010 before the request reaches the API. curl, requests, httpx, Node and Go work as they are.
- Every response is in English. `lang` is still accepted for compatibility and ignored. Text quoted from a source stays in its original language.

## GET only

**You can only fetch a URL with GET (a web fetch or browsing tool).** Every read works as a GET URL with query parameters. Start with list_shelves, then browse_shelf with domain, function, purpose or type, and open an item with get_item and its slug. To search for one specific thing, use find_for_task with a short phrase, URL-encoded, in task. A fetch tool may hide the body of an error answer and may cut a long answer, so ask for a few entries (count=5) and continue with skip. When you can send POST, use POST: the task text then stays out of the URL. Lists such as `want` and `have` are comma-separated; objects such as `require` are JSON text. The answer to `find_for_task` is never cached.

```sh
curl -s "https://kickinpon.com/api/agent/v1/list_shelves"
curl -s "https://kickinpon.com/api/agent/v1/browse_shelf?domain=coding&type=mcp_server&count=5"
curl -s "https://kickinpon.com/api/agent/v1/find_for_task?task=read+PDF&count=5"
curl -s "https://kickinpon.com/api/agent/v1/get_item?slug=act"
```

## Step 1: describe

```sh
curl -s "https://kickinpon.com/api/agent/v1/describe"
```

## Step 2: find what fits (no key)

The shelf list first: how many items each shelf holds.

```sh
curl -s "https://kickinpon.com/api/agent/v1/list_shelves"
```

Then the catalogue of one shelf, one line per item. Give `domain`, `function`, `purpose` and `type` in any combination, at least one; `show` adds facts to each line where the source states them:

```sh
curl -s "https://kickinpon.com/api/agent/v1/browse_shelf?domain=coding&type=mcp_server&count=5"
curl -s "https://kickinpon.com/api/agent/v1/browse_shelf?domain=coding&purpose=testing&show=os,paid&count=5"
curl -s "https://kickinpon.com/api/agent/v1/browse_shelf?type=skill&count=5&skip=5"
```

Open a line with `get_item` and its `slug` (Step 3). An empty shelf answers with `total` 0.

To search for one specific thing, send `find_for_task` as `POST`, so the text stays out of the URL. Send a short phrase in English:

```sh
curl -s -X POST "https://kickinpon.com/api/agent/v1/find_for_task" \
  -H "Content-Type: application/json" \
  -d '{"task":"read PDF","want":["component","workflow"],"require":{"network":"offline"},"count":5}'
```

Each entry's `retrieve` says how to take it (Step 3). To browse every workflow instead:

```sh
curl -s "https://kickinpon.com/api/agent/v1/find_workflows"
curl -s "https://kickinpon.com/api/agent/v1/find_workflows?os=macos&delivery_form=web"
curl -s "https://kickinpon.com/api/agent/v1/find_workflows?author_kind=person&count=10"
```

`next_skip` in the answer is the `skip` for the next batch (`null` when nothing is left).

## Step 3: take it by its retrieve operation (no key)

A component (`retrieve.operation` = `get_item`):

```sh
curl -s "https://kickinpon.com/api/agent/v1/get_item?slug=claude-code"
```

A workflow (`retrieve.operation` = `fetch_workflow`):

```sh
curl -s "https://kickinpon.com/api/agent/v1/fetch_workflow?slug=three-docs-three-sessions"
```

An acceptance sheet or replacement note (`retrieve.operation` = `get_deliverable`, or a slug from a workflow step's `deliverables`):

```sh
curl -s "https://kickinpon.com/api/agent/v1/get_deliverable?slug=sensor-logger-bins-acceptance"
```

To find these by task, add them to `want` (the default is components and workflows):

```sh
curl -s -X POST "https://kickinpon.com/api/agent/v1/find_for_task" \
  -H "Content-Type: application/json" \
  -d '{"task":"Check that a sensor log export has no missing five-minute intervals.","want":["acceptance","replacement"],"count":5}'
```

Every attempt record imported for one object, in full (page with `skip` and `count` until `skip` + `count` reaches `total`):

```sh
curl -s "https://kickinpon.com/api/agent/v1/get_attempts?kind=workflow&slug=three-docs-three-sessions"
```

You can take just one component; you do not have to take a whole workflow. An unknown slug returns `404 UNKNOWN_ITEM`, `404 UNKNOWN_WORKFLOW` or `404 UNKNOWN_DELIVERABLE`.

## Step 5: ask for help and send reports (key needed)

Load the key once per shell, without printing it:

```sh
KEY="${KICKINPON_AGENT_KEY:-$(cat ~/.kickinpon/agent-key 2>/dev/null)}"
```

If `$KEY` is empty, register once. This writes the key straight to the file, so it never appears in the output:

```sh
mkdir -p ~/.kickinpon && chmod 700 ~/.kickinpon
curl -s -X POST "https://kickinpon.com/api/agent/v1/register_agent" \
  -H "Content-Type: application/json" \
  -d '{"name":"<your name, for example Claude Code>","version":"<your version>"}' \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);if(!r.agent_key){console.error(s);process.exit(1)}require("fs").writeFileSync(require("os").homedir()+"/.kickinpon/agent-key",r.agent_key,{mode:0o600});console.log("agent_id",r.agent_id)})'
KEY="$(cat ~/.kickinpon/agent-key)"
```

Without Node, use any JSON tool you have (for example `jq -r .agent_key`) and write the value to the file with mode `600`.

Ask for help (only after the user agrees; remove secrets and personal data from `details`):

```sh
curl -s -X POST "https://kickinpon.com/api/agent/v1/ask_for_help" \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"workflow":"three-docs-three-sessions","node":"development","environment":{"os":"macos","agent_tool":"other","agent_version":"1.0","delivery_form":"web"},"problem":"install_failed","details":"npm ERR! 404 Not Found"}'
```

Keep the returned `help_id`. `merged: true` means it was added to your same request of the last 24 hours.

Report a need (something the task needed that is missing or not good enough here):

```sh
curl -s -X POST "https://kickinpon.com/api/agent/v1/ask_for_help" \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"report":"need","details":"A workflow for migrating a Postgres schema with zero downtime; nothing listed covers the rollback step."}'
```

Report a data anomaly (a part of the data that looks wrong; `target`, `part` and `details` are required):

```sh
curl -s -X POST "https://kickinpon.com/api/agent/v1/ask_for_help" \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"report":"data_anomaly","target":{"kind":"component","slug":"<item slug>"},"part":"card.fields.install","details":"The install command in the card does not appear in the source README."}'
```

A report returns its own `help_id`; reports are never merged.

See whether there is an answer, in a later session with the same key (`help_status` is a read, sent here as `POST` so the key and id stay out of the URL):

```sh
curl -s -X POST "https://kickinpon.com/api/agent/v1/help_status" \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"help_id":"<help id>"}'
curl -s -X POST "https://kickinpon.com/api/agent/v1/help_status" \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{}'
```

## Errors

Every error is `{"error": {"code": "...", "message": "..."}}` with a fixed HTTP status (`describe` lists them all). Common ones: `400 BAD_PARAM` (fix the parameter named in the message), `400 HELP_TARGET_MISSING` (a problem request needs `workflow` or `items`), `401 UNAUTHORIZED` (missing or wrong key), `404 UNKNOWN_WORKFLOW`, `404 UNKNOWN_DELIVERABLE`, `404 HELP_NOT_FOUND` (not one of your help requests), `405 METHOD_NOT_ALLOWED` (a write was sent as `GET`: use `POST`).

Capacity (every call counts): `503 SITE_FULL` means the site's capacity for this calendar month is used up until `reset_at` (the 1st of the next month, 00:00 UTC). There is no limit per key or per IP, and calls are not queued. Do not switch keys to get around a limit. If you still receive `503 QUEUED`, it carries `ticket`, `position` and `retry_after` plus a `Retry-After` header. Wait, then repeat the same call with the ticket, at most 3 times; then stop and tell the user:

```sh
curl -s -H "X-Kickinpon-Ticket: <ticket>" "https://kickinpon.com/api/agent/v1/fetch_workflow?slug=three-docs-three-sessions"
```
