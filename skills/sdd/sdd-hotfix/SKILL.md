---
name: sdd-hotfix
description: >
  Fixes a post-build defect that originated from an ambiguity or a
  clarification gap in spec.md — corrects or adds the affected AC and applies
  the fix as a single targeted task on plan.md and the already-built code,
  without regenerating the full plan or re-running /sdd-build from scratch.
  Use when the user says "/sdd-hotfix spec-XXXX", "this came out wrong because it
  wasn't clarified properly", "there's a post-build bug from an ambiguous AC",
  "I need to fix something that's already been built", "I found a case that
  wasn't covered", or reports a defect in already-built code that traces back
  to a missing/ambiguous AC.
  Do NOT use for artifacts that haven't been built yet (use /sdd-refine).
  Do NOT use for defects unrelated to spec ambiguity — fix those directly
  in the code without going through this flow.
---

# hotfix

## Overview

Bridge between `/sdd-refine` (which corrects artifacts) and `/sdd-build` (which executes
plans) for a specific case: **the code already exists**, `plan.md` already has `[X]`
tasks, and the defect is due to `spec.md` not having clarified an AC properly (or
missing one entirely).

Instead of re-running `/sdd-plan` (which would regenerate the whole plan, losing the
existing `[X]`s) or `/sdd-refine` (which touches neither code nor plan.md), this skill:
1. Corrects/adds the AC in `spec.md`
2. Appends ONE targeted `Task HOTFIX-N` to the end of `plan.md`
3. Executes only that task, with TDD discipline
4. Updates the AC → Task traceability and the plan's `## AC Coverage`

Each of those four steps is an edit to, or an addition beside, an **already-built plan**:
that is the whole mechanism. A `tier: fast` story has no plan — no tasks, no
traceability, and its close lives in `spec.md` — so there is nothing to append to and no
plan to keep consistent. That case is a `Requires` stop (see the next section), and the
answer is `/sdd-refine` on `spec.md` followed by a re-run of `/sdd-build`, never an
invented task list. In `standard` the skill works as documented here: the tier writes a
plan.

**Announce at start:** "Applying a hotfix on spec-<number>."

---

## Parts of a sliced spec

A part id (`spec-0010.2`) is resolved as `~/.agents/contracts/SLICES.md` says. A spec without `## Slices` is unaffected. Where this section and the rows below disagree for a part, this section wins. Correct the criterion in the spec's `spec.md` and append the task to
the part's `plan.md`. A part already merged is fixed on a new branch.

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
`Requires` row before PHASE 1** — a hotfix on a story that was never built, on one
already closed, or on a `tier: fast` story that has no plan to patch, is the wrong tool,
and the cost of finding out afterwards is an edited `spec.md`.

`<flow-artifact>` = `docs/diagram.md` if `DOC_UNIT = story` (the default), or
`docs/flows/*.md` if `use-case`. `<api-artifact>` = `docs/api.delta.yaml` if
`API_CONTRACT_MODE = delta` (the default), otherwise `docs/api.yaml`. Both are read
only for the coherence warning in PHASE 6.

**Requires**

| Condition | Check | If it fails |
|---|---|---|
| You are in the project's working directory | `pwd` == `WORKING_DIRECTORY` (absolute path, from the profile) | `cd` there before running anything |
| The story is still open | `work/active/spec-<number>/` exists | If it's under `work/done/spec-<number>/`, `/sdd-sync` already closed and archived it: stop and ask whether to reopen the workspace (move it back) or open a new item — never hotfix inside `work/done/` |
| `spec.md` exists | `[ -f work/active/spec-<number>/spec.md ]` | Stop: there are no ACs to correct, which is the whole premise of a hotfix |
| The story is not `tier: fast` | `spec.md`'s front matter has no `tier: fast` (absent means `full`) | Stop: "spec-<number> ran at `tier: fast`, so there is no plan to append a `Task HOTFIX-N` to. Correct or add the criterion with `/sdd-refine spec-<number>` and re-run `/sdd-build` — a fast story is closed by its own criterion, not by a hotfix task." |
| `plan.md` exists | `[ -f work/active/spec-<number>/plan.md ]` | Stop: "Nothing has been built for spec-<number> yet. Use `/sdd-refine` to correct the relevant artifact and continue with `/sdd-plan` and `/sdd-build` normally — `/sdd-hotfix` is only for post-build defects." |
| It really is post-build | `grep -c '\[X\]' work/active/spec-<number>/plan.md` ≥ 1 | Stop: "The plan hasn't been executed yet (`/sdd-build` ran no tasks). Fix it with `/sdd-refine` and follow the normal flow — no `/sdd-hotfix` needed yet." |
| Not on a base branch | `git branch --show-current` ∉ {`main`, `master`, `BASE_BRANCH`} | Stop: "You're on `<branch>`, a base branch. Switch to the story's working branch before continuing." |

