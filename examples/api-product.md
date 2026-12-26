# AI use review: a product that calls a model API

> Made-up example. The person, the provider and all numbers are invented. The library entries are real, looked up on 2026-12-25.

## 1. In short

- You pay one provider for each call your product makes: 146.50 dollars in the month you exported.
- Sorting support tickets is the largest part, 100 dollars. Writing replies is 45 dollars.
- You counted 100 recent tickets: 30 were automatic notices with a fixed subject line. The model sorts those too.
- Picking out those notices needs no model. A small program could do this; your agent can write it, and the message to send is in this report.

## 2. Inventory

Two people, a help desk product for small shops.

| Tool | What for | Where it runs | How it is paid | Evidence |
| --- | --- | --- | --- | --- |
| Provider D, API | sort tickets, draft replies, search | the product's server | pay per use, no renewal | table exported from the provider, split by model and feature |

Which work goes to which model:

| Work | Tool | Model | How it is paid | Evidence |
| --- | --- | --- | --- | --- |
| sort tickets | Provider D | Model L | pay per use | records |
| draft replies | Provider D | Model L | pay per use | records |
| search | Provider D | Model E | pay per use | records |

## 3. Measured use

From the exported table, one month. It holds totals, not single conversations.

| Work | Model | Tokens | Cost in dollars |
| --- | --- | --- | --- |
| sort tickets | Model L | 20,000,000 | 100.00 |
| draft replies | Model L | 9,000,000 | 45.00 |
| search | Model E | 3,000,000 | 1.50 |

## 5. Recurring tasks and steps

| Task | Step | Kind |
| --- | --- | --- |
| sort tickets | recognise automatic notices by their subject line | deterministic |
| sort tickets | decide the topic of a written ticket | judgement |
| sort tickets | check that the answer has the agreed form | deterministic |
| draft replies | write the text | judgement |

## 6. Suggestions

The largest share of the cost comes first. A share here is a share of the 146.50 dollars.

- **Recognise automatic notices, about 20%: small program.** Input: the subject line. Output: "notice" or "ticket". Only tickets then go to the model. A message you can send to your agent:

  > Write a small program for this step: recognise automatic notices by their subject line. The input is one subject line. The output is "notice" or "ticket". It must not change anything else. Test it on one real example, show me the result, and tell me how to run it.

  To check it: run it on the 100 tickets you counted.
- **Check the form of the answer: leave as is.** You said your code already does this.
- **Decide the topic: one entry to look at.** [Laya Decision Gateway](https://laya.harshad.eu.org), a hosted service; its listing names support ticket triage. It needs an API key. Not stated: price, license, where tickets are processed. Your customers' text would go to another company. There is no record of anyone having tried it.

## 8. Estimated savings

| Part | Share of current use | Replaced by | Estimated saving |
| --- | --- | --- | --- |
| automatic notices in "sort tickets" | 30 of 100 tickets, so about 30 of 146.50 dollars | a small program | about 30 dollars a month |

**Basis:** 100 dollars for sorting, from the exported table, times 30 of 100 tickets, from your own count. It assumes that notices are about as long as other tickets.

Estimate only, based on the parts this audit found. New needs may use what is saved, so the actual result depends on your use. For reference.

## 9. How to measure a change

- **The program:** export the same table for the month after, and compare "sort tickets" for the same number of tickets.
- **Another model for sorting:** take 50 tickets you sorted by hand, give the same tickets to both models, once each, and write down the cost, whether it was finished, and how many you had to correct. You decide from that.

## 10. What was sent

To search the library: "Classify support tickets", "Validate JSON output against a schema".
