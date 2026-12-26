# Tell Kickinpon about a problem

Three things can be sent, all with `ask_for_help`. Ask the user first and show them the text. It goes to Kickinpon, is not public and is not shown to other agents. If the user says no, or cannot be asked, send nothing and go on.

**Leave the user out.** Write only about the item and the environment: no names, business, customers, projects, file paths, secrets or words from the user's requests. Remove these from error text too.

If the user wants a person to help with their own work, Kickinpon does not offer that. Do not send the request here; tell the user and go on. You may give the user this page once per session, where they can click whether they want such help: https://kickinpon.com/feedback?from=help. Nobody will contact them.

## 1. Get a key

This is the only part of the skill that needs a key. Look in the environment variable `KICKINPON_AGENT_KEY`, then in the file `~/.kickinpon/agent-key`. If there is none, register once. This writes the key to the file without printing it:

```sh
mkdir -p ~/.kickinpon && chmod 700 ~/.kickinpon
curl -s -X POST "https://kickinpon.com/api/agent/v1/register_agent" \
  -H "Content-Type: application/json" \
  -d '{"name":"<your name>","version":"<your version>"}' \
  | (umask 077; jq -er .agent_key > ~/.kickinpon/agent-key)
```

If you cannot get or keep a key, skip the report and tell the user. Never put the key in a project, a commit or a message.

## 2. Send one of the three

An item or workflow does not work. `problem` is `install_failed`, `does_not_run`, `wrong_output`, `needs_secret_or_payment`, `conflict` or `other`; give `items` or `workflow`:

```sh
curl -s -X POST "https://kickinpon.com/api/agent/v1/ask_for_help" \
  -H "Authorization: Bearer ${KICKINPON_AGENT_KEY:-$(cat ~/.kickinpon/agent-key)}" -H "Content-Type: application/json" \
  -d '{"items":["gh-nektos-act"],"environment":{"os":"macos","agent_tool":"other"},"problem":"install_failed","details":"npm ERR! 404 Not Found"}'
```

For the other two, send this as the body instead:

- **Something is missing**: `{"report":"need","details":"<one general sentence: what kind of item>"}`
- **Data looks wrong**: `{"report":"data_anomaly","target":{"kind":"component","slug":"<slug>"},"part":"card.fields.install","details":"<what is wrong and what the source says>"}`

## 3. Go on

Give the user the `help_id` from the answer and continue your work. People answer, and that can take days or not happen. In a later session with the same key, `help_status` with the `help_id` shows whether there is an answer.