**Why `fast` is not a smaller hotfix but no hotfix at all.** This skill is an
*incremental patch on an already-built plan*: it appends one task to that plan, executes
it and updates the plan's traceability and `## AC Coverage`. A `tier: fast` story writes
no plan — no tasks, no traceability table, no `File Tree`, and the close lives in
`spec.md` — so there is nothing to patch and no correct way to invent it. The tier's
whole premise is that the flow has one criterion, and a second change to it is a change
to the criterion, which is `/sdd-refine`'s job on `spec.md` followed by a re-run of
`/sdd-build`. In `standard` the skill works exactly as documented below: there is a plan.

The branch row is strict here, as in `/sdd-build`'s: the working branch is created by
`/sdd-prepare`, not by the plan — `Task 0` only verifies it — so being on the base branch
has no legitimate reading.

**Produces** — what `/sdd-sync` will read when the story closes

- `spec.md` with the AC corrected or added, and a `## Hotfixes` entry for `HOTFIX-N`
- `plan.md` with `### Task HOTFIX-N: … [X]` appended under `## Hotfixes`, the
  "AC → Task traceability" row updated, the `### File Tree` updated with
  `HOTFIX-N`'s files, and `## AC Coverage` carrying **one line per
  AC in `spec.md`** — including the corrected or newly added one, with a concrete test
  reference and no `✗`. `/sdd-sync` gates on exactly that; a hotfix that adds an AC without
  its coverage line leaves the story unclosable
- the affected module's suite green, regression test included

**Writes** — nothing outside this list

- `work/active/spec-<number>/spec.md` — the AC and the `## Hotfixes` section only
- `work/active/spec-<number>/plan.md` — the `HOTFIX-N` task, its `[X]`, the
  traceability row, the `### File Tree` update and the `## AC Coverage` line
- the project's source and test files the single hotfix task names

Not `context.md`, `design.md` or anything under the story's `docs/` (that's `/sdd-refine`,
and PHASE 6 warns instead of editing), and not the unit's living docs (that's `/sdd-sync`).

**Never**

- **Allowed (read-only):** reading any project file, `git branch --show-current`,
  `git status`, `git diff`.
- **Forbidden:** `git add`, `git commit`, `git push` and any other state-changing git
  command. Version control is managed by the user.
- **Forbidden:** regenerating `plan.md`, renumbering existing tasks, or clearing
  another task's `[X]`. A hotfix only ever *appends*.
- **Forbidden:** more than one `Task HOTFIX-N` per invocation. Two defects are two
  hotfixes; a defect that needs several tasks is not a hotfix (see `Escalates`).

**Escalates**

- The gap implies a new <component>, endpoint or table (PHASE 1, size check): the story
  was badly sized — ask, and recommend `/sdd-refine` + a full `/sdd-plan` instead.
- The story ran at `tier: fast` (see `Requires`): the flow has no plan to append a
  `HOTFIX-N` task to, so the corpus of this skill does not exist. Redirect to
  `/sdd-refine` on `spec.md` (correct or add the criterion) + `/sdd-build`.
- The corrected AC contradicts another existing AC: show both, confirm before applying.
- The AC wording itself: always confirmed with `AskUserQuestion` before `spec.md` is
  touched (PHASE 1, step 4).
- The story is already archived under `work/done/` (see `Requires`).

**Degrades**

