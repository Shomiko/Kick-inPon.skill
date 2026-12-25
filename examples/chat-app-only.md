# AI use review: someone who uses chat apps only

> Made-up example. The person, the tools and all numbers are invented. The library entries are real, looked up on 2026-12-25.

## 1. In short

- You pay for two chat apps, B and C, 20 dollars a month each.
- You use B every day. You said you open C about once a week, for the same kind of letters you write in B. C renews on 3 January, B on 21 January.
- You said you have never reached a limit in either app.
- Joining the weekly spreadsheets into one takes you the longest, and it is the same each time. A small program could do this; your agent can write it, and the message to send is in this report.
- Turning a recorded meeting into notes is something existing apps do. One is named in section 6.

## 2. Inventory

Office manager in a small practice; the only person there who uses AI tools.

| Tool | What for | Where it runs | How it is paid | Evidence |
| --- | --- | --- | --- | --- |
| Chat app B | letters, spreadsheets, meeting notes | web | subscription, 20 dollars a month, renews on 21 January | user's word |
| Chat app C | letters | phone | subscription, 20 dollars a month, renews on 3 January | user's word |

Which work goes to which model:

| Work | Tool | Model | How it is paid | Evidence |
| --- | --- | --- | --- | --- |
| letters | B, sometimes C | the tool's default | subscription | user's word |
| join weekly spreadsheets | B | the tool's default | subscription | user's word |
| notes from a recorded meeting | B | the tool's default | subscription | user's word |

This review ran in a chat window, so nothing was counted. Everything here rests on what you said.

## 5. Recurring tasks and steps

| Task | How often | Step | Kind |
| --- | --- | --- | --- |
| letters | daily | write the text | judgement |
| weekly spreadsheets | weekly | join several files with the same columns | deterministic |
| meeting notes | twice a month | turn speech into text | deterministic |
| meeting notes | twice a month | pick out what was decided | judgement |

## 6. Suggestions

Nothing was counted, so there are no shares to put these in order by. The one that takes you the longest comes first.

- **Join spreadsheets: small program.** Input: the week's files. Output: one file. A message you can send to an agent that can run programs on your computer:

  > Write a small program for this step: join several spreadsheets with the same columns into one. The input is a folder with the week's files. The output is one new file. It must not change anything else. Test it on one real example, show me the result, and tell me how to run it.

  To check it: run it on a week you already joined by hand, and compare. The library also has [excel-mcp-server](https://github.com/haris-musa/excel-mcp-server), MIT license, which creates and edits spreadsheets for an agent. It has to be installed and connected to an agent, which a chat window alone cannot do. There is no record of anyone having tried it.
- **Speech into text: exists.** [anarlog](https://github.com/fastrepl/anarlog), MIT license, a desktop app. Its source describes recording and transcription on the device, with optional summaries. It is listed as free with paid parts. To check: whether it runs on your computer, and whether your practice allows recording. There is no record of anyone having tried it.
- **Letters: leave as is.** Writing is the model's work.
- **Two paid tools for the same work.** Both apps are used for letters. You decide; the facts are:

  | App | Cost | Used | Renews | Where the plan is changed or cancelled |
  | --- | --- | --- | --- | --- |
  | B | 20 dollars a month | every day, by your word | 21 January | the billing page of the account |
  | C | 20 dollars a month | about once a week, by your word | 3 January | the billing page of the account |

## 9. How to measure a change

For one month, note each time you open C and what for. For the spreadsheets, note the minutes one week takes now and the minutes it takes after a change.

## 10. What was sent

To search the library: "Merge several Excel files into one", "Turn meeting audio into notes". Nothing else.
