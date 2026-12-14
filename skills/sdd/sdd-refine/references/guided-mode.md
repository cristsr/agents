# Guided mode: section-by-section review

Read from `/sdd-refine` PHASE 3B, only when the input has no change description.

Read the artifact. Review **one section at a time** in this order:

### For spec.md:
1. The framing block (User Story / Defect / Technical Debt / Incident / Maintenance)
2. Acceptance Criteria — review them one by one: show each AC's text and ask whether it's correct
3. Technical Context (if the section exists)
4. Out of Scope (if the section exists)

The routing sections (`tier`, `build_mode` and their rationales) are skipped — they are
`/sdd-route`'s.

> Note: when refining `spec.md`, there is no external AC reference to validate against — the ACs themselves are what's being corrected. Apply judgment: flag changes that look like scope creep vs. wording fixes.

### For context.md:

The section names come from `context-template.md`, the same one `/sdd-clarify` and `/sdd-scan`
fill in — review them in the order the template lists them:
1. Affected components
2. Entity / persistence model (per the profile's `ORM`)
3. Module registration (providers)
4. Existing DTOs
5. Detected gaps

### For design.md:

Per the `design-md` contract's shape, skipping any section the story omitted:
1. Design Decisions (only if present)
2. Cross-Service Flow (the summary — the diagram itself is refined with
   `/refine diagram`)
3. Module Components
4. Global Architecture Impact — **structural**: `/sdd-sync` reads this section to decide
   whether to invoke `/sdd-docs`. If the refinement adds or removes a module, an
   integration or an actor, this is the section that has to change with it
5. Contracts per Service (business description of the endpoints)
6. Data Modeling (only the table name and the link — the full detail is refined
   with `/refine data-model`)

> Schemas (fields, types, validations) and response codes no longer live in
> `design.md` — use `/refine api` for those changes. Neither does the persistence
> entity or the migration — use `/refine data-model`.

### For the contract (target = api):
1. `info` (contract title, description)
2. Per path: request schema (fields, types, `required`)
3. Per path: response schemas and HTTP codes
4. `components.schemas` shared between paths

> If `plan.md` already exists and a field name or a path changes, warn in PHASE 4 —
> the generated DTOs will stop matching.

### For the flow artifact (target = diagram):
1. The whole diagram (a single `DIAGRAM_FORMAT` block — review it at once, not by
   sub-sections). With `DOC_UNIT = use-case` the block is inline in the
   flow's own `.md`, and its surrounding prose is part of the same review

### For data-model.md (target = data-model):
1. Per entity: the `ORM` entity's fields (name, type, decorators)
2. Per entity: the migration's columns (they must match the fields 1:1)

> If `plan.md` already exists and a field name changes, warn in PHASE 4 —
> the generated entity/migration task will stop matching.

### For research.md (target = research):
1. Per decision: context and options evaluated
2. Per decision: chosen option and reason (tied to an AC or to the constitution)

> If refining research changes the chosen option and that affects a field or flow,
> warn in PHASE 4 that the contract and `data-model.md` must stay consistent, and that if
> `plan.md` already exists it has to be regenerated.

### Per section:
1. Show the **ACs from spec.md** that justify or constrain this section (1–3 lines max, inline), then show the current content of the section
2. Ask via `AskUserQuestion`: `question: "Is this section correct?"`,
   `header: "Section"`, options `"Yes, it's correct"` / `"I need to adjust something"`.
   If the user picks "I need to adjust something" (or uses "Other" to describe the
   change directly), continue the exchange in plain text to capture exactly
   what to change — `AskUserQuestion` only gates the yes/no decision, not the
   content of the edit itself.
3. If changes: check the proposed change against ACs (Rule 5 in `refine-guide.md`) before applying; apply with Edit, show diff, continue to next section
4. If correct: move to next section immediately
5. **Maximum 5 sections per session.** If more sections exist, summarize and ask
   via `AskUserQuestion` (`header: "Continue"`, options `"Yes, on to the next section"` /
   `"No, that's enough for now"`).

After all sections reviewed → go to PHASE 4.
