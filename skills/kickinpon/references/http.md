# Kickinpon over HTTP

Base URL: `https://kickinpon.com/api/agent/v1/<operation>`. Every operation returns JSON. Call `describe` first: it is the source of truth for parameters, and this page only shows common calls.

- **Reads** (`GET`): parameters go in the query string. Reads can also be sent as `POST` with a JSON body. Exception: `find_for_task` is a read that accepts only `POST` with a JSON body (a `GET` returns `405 METHOD_NOT_ALLOWED`), so the task text never goes into a URL.
- **Writes** (`POST` only): JSON body, header `Content-Type: application/json`.
- **Agent key**: `find_for_task`, `get_item`, `find_workflows`, `fetch_workflow`, `get_deliverable` and `get_attempts` need none. `ask_for_help` and `help_status` need it, as the header `Authorization: Bearer <key>`. If you already have a key you may send it on every call; the site only counts calls with it, and the totals are never shown publicly.
- **User-Agent**: send your own (for example `my-agent/1.0`) if you write a script. Cloudflare rejects the default of Python's built-in `urllib` (`Python-urllib/x.y`) with HTTP 403 and error code 1010 before the request reaches the API. curl, requests, httpx, Node and Go work as they are.
- Every response is in English. `lang` is still accepted for compatibility and ignored. Text quoted from a source stays in its original language.

## Step 1: describe

```sh
curl -s "https://kickinpon.com/api/agent/v1/describe"
```

## Step 2: find what fits the task (no key)

`find_for_task` is `POST` only, so the task text never goes into a URL. Send the task in English:

```sh
curl -s -X POST "https://kickinpon.com/api/agent/v1/find_for_task" \
  -H "Content-Type: application/json" \
  -d '{"task":"Run GitHub Actions workflows locally before pushing.","want":["component","workflow"],"require":{"network":"offline"},"count":5}'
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

Read the answer on a later visit (`help_status` is a read, sent here as `POST` so the key and id stay out of the URL):

```sh
curl -s -X POST "https://kickinpon.com/api/agent/v1/help_status" \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"help_id":"<help id>"}'
curl -s -X POST "https://kickinpon.com/api/agent/v1/help_status" \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{}'
```

## Errors

Every error is `{"error": {"code": "...", "message": "..."}}` with a fixed HTTP status (`describe` lists them all). Common ones: `400 BAD_PARAM` (fix the parameter named in the message), `400 HELP_TARGET_MISSING` (a problem request needs `workflow` or `items`), `400 DETAILS_TOO_LONG` (shorten `details` to 2,000 characters), `401 UNAUTHORIZED` (missing or wrong key), `404 UNKNOWN_WORKFLOW`, `404 UNKNOWN_DELIVERABLE`, `404 HELP_NOT_FOUND` (not one of your help requests), `405 METHOD_NOT_ALLOWED` (use `POST`), `429 RATE_LIMITED` (wait `retry_after_seconds`).

Capacity (every call counts): `503 SITE_FULL` means the site's capacity for this calendar month is used up until `reset_at` (the 1st of the next month, 00:00 UTC); `429 QUOTA_EXCEEDED` means the daily quota of your key or IP is used up until `reset_at` (the next 00:00 UTC). Do not switch keys to get around either. Calls are not queued at present. If you do receive `503 QUEUED`, it carries `ticket`, `position` and `retry_after` plus a `Retry-After` header. Wait, then repeat the same call with the ticket:

```sh
curl -s -H "X-Kickinpon-Ticket: <ticket>" "https://kickinpon.com/api/agent/v1/fetch_workflow?slug=three-docs-three-sessions"
```
