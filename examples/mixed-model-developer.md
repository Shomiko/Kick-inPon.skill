# AI use review: a developer who mixes models

> Made-up example. The person, the tools and all numbers are invented. The library entries are real, looked up on 2026-12-25.

## 1. In short

- You pay for two things: a monthly plan for Agent A, and pay-per-use credit for Agent B.
- You said you opened Agent A about twice this month. Agent B does the same kind of work.
- In Agent B, nearly all work went to Model L, the one you use for hard bugs. Writing tests and updating dependencies went there too.
- Three bug fixes began with Model S and ended with Model L.
- Updating dependencies is the same fixed routine each week. A small program could do most of this; it needs someone who can write one. You write code, so that can be you.

## 2. Inventory

One person, builds web shops for clients.

| Tool | What for | Where it runs | How it is paid | Evidence |
| --- | --- | --- | --- | --- |
| Agent A | coding | command line | subscription, 20 dollars a month | user's word |
| Agent B | coding | editor extension | pay per use, about 60 dollars a month | records, split by model and conversation |

Which work goes to which model:

| Work | Tool | Model | How it is paid | Evidence |
| --- | --- | --- | --- | --- |
| fix bugs | Agent B | Model L; three times Model S first | pay per use | records |
| write unit tests | Agent B | Model L | pay per use | records |
| update dependencies | Agent B | Model L | pay per use | records |
| write release notes | Agent B | Model S | pay per use | records |
| small edits | Agent A | the tool's default | subscription | user's word |

The records do not say what a conversation was for. With your consent the agent read the titles of all 28 conversations and sorted them. The sorting is the agent's.

## 3. Measured use

Agent B, 30 days, 28 conversations, 5,180,000 tokens. The reader for this record format was tried on made-up samples only: compare the total with Agent B's own usage page.

| Work | Conversations | Model L | Model S |
| --- | --- | --- | --- |
| fix bugs, one model | 9 | 2,214,000 | 0 |
| fix bugs, Model S first | 3 | 414,000 | 372,000 |
| write unit tests | 8 | 992,000 | 0 |
| update dependencies | 4 | 1,020,000 | 0 |
| write release notes | 4 | 0 | 168,000 |

Agent A was not counted: you did not agree to reading its records.

## 5. Recurring tasks and steps

| Task | Step | Kind |
| --- | --- | --- |
| update dependencies | find outdated packages, raise versions, run the tests | deterministic |
| update dependencies | decide what to do when a test fails | judgement |
| write release notes | collect merged pull requests | deterministic |
| write release notes | write the text | judgement |
| fix bugs, write tests | the work itself | judgement |

## 6. Suggestions

- **Update dependencies: small program.** The five entries the library returned do not do this step. Input: the project's package list. Output: the raised versions and the test result. The model would then read only the failing tests.
- **Collect changes for release notes: exists.** [Changesets GitHub Action](https://github.com/changesets/action), MIT license. Its source describes versioning packages, managing release pull requests and publishing to npm. To check: it works from change notes added to each pull request, so it changes how you work; whether it needs a paid plan is not stated in the entry.
- **Two paid tools for the same work.** Agent A and Agent B are both used for coding; you say Agent A was opened about twice.

## 7. Prices

The tools in this example are invented, so there are none. A real report lists each price with its date and source link.

## 8. Estimated savings

| Part | Share of current use | Replaced by | Estimated saving |
| --- | --- | --- | --- |
| update dependencies | 1,020,000 of 5,180,000 tokens, about 20% of Agent B | a small program, except failing tests | up to about 20% of Agent B's tokens |

**Basis:** token counts from section 3. How often tests fail is not known, so this is the upper end.

Estimate only, based on the parts this audit found. New needs may use what is saved, so the actual result depends on your use. For reference.

## 9. How to measure a change

- **The program:** run the same count again after 30 days and compare the row "update dependencies".
- **Model S for unit tests:** no record shows whether it would do. Take one piece of code, ask both models for the tests, once each, and write down the cost, whether it was finished, and how many corrections it took. You decide from that.

## 10. What was sent

To search the library: "Update outdated dependencies", "Write release notes from merged pull requests". You declined the report at the end, so nothing else was sent.
