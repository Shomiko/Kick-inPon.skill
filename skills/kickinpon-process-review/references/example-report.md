# Business process review: from quote to payment

> Example. The company, the people and every number are invented. The items in section 5 are real entries of the library.

> This report was made with a development version of the Kickinpon business process review. It has been tried on made-up examples only, not yet on a real business.

## 1. How it works now

A workshop with about 40 people makes parts to order. Customers ask for prices by chat or email, and each salesperson quotes from their own spreadsheet. The owner agrees to low prices by word of mouth. The driver brings signed paper delivery notes back every few days, and the accountant invoices from them, often asking sales what price was agreed. Each salesperson remembers their own customers' payment terms. Last month 11 invoices turned out to be overdue. Suppliers are paid after the warehouse confirms the goods.

What the owner wants: to know where the money is stuck.

## 2. Main line

Money, because the owner asks where the money is stuck. Data, approval and goods are checked at every step.

## 3. Steps

| Step | Status | Where it breaks | Not stated |
| --- | --- | --- | --- |
| Quote | broken | Money: the agreed price cannot be looked up later. Approval: low prices are agreed by word of mouth. | How many quotes a month |
| Delivery | broken | Data: paper notes arrive days later, so invoices go out late. | Whether delivered quantities are checked |
| Invoice | broken (inferred) | Data: the accountant has to ask for the price, so it is probably not on the delivery note. | Whether orders have a number |
| Collect payment | broken | Money: overdue invoices are noticed late. Data: terms are kept in people's heads. | Who may allow a later date |
| Pay suppliers | works | Goods are confirmed before payment. | Whether the confirmation is written down |

## 4. Forms of automation

| Step | Without an agent | With an agent | What the agent changes | Who confirms |
| --- | --- | --- | --- | --- |
| Quote | One quote form with a number; low prices approved in an app | Reads inquiries in any format, finds earlier prices, drafts the quote | Newly possible | Sales sets the price; the owner approves low ones |
| Delivery | Signature on a phone, or a photo of the signed note on the same day | Reads the photo, matches it to the order, marks different quantities | A level up | The accountant checks the marked ones |
| Invoice | Invoice filled from the order by its number | Compares quote, order and delivery note, drafts the invoice | A level up | The accountant checks and issues it |
| Collect payment | Terms kept in one list, automatic reminder on the due date | Drafts a reminder that fits the customer's history, gathers disputed orders | A level up | Sales reads it before it goes out; the owner allows a later date |
| Pay suppliers | Order, receipt and invoice matched by number | Suggests matches where numbers are missing and says what differs | Newly possible | The warehouse confirms the goods; the accountant pays |

The forms without an agent come from the agent's general knowledge, not from Kickinpon's records.

You may use either form, both, or neither and leave the step to people.

## 5. Examples in the library

None of these was tried with your data.

| Step | Example | What its source says | Check before use |
| --- | --- | --- | --- |
| Quote | `gh-suzheng-k2f-p-skills-business-k2f-quotation-a7be75a5` ([source](https://github.com/suzheng/k2f/blob/761249a8cecd6d48b099bbbec07fd2f50ad990d0/skills/business/k2f-quotation/SKILL.md)) | Creates sales quotations from scope notes, line items, rates and terms | It does not mention looking up earlier prices; the library has no license on record |
| Delivery | `mcp-io-github-xberg-io-xberg` ([source](https://github.com/xberg-io/xberg)) | Extracts text and tables from documents, scanned images included | It reads the note but does not match it to an order; MIT license; cost not stated |
| Invoice | No example in the library yet | | |
| Collect payment | `gh-anthropics-knowledge-work-plugins-p-small-business-skills-invoice-chase-df19c51f` ([source](https://github.com/anthropics/knowledge-work-plugins/blob/cda82fc853026cda5cfac488ea6d931cf5c89859/small-business/skills/invoice-chase/SKILL.md)) | Drafts reminder emails for overdue invoices from the ledger | Whether it works with your accounting software; the library has no license on record |
| Pay suppliers | No example in the library yet | | |

## 6. What was sent

Phrases sent to kickinpon.com to search:

- draft a sales quote from an inquiry
- extract text from scanned documents
- draft an invoice from an order and a delivery note
- remind customers about overdue invoices
- match supplier invoices to purchase orders

Shelves browsed: sales, supply_chain, finance.

## 7. Consult a professional

This report only arranges what you wrote and shows which forms of automation exist. It is not professional advice. Before you decide, consult a professional in business processes; for tax, accounting, contracts or employment, consult an accountant or a lawyer.