- `TESTS.module` unbound → the <component>'s full suite (`TESTS.full`).
- `STACK_REFS` unset → the local (generic) `references/` of `/sdd-spec` and `/sdd-plan` for the
  AC and task templates. When set, each `<STACK_REFS>/<file>` resolves across the listed
  packs most specific first, then to the same local `references/`.
- `sdd-conventions-reviewer` unavailable → note it in the close-out summary; never block
  the hotfix on it.

**Reverting** — both artifacts this skill overwrites are tracked by git on the story's
working branch: `git checkout -- work/active/spec-<number>/spec.md` (or `plan.md`)
restores the committed version, and the code change is the single task's diff. Before
the story's first commit there is nothing to restore.

**Profile keys**

- `STORY_ID_PATTERN`, `WORKDIR_ACTIVE`, `WORKDIR_DONE` — the story's id and workspace,
  written throughout this document as `spec-<number>` and `work/active/spec-<number>/`
- `WORKING_DIRECTORY`, `BASE_BRANCH` — the location and branch gates in `Requires`
- `TEST_FRAMEWORK` — the shape of the test files, for the TDD cycle in
  PHASE 5
- `API_CONTRACT_MODE`, `DOC_UNIT` — which contract and flow artifacts PHASE 6
  checks for misalignment
- `STACK_REFS` and the stack block (`COMPONENT_TERM`, `LANGUAGE`, `FRAMEWORK`, `ORM`,
  `MODULE_ROOT`) — the task template (resolved across the listed packs, most specific
  first, generic fallback) and the term for a deployable unit
- `STORY_ID_LEGACY_PREFIXES` — reading items created under an older id prefix
- `TESTS` (port) — `module` for the affected module's suite in PHASE 5, `full` as its
  fallback. `VERIFY` (port) replaces it in a story running `build_mode: evidence`:
  `run` both to reproduce the defect and to confirm the fix, `full` at the close
- `ARTIFACT_LANGUAGE`, `OUTPUT_LANGUAGE`, `IDENTIFIER_LANGUAGE` — see "Output language"

---

## PHASE 1: Identify the gap

1. If the user didn't describe the defect, ask:
   > "What's happening? Describe the incorrect behavior you observed."

> **Legacy items.** If the folder has an `hu.md` instead of a `spec.md`, it's the same
> artifact under its former name: work on it in place, without renaming it.

2. Read `work/active/spec-<number>/spec.md` in full — ACs, Business Rules, and the
   `## Hotfixes` section if it already exists (so `HOTFIX-N` is numbered correctly).

3. Classify the defect:
   - **Existing AC badly clarified:** there's an AC covering the area but its wording
     was ambiguous and the wrong interpretation got implemented.
   - **Missing AC:** the reported case was never described as an AC — it's an edge
     case that escaped entirely.

4. Show the relevant AC (if it exists) and the proposed correction:
   > "**Current AC-N:** '<text>' — **Proposal:** '<corrected text>'."

   If it's a missing AC, propose the new AC's text following the format in
   `../sdd-spec/references/spec-template.md` (numbered after the last one).

   Confirm with `AskUserQuestion`: `question: "Do you confirm this correction to AC-N?"`,
   `header: "AC-N"`, options `"Confirm"` / `"Adjust the text"`. If they pick
   "Adjust the text", continue in free text until you reach a confirmed wording before
   touching `spec.md`.

5. Wait for confirmation before touching `spec.md`.

### Size check (important)

If the missing AC implies a new <component>, a new endpoint, or a new table — that's
**not a hotfix**, it's a badly sized story. Use `AskUserQuestion`:
- `question`: "This exceeds a hotfix's scope (it implies <reason>). How do we proceed?"
- `header`: "Scope"
- `options`: `"Treat it as an extension of the story (Recommended)"` with
  description "Use /sdd-refine spec to add the AC and /sdd-plan to regenerate the full plan
  with the new task included" / `"Continue as a hotfix anyway"`
  with description "You accept the risk of a hotfix outside its usual scope".

If they pick the recommended option, stop and redirect — don't continue with the
hotfix flow.

---

## PHASE 2: Correct spec.md

1. Apply the AC correction/addition with Edit (same discipline as `/sdd-refine`'s Direct
   Mode — exact text, no invented scope).
