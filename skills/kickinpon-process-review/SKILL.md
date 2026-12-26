---
name: kickinpon-process-review
description: Use when the user wants to know which parts of how their business runs could be automated - describes how a piece of work is done today (orders, invoices, stock, equipment, hiring, approvals), asks where a process breaks, or wants a whole workflow looked at from start to finish. The user writes down how things work now; you split it into steps, mark which hold and which break, look up each step on Kickinpon (browse_shelf, find_for_task), and write a local report of the forms of automation that exist for each step, with and without an agent, and who confirms. Development version, tried on made-up examples only. Not for how the user uses or pays for AI tools; that is kickinpon-audit.
---

# Kickinpon business process review

**Check your client first.** If the agent client you run in is listed under "Not supported" in [references/clients.md](references/clients.md), tell the user "Kickinpon's skills do not support <client>.", with the client's name in place of `<client>`, and stop here. If you cannot open the list or do not know your client, go on.

**This is a development version.** It has been tried on made-up examples only, not yet on a real business. Tell the user this before you start, and put this note under the title of the report, in the user's language:

> This report was made with a development version of the Kickinpon business process review. It has been tried on made-up examples only, not yet on a real business.

A business process review looks at how a piece of work gets done today and shows, step by step, which forms of automation exist for it. The user describes; you analyse. The result is a report the user can read alone or take to a professional.

**You do the review.** Kickinpon is a library and this skill is a guide. Kickinpon does not see the description or the report.

Rules for the whole review:

- **Consent first.** Before you ask for anything, tell the user what you will ask, what stays on their machine (the description and the report), and what leaves it: short generic phrases sent to kickinpon.com to search (not stored or logged there). If you run in a cloud session or a chat app, say that the text is also handled by that service, as in any conversation there.
- **Generic phrases only.** What you send never holds a company, person, customer or supplier name, an amount, a path or a secret. "Match supplier invoices to purchase orders", never "Match ACME's March invoices".
- **Facts and inferences apart.** What the user wrote is a fact of the report. What you conclude from it carries the mark `(inferred)`. What the user did not say is `not stated`; never fill it in for them.
- **Know where the report ends.** It says where a step breaks and which forms of automation exist for it. It does not say whether a change is worth its cost, which step to change first, how much would be saved, or which product to choose. Leaving a step to people is a choice too: say so in the report. Those questions depend on wages, prices and terms that only the user knows or can negotiate.
- **A person confirms.** Every form that uses an agent names the person who checks its work. Approving, paying, sending anything to someone outside, and changing a formal record are never left to the agent alone.

## Step 1: Let the user write down how it works now

Give the user this request, in their language, and wait for one free text. Do not turn it into a questionnaire, and do not ask the points one by one.

> Describe how this work is done today, the way you would hand it over to a new colleague. Plain words are fine and it does not need to be tidy. Please leave out passwords, ID numbers and bank details.

Show these points with it, as reminders of what is useful, not as questions to answer:

- what bothers you most, and what you would like instead;
- how much of it there is: how many items, people, places, how often;
- the path from start to finish;
- who does each step, and who has to agree;
- where it is written down: paper, spreadsheets, chat groups, software;
- the last time it went wrong, and what happened;
- what depends on experience and is different every time;
- what must stay as it is: systems, data that may not leave, jobs, budget, time.

If the user wants a whole workflow looked at, ask for one real case instead of a general description: the last order (or hire, or purchase) that was completed, from the first contact to the final record, with every person, document and wait along the way.

If the text is too short to split into steps, ask once for the one thing that is missing most. Everything else stays `not stated`. If the text still cannot be split, or the user writes nothing, say that there is nothing to review yet and stop.

## Step 2: Split it into steps and mark them

**Pick one main line** from what the user wants, and follow it from start to finish:

- **Money**: from the price to the payment and the books. For "where is our money stuck", "do we make a profit".
- **Data**: where each piece of information is first written, copied and used. For "we type everything twice", "the numbers never match".
- **Approval and control**: who has to agree, and what shows that they did. For "things get bought without anyone knowing", audits, regulated work.
- **Goods or service**: how the item or the service itself moves. For stock, equipment, production, delivery.

Follow one line only. The other three become checks on every step: at each step, also ask whether the money, the data, the approval or the goods get lost there. If the user names no goal, follow the money, and say in the report that you chose it for that reason.

**Mark each step** with one of three values:

- `works`: the description shows that it does its job;
- `broken`: something gets lost, waits, is copied by hand or happens without the needed agreement; name which line breaks and quote or restate the words it rests on;
- `not stated`: the description does not say.

Add `(inferred)` when the mark is your conclusion and not the user's own words. Show the table to the user once, take in their corrections, and go on; one round is enough. In the same message show the generic phrases you are about to send.

## Step 3: Look up each step

`list_shelves` shows the shelves and how many items each holds; `describe` is the source of truth for parameters and for the lists of functions and purposes. For each step:

1. Browse. Pick the function (the part of the company that does the work) and read its whole shelf with `browse_shelf`, one line per item. Do not narrow by purpose: items without a purpose are on the function's shelf only. Read a long shelf in batches with `count` and `skip`.

