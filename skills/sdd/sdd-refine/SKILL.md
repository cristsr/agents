---
name: sdd-refine
description: >
  Refines one artifact of an open story in place (spec.md, context.md, design.md,
  the OpenAPI contract, the flow artifact, data-model.md or research.md) without
  re-running /sdd-spec, /sdd-clarify or /sdd-design.
  Use when the user says "/sdd-refine spec-XXXX", "refine the spec", "adjust the
  design", "fix the context", "change the schema", "adjust an AC", "fix the api.yaml",
  "ajusta el diseño", "corrige el contexto", "cambia un AC", or has reviewed an
  artifact and wants targeted or guided corrections.
  Do NOT use to regenerate from scratch (use /sdd-spec, /sdd-clarify or /sdd-design),
  to modify plan.md (use /sdd-plan), or to change the tier or build mode (use /sdd-route).
---

# refine

## Overview

Targeted surgery on **one** artifact of an open item, without regenerating it. The
skill that owns each artifact (`/sdd-spec`, `/sdd-clarify`, `/sdd-design`) writes it whole; `/sdd-refine`
edits a section of it in place, keeping everything else — including its language and
its structure — exactly as it was.

Two modes, chosen from the input: **Direct** when the change is described, **Guided**
when it isn't and the artifact is reviewed section by section.

Execute the phases below in order.

**Announce at start:** "Refining <artifact> of spec-<number>."

---

## Parts of a sliced spec

A part id (`spec-0010.2`) is resolved as `~/.agents/contracts/SLICES.md` says. On a spec, `## Slices` is refined like any section: a part that is
`closed` or `synced` is frozen (neither its row nor its criteria change), and the validator
must pass afterwards. On a part id, refine the files in its folder; a criterion is corrected
in the spec's `spec.md`.

---

## Project profile (read first, always)

Read `.agents/profile.yaml` from the project root before anything else, as
`~/.agents/references/project-profile.md` describes: what a missing file means, how a
`null` key falls back, how a port resolves to an adapter, and why every path or command
shown here is only an example the profile overrides. The keys this skill reads are
listed under **Profile keys** in the `Contract` below.

---

## Contract

What this skill needs, what it leaves behind, and what it may not do. **Check every
`Requires` row before PHASE 1** — refining an artifact of a story that is already
closed, or one that doesn't exist, is a redirect, not an edit.

Two artifact names resolve from the profile (docs block) and are used throughout this
document:

- `<api-artifact>` = `docs/api.delta.yaml` if `API_CONTRACT_MODE = delta` (the
  default), otherwise `docs/api.yaml`.
- `<flow-artifact>` = `docs/diagram.md` if `DOC_UNIT = story` (the default),
  or the `docs/flows/*.md` file of the flow being refined if `use-case` — in that mode
  each flow carries its own inline `sequenceDiagram` and there is no `diagram.md`.

**Requires**

| Condition | Check | If it fails |
|---|---|---|
| You are in the project's working directory | `pwd` == `WORKING_DIRECTORY` (absolute path, from the profile) | `cd` there before running anything |
| An item id was given | the input carries an id matching `STORY_ID_PATTERN` | Ask: "Which story? (e.g. spec-1933)" |
| The item is still open | `work/active/spec-<number>/` exists | If it's under `work/done/spec-<number>/`, `/sdd-sync` already closed and archived it: ask whether to reopen the workspace or open a new item — never edit inside `work/done/` |
| At least one artifact exists | `spec.md` (or a legacy `hu.md`), `context.md` or `design.md` is present | Stop: "I couldn't find any artifact. Run `/spec spec-<number>` first." |
| The resolved target exists | the file the PHASE 1 lookup table resolves to is present | Stop naming the skill that produces it — see PHASE 1, Step 2 |

**Produces**

- exactly **one** artifact edited in place, with its language, structure and section
  order preserved; every other artifact of the item byte for byte unchanged
- a coherence report (PHASE 4) naming what downstream artifact the change may have
  invalidated, and a handoff message naming the skill to run next
- **no** silent repair: a misalignment the change introduces is reported, never fixed
  here

**Writes** — one file per invocation, and only one of these

- `work/active/spec-<number>/spec.md` · `context.md` · `design.md`
- `work/active/spec-<number>/docs/`: `<api-artifact>`, `<flow-artifact>`,
  `data-model.md`, `research.md`

