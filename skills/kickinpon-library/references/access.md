# When a call does not get through

- **You can only open URLs** (a web fetch or browsing tool): every read also works as a plain GET address, `find_for_task` included: `https://kickinpon.com/api/agent/v1/find_for_task?task=read+PDF&count=5`. Lists are comma-separated; `require` is JSON text, URL-encoded. Ask for few entries, because such tools often cut long answers. Use POST when you can: it keeps the search words out of the address.
- **HTTP 403 with code 1010**: Cloudflare turned away the default name of Python's urllib. Send your own `User-Agent`, for example `my-agent/1.0`.
- **The sandbox refuses the host**: ask the user to allow `kickinpon.com` (HTTPS, port 443). If they cannot, go on without Kickinpon.
- **`BAD_PARAM`**: the answer names the parameter and usually the allowed values. Correct it and call again.
- **An `UNKNOWN_...` error**: the slug is wrong or the entry is gone. Find it again on its shelf or by search.
- **`SITE_FULL`**: the site's capacity for this month is used up until `reset_at`. Tell the user the date and go on without Kickinpon.
- **Another error with `retry_after` or `retry_after_seconds`**: wait that long and repeat the call, at most 3 times. If the answer holds a `ticket`, send it along. Then stop and tell the user.
- **Any other failure**: try once more, then tell the user and go on without Kickinpon.

To add Kickinpon as MCP tools instead: [mcp.md](mcp.md).

For an operation or parameter not covered in this skill, `https://kickinpon.com/llms.txt` is the shorter overview and `describe` the full manual.
