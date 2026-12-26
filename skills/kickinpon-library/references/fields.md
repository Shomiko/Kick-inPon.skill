# What the fields mean

Read this only for a field you do not understand.

**Component (`get_item`)**

- `types`, `type_basis`: what kind of item it is, and where that comes from: `card` (its docs, with a link to the lines), `catalogue` (a model's reading of the source's description), `import_rule` (a fixed rule). Pass `type` to get only the part for one of its types.
- `card`: a model's summary of the item's docs. Each value has `evidence` with a link to the source lines it came from. `not_in_source` means the docs do not say.
- `conditions.paid.kind`: `free`, `paid`, `free_with_paid_parts` (a free way to use it plus paid plans or quotas), `third_party_costs` (the item is free, but it needs another provider's paid service), or null (not stated). The source's own words are in `card.fields.constraints.paid`.
- `off_task_asks`: `[]` means none were found; a card without the field was not checked for them.

**Search result (`find_for_task`)**

- `matched_on`: the field and words that matched. `match`: how many of your words matched. It says nothing about quality and does not change the order.

**Workflow (`fetch_workflow`)**

- `author`: `person` (someone's own workflow), `kickinpon_model` (put together by the named model) or `studio` (put together with AI, model not recorded). Tell the user which.
- `positions` hold the items per work phase; `steps` hold a workflow that runs in order. A workflow has one or the other.
- `deliverables` on a step: slugs of **acceptance sheets** (checks for that step's output) and **replacement notes** (another way to do that step). Open them with `get_deliverable`. Kickinpon has not run them.
- To list all workflows instead of searching, use `find_workflows`.

**`evidence`**: counts of recorded attempts to run the object, passed and failed. `runs` 0 means none were recorded; `unavailable` means the records could not be read. `get_attempts` returns them in full.