Not `plan.md` — ever, in any mode (see `Never`). Not the project's source or test files
(that's `/sdd-build` or `/sdd-hotfix`), and not the unit's living docs (that's `/sdd-sync`).

**Never**

- **Forbidden:** editing `plan.md`. A structural refinement invalidates the plan; the
  answer is to warn and hand off to `/sdd-plan` or `/sdd-hotfix`, never to patch it here.
- **Forbidden:** regenerating an artifact from scratch, or rewriting a section the user
  didn't name. `/sdd-refine` applies Edits; `/sdd-spec`, `/sdd-clarify` and `/sdd-design` are what
  produce artifacts whole.
- **Forbidden:** applying any edit without explicit confirmation — in both modes, the
  current content and the proposed change are shown first (PHASE 3A step 5, PHASE 3B
  per section).
- **Forbidden:** renaming a legacy `hu.md` to `spec.md`, or creating a duplicate
  alongside it.
- **Forbidden:** `git add`, `git commit`, `git push` and any other state-changing git
  command.

**Escalates**

- The target artifact, whenever the input doesn't name one (PHASE 1, Step 2).
- Every change, before it is applied — that's the confirmation gate above.
- A change that **contradicts an AC**: show the affected AC and require explicit
  confirmation before applying (Rule 5 in `references/refine-guide.md`).
- A structural change when `plan.md` already has `[X]` tasks: ask which case it is —
  a post-build defect from a clarification gap is `/sdd-hotfix`, a genuinely larger scope
  is a full `/sdd-plan` regeneration (PHASE 4).
- A change to `spec.md`'s **`tier`** or **`build_mode`** — or to `## Tier Rationale`,
  `## Build Mode Rationale` or `## Change Surface`. Those are the story's route, and
  `/sdd-route` owns them: stop and redirect to `/sdd-route spec-<number>` with the
  change the developer asked for.
- Guided Mode stops after **5 sections** and asks whether to continue.

**Degrades**

- `spec.md` absent (refining `context.md` or `design.md` of an item that never had one)
  → continue without AC validation anchors, and say so; the checks that quote ACs are
  skipped, not faked.
- `plan.md` absent → skip the built-code check in PHASE 4; every "regenerate the plan"
  warning becomes a plain "when you plan, it will already reflect this".
- `DOC_UNIT = use-case` → there is no `docs/diagram.md`; the diagram target
  is the `docs/flows/*.md` of the flow concerned, and its inline `sequenceDiagram` is
  the block to review.

**Reverting** — every artifact this skill touches is tracked by git inside the story
workspace: `git checkout -- <path>` restores the committed version. Because the edits
are targeted rather than whole-file rewrites, `git diff` before the next commit shows
exactly what changed — which is the real safety net before the story's first commit,
when there is nothing to check out.

**Profile keys**

- `STORY_ID_PATTERN`, `WORKDIR_ACTIVE`, `WORKDIR_DONE` — the item's id and workspace,
  written throughout this document as `spec-<number>` and `work/active/spec-<number>/`
- `WORKING_DIRECTORY` — the first `Requires` row
- `API_CONTRACT_MODE`, `DOC_UNIT` — which contract and flow artifacts exist
  as targets (see above)
- `API_CONTRACT`, `DIAGRAM_FORMAT` — the notation of the contract and the diagram being
  refined
- `COMPONENT_TERM` and the stack block (`ORM`, `MIGRATIONS`) — the term for a
  deployable unit, and the shape of the sections reviewed in Guided Mode
- `ARTIFACT_LANGUAGE`, `OUTPUT_LANGUAGE`, `IDENTIFIER_LANGUAGE` — see "Output language"

---

## PHASE 1: Resolve target

### Step 1 — Extract story number

Extract `spec-<number>` from the input. If not present, ask:
> "Which story? (e.g. spec-1933)"

### Step 2 — Determine target artifact

Parse the input for an explicit type keyword: `spec` (alias `hu`), `context`,
`design`, `api` (or "openapi", "contract", "yaml"), `diagram`,
`data-model`/`entity`/`migration`, or `research`/`alternatives`.

| Target | File |
|--------|------|
| `spec` (alias: `hu`) | `work/active/spec-<number>/spec.md` — or `hu.md` if the item predates the rename |
| `context` | `work/active/spec-<number>/context.md` |
| `design` | `work/active/spec-<number>/design.md` |
| `api` | `work/active/spec-<number>/docs/<api-artifact>` |
| `diagram` | `work/active/spec-<number>/docs/<flow-artifact>` — with `DOC_UNIT = use-case`, ask which flow if the input doesn't name one |
| `data-model` | `work/active/spec-<number>/docs/data-model.md` |
| `research` | `work/active/spec-<number>/docs/research.md` |

- If explicit → skip to Step 3 with that target (verify its file exists; if not, STOP:
  "I couldn't find `<file>`. Run `/design spec-<number>` first — the contract and the
  flow artifact are generated alongside `design.md`." — for `data-model`, if `design.md`
  exists but has no `## Data Modeling` section, say instead: "This story has no new
  data model.")
- If not explicit → check existence of `spec.md`, `context.md`, `design.md`:

```bash
for f in spec.md hu.md context.md design.md; do
  [ -f "work/active/spec-<number>/$f" ] && echo "$f: EXISTS" || echo "$f: -"
done
```

> **Legacy items.** `hu.md` is `spec.md`'s former name. If it shows up, it's the same
> artifact: refine it in place, without renaming it or creating a duplicate `spec.md`.

| spec.md | context.md | design.md | Candidate options | Ask via |
|-------|-----------|-----------|--------------------|---------|
| exists | — | — | spec.md, context.md (doesn't exist yet), design.md (doesn't exist yet) | `AskUserQuestion` (3 options) |
| exists | exists | not exists | spec.md, context.md | `AskUserQuestion` (2 options) |
| exists | not exists | exists | spec.md, design.md/`<api-artifact>`/`<flow-artifact>`/data-model.md (if applicable) | `AskUserQuestion` (2 options) |
| exists | exists | exists | spec.md, context.md, design.md, `<api-artifact>`, `<flow-artifact>`, data-model.md (if it exists) | Numbered plain text — that's up to 6 candidates and `AskUserQuestion` allows at most 4 options |
| not exists | exists | exists | context.md, design.md/`<api-artifact>`/`<flow-artifact>`/data-model.md (if applicable) | `AskUserQuestion` (2 options) |
| not exists | exists | not exists | target = context | (no question, direct target) |
| not exists | not exists | exists | design.md, `<api-artifact>`, `<flow-artifact>`, data-model.md (if it exists) | `AskUserQuestion` (up to 4 options — if data-model.md doesn't exist, 3 remain) |
| none | none | none | STOP → "I couldn't find any artifact. Run `/spec spec-<number>` first." | — |

For the rows marked `AskUserQuestion`: `question: "What do you want to refine?"`,
`header: "Artifact"`, one option per candidate with its file name as the `label` and a
one-line `description` of what it contains.

`<api-artifact>` and `<flow-artifact>` only ever exist alongside `design.md` (all three
are produced together by `/sdd-design`); `data-model.md` exists alongside them
only if the story has a new/changed table — never offer them as options if
`design.md` doesn't exist.

### Step 3 — Load spec.md for validation (if target ≠ spec)

If the target is `context`, `design`, `api`, `diagram`, `data-model`, or `research`, read `work/active/spec-<number>/spec.md` and keep in working memory:
- The story **title**
- The numbered **acceptance criteria (ACs)**
- The **business rules**, if any

If `spec.md` does not exist: skip this step (continue without AC validation).

These ACs are used as validation anchors in PHASE 3A and 3B.

If the target **is** `spec`: skip this step — `spec.md` is the artifact being edited, not the reference.

---

## PHASE 2: Detect mode

Read the full input after the command and story number.

- If the input contains a **description of a specific change** (field name, path correction, new endpoint, etc.) → **Direct Mode** → go to PHASE 3A
- If the input has **no change description** → **Guided Mode** → go to PHASE 3B

---

## PHASE 3A: Direct Mode (targeted change)

1. Read the full artifact from its file (per the Step 2 lookup table —
   `api` and `diagram` live under `docs/`, not at the story root)
2. Locate the section most relevant to the described change — use the section order in `references/guided-mode.md`, or consult `references/refine-guide.md` for the full mutability rules per section
3. Show the **ACs from spec.md** that are relevant to this section (1–3 lines max), then show the **current content** of the section
4. Check if the proposed change contradicts any AC (see Rule 5 in `references/refine-guide.md`). If yes, warn before asking for confirmation.
5. Ask: "Is this what you want to change? Confirm, or tell me exactly what to adjust."
6. Wait for confirmation
7. Apply the change using Edit
8. Show a brief before/after summary
9. Apply coherence checks (see `references/refine-guide.md`)
10. Go to PHASE 4

---

## PHASE 3B: Guided Mode (section-by-section review)

Read the artifact and review it **one section at a time**. The section order per artifact
(spec, context, design, contract, flow, data-model, research) and the per-section loop are
in `references/guided-mode.md` — read it now.

---


## PHASE 4: Coherence checks + Handoff

### Before warning to re-run /sdd-plan: check if code is already built

Every "run `/plan spec-<number>` again" warning below assumes `plan.md`
either doesn't exist yet or has no completed tasks. Before showing any such
warning, check:

```bash
grep -c '\[X\]' work/active/spec-<number>/plan.md 2>/dev/null || echo 0
```

If `plan.md` exists AND has at least one `[X]` task → the story is already
built. Replace the "run `/sdd-plan` again" warning with:
> "⚠️ This change is structural and `plan.md` already has completed tasks —
> regenerating it would lose that progress. If the change fixes a defect in
> already-built code caused by an ambiguity in `spec.md`, use `/hotfix spec-<number>`
> instead of `/sdd-plan`. If the scope is larger (new <component>/endpoint/table), then
> regenerating the whole plan with `/plan spec-<number>` is the right call — confirm
> which case this is."

### Coherence checks (always apply after any change)

Consult `references/refine-guide.md` for the full coherence rules. Summary:

| Change made in | Check |
|----------------|-------|
| spec.md — AC added or removed | Warn: "This change is structural. If context.md already exists, run `/scan spec-<number>` to regenerate it." |
| spec.md — wording correction only | No downstream action required. |
| context.md — field renamed | Warn if `<api-artifact>` references the old name |
| design.md — endpoint description changed | Warn: "This change is structural. Run `/plan spec-<number>` to update the plan." |
| any artifact — a module, app, integration or actor added/removed | Check `design.md`'s `## Global Architecture Impact` (Rule 9): if it still says "No", warn — `/sdd-sync` reads that section to decide whether to refresh the C4 model |
| the contract — schema field renamed/added/removed, or path added | Warn if plan.md exists: "The contract changed. Run `/plan spec-<number>` to regenerate the DTOs and the traceability." |
| the flow artifact — flow changed | Warn if the contract doesn't reflect the new hop: "Check whether `<api-artifact>` needs a new endpoint for this hop." |
| data-model.md — entity field added/removed/renamed | Warn: "The data model changed. If a plan already exists, check that the SQL migration task is up to date." |

**NEVER modify plan.md from this skill.** Only warn the user.

### Handoff message

> Any message in this table saying "run `/sdd-plan` again" must be replaced by the
> `/sdd-hotfix` message defined above if `plan.md` already has `[X]` tasks.

| Artifact refined | Message |
|-----------------|---------|
| spec.md (wording only) | "Story updated at `work/active/spec-<number>/spec.md`. The changes are minor — the existing artifacts are still valid." |
| spec.md (AC added/removed/major) | "Story updated at `work/active/spec-<number>/spec.md`. The changes are structural — run `/scan spec-<number>` to regenerate the context." |
| context.md | "Context updated at `work/active/spec-<number>/context.md`. When you're ready, run `/design spec-<number>`." |
| design.md (minor change) | "Design updated at `work/active/spec-<number>/design.md`. The changes are minor — you can continue with the existing plan and run `/build spec-<number>`." |
| design.md (structural change) | "Design updated at `work/active/spec-<number>/design.md`. The changes are structural — run `/plan spec-<number>` to regenerate the plan before building." |
| the contract | "Contract updated at `work/active/spec-<number>/docs/<api-artifact>`. If `plan.md` already exists, run `/plan spec-<number>` again to regenerate the DTOs before `/sdd-build`." |
| the flow artifact | "Diagram updated at `work/active/spec-<number>/docs/<flow-artifact>`. Check that the contract still reflects the same flow." |
| data-model.md | "Data model updated at `work/active/spec-<number>/docs/data-model.md`. If `plan.md` already exists, run `/plan spec-<number>` again to regenerate the entity/migration task." |
| research.md | "Research updated at `work/active/spec-<number>/docs/research.md`. If a chosen decision changed, verify the contract and `data-model.md` are still consistent and regenerate the plan if one already existed." |

Stop — do not start planning or building.

---

## Common Issues

The 4 that **interrupt a run** — it stops, or the call goes back to the user.
Every other failure mode is in `references/common-issues.md`, with its cause and
resolution.

| Issue | Cause | Resolution |
|-------|-------|------------|
| spec.md doesn't exist and a spec refine is requested | /sdd-spec never ran | STOP: "Run `/spec spec-<number>` first to create the story." |
| context.md and design.md don't exist | /sdd-clarify never ran | Offer to refine spec.md if it exists, or STOP: "Run `/sdd-spec` and `/sdd-clarify` first." |
| plan.md already exists WITH `[X]` tasks and there's a structural change | Post-build defect from a clarification gap | Redirect to `/hotfix spec-<number>` — don't regenerate the plan, see the note in PHASE 4. |
| User asks to refine plan.md | Out of this skill's scope | Redirect: "To modify the plan, run `/plan spec-<number>` again or edit plan.md manually." |

---

## Example

A full worked run — Direct and Guided mode on each artifact — is in
`references/example.md`. Read it when the shape of the output is in doubt.

---

## Output language
**Conversational output** follows `~/.agents/references/chat-conventions.md` - the six blocks (announce, progress, question, summary, stop, handoff).

**Every artifact this skill edits keeps the language it was produced in** by `/sdd-spec`,
`/sdd-clarify` and `/sdd-design` — i.e. `ARTIFACT_LANGUAGE` (language block). A refinement never switches an artifact's language: write the
correction in the language the surrounding text is already in.

Section headings are structural and stay in English. Paths, classes and any other
identifier follow `IDENTIFIER_LANGUAGE` (profile, language block) — a separate
axis with its own key, not a second name for English.
