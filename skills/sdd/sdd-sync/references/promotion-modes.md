# Step 3 modes: reconciling the design delta

Read from `/sdd-sync` Step 3 once `DOC_UNIT` is resolved; run only the section that matches.

## When `DOC_UNIT = use-case` (living documents per use case — only if the profile declares it; the default is `story`)

`/sdd-design` produces the **complete** `flows/<slug>.md`, with its `sequenceDiagram`
inline. With no global model to merge, the flow is **replaced whole** in the living
docs. The only real reconciliation that survives is the canonical `api.yaml`, which is
genuinely cumulative.

**Identity keys & duplicate guard (run BEFORE writing).** Every living entity has a
stable key: the flow = `use_case` (slug of `flows/*.md`), the endpoint = `path`+method /
`operationId` in `api.yaml`. Before writing anything, check each delta flow against the
unit's living docs:

- If the delta's `use_case`/`operationId` **already exists** → it's a modification:
  replace it **in place** (steps below). Correct, not a duplicate.
- If the delta brings a **new** `use_case`/`operationId` but its `entrypoint`+`command`
  (or the event, for non-REST triggers) **matches an existing living flow** → **STOP**:
  it's a duplicate (`/sdd-design` gave a different name to a flow that already existed).
  Don't write. Report the clash and ask for the delta to be corrected so it reuses the
  current slug/operationId, or use `/sdd-refine` on the design. Never resolve the clash by
  creating `<slug>-v2.md`.

**Resolve the documentation unit, not the "module".** A flow's destination is
`DOCS_UNIT_FLOWS` = `<unit>/flows/<slug>.md`, where the unit is the code root the flow
documents. Hard rule: **documentation lives next to the code it describes.** If the
handler lives in a lib, its flow goes to `libs/<lib>/docs/flows/`, not under
`apps/<app>/docs/`. When the destination isn't obvious, resolve it by the real location
of the `command`'s class.

For each affected unit (identified in `design.md`; if ambiguous → ask, don't guess):

1. **Canonical OpenAPI** (convention under `DOCS_MODULE` — `<DOCS_MODULE>/<module>/api.yaml`):
   the merge is this artifact's promotion rule, stated in
   `~/.agents/contracts/artifacts/api-contract/CONTRACT.md` under `## Guarantees`. Follow
   it: keep a copy of the previous canonical file, merge the delta into the canonical one
   without touching what the delta doesn't carry and without changing its `info.title`,
   then classify the change through `CONTRACT_DIFF.run` (`<old>` = previous canonical,
   `<new>` = new canonical). Record the verdict in the PR body: **non-breaking** (in-place
   evolution) or **breaking** (→ flag that it warrants a `/vN` path version; don't version
   automatically). If the port is unbound → compare manually.

2. **Flows** (`DOCS_UNIT_FLOWS` = `<unit>/flows/<slug>.md`), for each
   `docs/flows/<slug>.md` in the delta:
   - Doesn't exist → create it as is.
   - Exists → **replace it whole**, keeping the living file's `introduced_by` and
     setting `last_modified_by` = this item. Git keeps the previous version; never
     create `<slug>-v2.md`.
   - `status: deprecated`/`removed` → mark it in the frontmatter, don't delete the file.
   - The frontmatter's keys are whatever the `flow-md` contract's floor declares —
     `<STACK_REFS>/references/flow-template.md` when a stack pack overrides it. This skill
     promotes the document, it does not police its shape. A key the floor doesn't define
     is the floor's problem, or the diagram gate's.

3. **Unit README** (`DOCS_UNIT_README`): update the use case table (add the new flow's
   row) and, **if the story added or removed components**, the ` ```mermaid ` block of
   the component `flowchart`. Don't rewrite it whole on every story.

4. **Validate the diagrams:** call the `DIAGRAM_CHECK.run` port. It verifies every
   identifier in every Mermaid block names a real symbol in the code. If it fails,
   **don't close the story**: the diagram names something that doesn't exist, and
   that's exactly what the gate is there to catch. If the port is unbound → manual
   review.

The original delta stays in the story folder as a point-in-time record — it travels to
`work/done/` in Step 5.

## When `DOC_UNIT = story` (default — copy Markdown artifacts as is)

For each file under `work/active/spec-<number>/docs/`:

1. Identify the affected app and module from `design.md` (and `context.md` if
   needed). If it is ambiguous → ask the user, do not guess.
2. Resolve the destination from `DOCS_MODULE` (folder pattern):
   - Artifact of one app's module → `<DOCS_MODULE>/<module>/<artifact>.md`
   - Cross-cutting artifact (libs, more than one app) → `docs/<module>/<artifact>.md` at the repo root
3. **Copy** (don't move) the artifact to its destination:
   - Destination does not exist → create it (create the folder tree as needed).
   - Destination exists → the new version supersedes: overwrite it, and record
     in the PR body that the module docs were updated by this story.
4. The original stays inside the story folder as a point-in-time record — it
   travels to `work/done/` in Step 4.