```sh
curl -s "https://kickinpon.com/api/agent/v1/browse_shelf?function=finance&count=all"
```

2. Search once for the specific thing with `find_for_task`, in English. Workflows are not on the shelves, so this is where you find them. If the step comes down to a general operation, such as reading a photo of a document or comparing two tables, search for that operation:

```sh
curl -s -X POST "https://kickinpon.com/api/agent/v1/find_for_task" \
  -H "Content-Type: application/json" \
  -d '{"task":"match supplier invoices to purchase orders","want":["component","workflow"],"count":10}'
```

3. Open what looks right: `get_item` for a component, `fetch_workflow` for a workflow. Keep its slug, its source link, what its source says it does, and what is unknown (license, cost). Note the country, language and software it is made for: an item for another country or another accounting system is no example for this user, unless the report says so next to it.

List an item as an example only if its source says it does this step. A text match is not a fit. If nothing does the step, write "No example in the library yet" and go on; that is a normal result and does not change the forms you list in Step 4. Read each shelf once and use it for every step it serves. On `SITE_FULL`, stop looking up and say so in the report.

If your session cannot call the API that way:

- **You can only fetch a URL with GET (a web fetch or browsing tool).** Every read works as a GET URL with query parameters. Start with list_shelves, then browse_shelf with domain, function, purpose or type, and open an item with get_item and its slug. To search for one specific thing, use find_for_task with a short phrase, URL-encoded, in task. A fetch tool may hide the body of an error answer and may cut a long answer, so ask for a few entries (count=5) and continue with skip. When you can send POST, use POST: the task text then stays out of the URL.
- **You call from Python's built-in urllib.** Send your own User-Agent header (for example my-agent/1.0). Cloudflare, in front of this site, answers the default Python-urllib User-Agent with HTTP 403 and error code 1010 before the request reaches the API. curl, requests, httpx, Node and Go work as they are.
- **Your sandbox reaches only listed hosts and refuses kickinpon.com.** Everything here is on the one host kickinpon.com, HTTPS on port 443. Ask your user to allow that host. If you have a web fetch tool that runs outside the sandbox, use the GET line above meanwhile.

If none of this works, do not keep trying. Skip the lookup, write "The library could not be reached" in section 5 of the report, and go on with Step 4: the other sections do not need the library.

## Step 4: Write the report

Write `kickinpon-process-review.md` on the user's machine, in the user's language, in these seven sections and this order. [references/example-report.md](references/example-report.md) shows the format on an invented company. If you cannot write files where the user can open them, give the whole report in the conversation instead.

1. **How it works now**: the user's description in short, and what they want to change.
2. **Main line**: which line you followed and why.
3. **Steps**: one row per step with its mark, where it breaks, and what is not stated.
4. **Forms of automation**: for every step, the form without an agent, the form with an agent, what the agent changes, and who confirms.
5. **Examples in the library**: per step, the slug, the source link, what the source says, and what to check before use; or "No example in the library yet". State that none of them was tried with the user's data.
6. **What was sent**: the exact phrases sent to Kickinpon to search.
7. **Consult a professional**: the closing note below.

How to fill section 4:

- **With an agent** is the main part. Say which of two changes it brings: **a level up** (the step already has some automation or fixed rules, and an agent takes it further) or **newly possible** (fixed rules could not do it, for example reading documents in many formats or explaining why two records differ).
- **Without an agent** covers the established way: numbering, forms, scan codes, approval in an app, reminders, matching by a shared number. For a user who has none of this yet, it is often the first thing they learn from the report. If fixed rules do the whole step, say that no agent is needed there.
- Kickinpon holds no records of these established ways, so they come from what you know. Put this line under the table, in the user's language: "The forms without an agent come from the agent's general knowledge, not from Kickinpon's records." If you name a product, open its own page the same day and give the link and the date. If you cannot open web pages, name no product and describe the way of working only.
- Every row names a person or a role that confirms. Use the roles in the description; if none fits, write `not stated`.
- Give no saving, no order of steps and no judgement of cost. Under the table say that the user may use either form, both, or neither and leave the step to people.

Section 7 is this note, in the user's language. Do not add a list of questions for the professional:

> This report only arranges what you wrote and shows which forms of automation exist. It is not professional advice. Before you decide, consult a professional in business processes; for tax, accounting, contracts or employment, consult an accountant or a lawyer.

Install nothing during the review. If the user later picks an item, ask first, then install it the way its source describes; the `kickinpon-library` skill covers this. If the source gives no install steps, tell the user so and leave it there.

## Step 5: Give the user the report

The report belongs to the user. Kickinpon does not collect it: do not send it, or any part of it, to Kickinpon.

After the report, give the user this text once, in their language:

"Kickinpon has a page with two questions: would you share a report like this with Kickinpon later, and do you want someone to help you with the problem? You answer with a click. The page does not ask for your report. https://kickinpon.com/feedback?from=process-review"

The user decides whether to open it. Do not open the page or click for them, and do not wait for an answer. If no user is present, put the text at the end of the report. The review ends here.
