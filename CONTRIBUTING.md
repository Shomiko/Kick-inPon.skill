# Contributing

Try the AI use review on your own work, tell us where it gave no answer, or fix it. This page says what helps and how a change gets in.

**This repository is public.** Do not post names, companies, amounts, chat text, prompts, file paths, or real usage records, in issues or in pull requests. Describe the kind of work instead: "sort invoices", not whose invoices.

## What you can contribute

| What | Who can do it | How |
| --- | --- | --- |
| Where a tool shows its usage | anyone who uses the tool | [issue form](https://github.com/Shomiko/Kick-inPon.skill/issues/new?template=usage-page.yml) |
| A question the review did not answer | anyone who ran it | [issue form](https://github.com/Shomiko/Kick-inPon.skill/issues/new?template=unanswered.yml) |
| Records the script cannot read, or reads wrongly | anyone; no code needed | [issue form](https://github.com/Shomiko/Kick-inPon.skill/issues/new?template=unreadable-records.yml) |
| A reader for another tool's records | developers | a pull request, see below |
| Better wording or steps in the skill | anyone | a pull request |

A tool, skill or workflow missing from the Kickinpon library goes to [kickinDATA](https://github.com/Shomiko/kickinDATA), not here.

## Run the checks

Node 22.13 or later. There is nothing to install.

```sh
npm test
npm run check
npm run check:vendors
```

`npm run check:live` compares this repository with kickinpon.com. It fails when you change the skill, because the site does not have your change yet. It does not run on pull requests from forks.

## Add a record format

The readers are in [`skills/kickinpon-audit/scripts/more-records.mjs`](skills/kickinpon-audit/scripts/more-records.mjs).

1. Add one entry to `recordFormats`: the tool's name, the folders it uses on each system, `tested`, and a `read` function. The function hands over numbers through `sink`: `answer` (conversation, time, model, tokens), `prompt` and `title`. It never hands over paths, arguments or file contents.
2. Set `tested` to `"real records"` only if you ran it on your own records and the totals agree with what the tool itself shows. Otherwise write `"made-up samples only"`.
3. Add a made-up sample to check AU6 in [`tests/audit.test.mjs`](tests/audit.test.mjs): write the expected totals by hand, and let one conversation change models. Do not use real records, not even shortened ones.
4. Add a row to [`usage-records.md`](skills/kickinpon-audit/references/usage-records.md), with a source link and the date you checked it.

The script has no network code, starts no other program, has no dependencies, and reads no login tokens, cookies or passwords. The checks test the first three.

## How a change to the skill gets in

The files in `skills/` are copies: the originals are served by kickinpon.com, and a scheduled job copies them here every 6 hours. A pull request that changes `skills/` is therefore not merged here. When it is accepted, we put the change into the original with you as co-author (`Co-authored-by`), and it returns here with the next copy. We then link the result in your pull request and close it.

Changes to everything else, such as this page, the forms and the examples, are merged here. The checks in `tests/audit.test.mjs`, `tests/skill.test.mjs` and `tests/lib/` also run on the site's side, so those go in together with the skill.

By contributing you agree that your contribution is under the [MIT license](LICENSE).