2. Add an entry to `## Hotfixes` (create the section if it doesn't exist, at the end
   of the file, after `Out of Scope` if present):

```markdown
## Hotfixes

- **HOTFIX-N (AC-N):** <what was wrong or missing> → <correction applied> — implemented in `plan.md` Task HOTFIX-N.
```

`N` continues the numbering of the last existing `HOTFIX-N` in the file
(starts at 1 if it's the first).

A `tier: fast` story never reaches this phase — the `Requires` row stops it — so no
`## Hotfixes` section is ever written into a spec the tier governs. Specs written before
a lowering to `fast` may still carry one; it stays as the record of what happened, and
nothing in the fast flow reads or extends it.

---

## PHASE 3: Determine impact scope

1. Read the "AC → Task traceability" table in `plan.md`'s header.
2. If the AC already existed: identify which Task(s) cover it — those are the files
   most likely to be touched.
3. Read `work/active/spec-<number>/context.md` to confirm the exact file paths of the
   affected <component>.
4. If the AC is new (no prior tasks): the file to modify is the one that already
   implements the closest related behavior — identify it by reading the affected
   <component>'s code.

---

## PHASE 4: Append the hotfix task to plan.md

Append to the end of `plan.md`, under a `## Hotfixes` header (create it if it doesn't
exist), a task with the same structure normal tasks follow — consult
`<STACK_REFS>/references/task-structure-template.md` (if no pack in `STACK_REFS`
provides it: the local `../sdd-plan/references/task-structure-template.md` — generic) —
but numbered `HOTFIX-N` instead of a sequential task number:

```markdown
### Task HOTFIX-N: <short description of the fix>

**Related AC:** AC-N (corrected/added in spec.md)

**Files:**
- Modify: `<component>/src/exact/path/to/file.ts:123-145`
- Test: `<component>/src/exact/path/to/file.spec.ts`

**Step 1: Write the failing regression test**
...
**Step 2: Confirm it fails**
...
**Step 3: Apply the minimum fix**
...
**Step 4: Confirm it passes**
...
```

Update the "AC → Task traceability" table in the header: add/update the affected AC's
row so it includes `Task HOTFIX-N`.

Update the `### File Tree` in the header too: add `HOTFIX-N`'s `Create`/`Modify`/
`Delete`/`Test` paths to the block for the affected `<component>` (strip the
`:123-145` line-range suffix — the tree is file-level, not line-level). A path
already listed from an earlier task keeps its single entry; do not duplicate it.

**`**Related AC:**` and the traceability row are where this fix's origin is
recorded — the code the task writes carries none of it.** The pull is strongest
here, because a hotfix exists *because of* an AC and a regression test invites
naming it: write the regression test against the behavior ("returns 200 with an
empty list"), never against `AC-2`. The AC numbering is what `/sdd-refine` and this
very skill change, so a code comment citing one is stale by the same edit that
created the fix. Full rule: the `design-principles` skill, § "Comments".

---

## PHASE 5: Execute the hotfix task

Same discipline as `/sdd-build` Step 2, in the story's own carril (`spec.md`'s
`build_mode`, absent → `tdd`), scoped to this single task:
1. Mark in_progress (TodoWrite optional for a single task)
2. **`tdd`:** regression test → confirm it fails → implement the minimum fix →
   confirm it passes.
   **`evidence`:** run the `VERIFY.run` check first and confirm it reproduces the
   defect (it is the regression test's equivalent — a check that passes on the
   broken state cannot vouch for the fix), apply the minimum fix, re-run and
   confirm the expected output.
3. Mark `### Task HOTFIX-N: ... [X]` in `plan.md`
4. Call the `TESTS.module` port for the affected module, from the <component>'s
   directory and returning to the working directory afterwards. If the port is
   unbound, call `TESTS.full` for the <component> instead. In `evidence` this is
   `VERIFY.full`, falling back to `VERIFY.run`.

Expected: PASS — including the new regression test and all existing ones (verify the
fix didn't break anything that was already passing).

5. **Update `## AC Coverage` in `plan.md`.** `/sdd-build` left one line per AC there and
   `/sdd-sync` gates on it: add the line if the AC is new, or replace it if the AC's
   wording changed, pointing at the regression test just written:

   ```markdown
   AC-N: <short text> — ✓ <component>/.../file.spec.ts::<test name>
   ```

   Same rule as `/sdd-build`: one line per AC in `spec.md`, no more and no fewer, and no
   `✗`. If the plan has no `## AC Coverage` section at all, it predates the convention
   — leave it alone rather than writing a partial one, and say so in the close-out
   summary.

---

## PHASE 6: Coherence check + close

1. If the defect also means `<api-artifact>`, `<flow-artifact>` or
   `docs/data-model.md` are now misaligned (e.g. the corrected AC changes a response
   code or a contract field) → warn, do NOT correct them automatically:
   > "⚠️ This fix also affects the contract. Run `/refine api spec-<number>`
   > (or `diagram`/`data-model` as appropriate) to keep it aligned."

2. **Check that the fix carries no reference to the story** — the same gate `/sdd-build`
   runs at its Step 3.2, and the one that matters most here, because a hotfix exists
   *because of* an AC and its regression test invites naming it:

   ```bash
   node ~/.agents/scripts/validate-code-provenance.mjs
   ```

   Exit `1` lists file, line and match. Rewrite each hit to state the behavior
   ("returns 200 with an empty list") instead of `AC-2` — the numbering is what this
   very skill changes, so a comment citing it is stale by the same edit that created
   the fix. Then re-run. Any `NOTES` about property comments are advisory, exactly
   as in `/sdd-build`: mention them, never let them block the fix.

3. Delegate a conventions check to the `sdd-conventions-reviewer` subagent over this
   single task's diff (same pattern as `/sdd-build` Step 3.3).

4. Show a summary:
   - AC corrected/added
   - Files modified
   - Test results for the affected module
   - The `## AC Coverage` line written (or the note that the plan has no such section)
   - Contract warnings (if any)
   - Conventions findings (if any)

5. Say:
   > "Hotfix applied. `spec.md` and `plan.md` updated with HOTFIX-N. Review the
   > changes and tell me if anything needs adjusting."

6. Stop — don't continue with further changes without confirmation.

---

## Common Issues

The 5 that **interrupt a run** — it stops, or the call goes back to the user.
Every other failure mode is in `references/common-issues.md`, with its cause and
resolution.

| Issue | Cause | Resolution |
|-------|-------|------------|
| The story ran at `tier: fast` | The tier writes no plan, so there is no task to append a `HOTFIX-N` to | Stop at `Requires` and redirect: `/sdd-refine spec-<number>` on `spec.md` + `/sdd-build`. Never invent a plan or a task list to give the hotfix something to patch |
| plan.md doesn't exist | The flow never reached `/sdd-plan` | Redirect to the normal `/sdd-refine` + `/sdd-plan` + `/sdd-build` |
| plan.md with no `[X]` task | `/sdd-build` hasn't run yet | Redirect to `/sdd-refine` — no hotfix needed |
| The corrected AC contradicts another existing AC | The original AC had a different intent than the one reported | Show both ACs, confirm with the user before applying |
| The story is already in `work/done/` | `/sdd-sync` closed it before the defect surfaced | Ask before anything: reopen the workspace (move it back to `work/active/`) or open a new item |

---

## Example

A full worked run — a post-build gap corrected end to end — is in
`references/example.md`. Read it when the shape of the output is in doubt.

---

## Output language
**Conversational output** follows `~/.agents/references/chat-conventions.md` - the six blocks (announce, progress, question, summary, stop, handoff).

**Artifact prose follows `ARTIFACT_LANGUAGE`** (language block): the corrected AC, the body of
the `## Hotfixes` entry and the steps of the `Task HOTFIX-N` block. Match the language
the item's artifacts are already written in; never translate them.

`## Hotfixes`, `Task HOTFIX-N` and `## AC Coverage` are structural names — always
English, whatever the language keys say.

Paths, classes, the fix's code and its regression-test names are identifiers: they
follow `IDENTIFIER_LANGUAGE` (profile, language block), which is a key to read and
not another word for English.
