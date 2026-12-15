---
name: sdd-sync
description: >
  Closes the documentation half of a story: reconciles the design delta (the
  OpenAPI contract and the flow docs) into the affected unit's living docs,
  appends design.md's "Design Decisions" to the cumulative decisions log,
  promotes a global architecture change to /sdd-docs when design.md already
  flagged one, and archives the story from work/active to work/done. Doesn't
  touch git — that's /sdd-commit's job.
  Use when the user says "/sdd-sync spec-XXXX", "sync the documentation", "close
  the story", "finalize the story", "cierra la historia", or after /sdd-build
  closes the story and the user approves the changes.
  Do NOT use to execute plan tasks (use /sdd-build), to fix post-build defects
  (use /sdd-hotfix), to commit or draft the PR (use /sdd-commit, right after /sdd-sync),
  or to bootstrap the architecture docs from scratch (use /sdd-docs directly).
---

# sync

## Overview

Close the documentation half of a story at the end of the pipeline: promote
the documentation produced during `/sdd-design` into the module docs folder,
append any design decisions to the cumulative `docs/decisions.md` log, read
`design.md`'s own `## Global Architecture Impact` verdict and hand off to
`/sdd-docs` if it says the story touched global architecture, and archive
the story workspace into `work/done/`. Sync doesn't detect anything itself
anymore — `/sdd-design` already determined and documented it; sync only promotes.
That's the whole scope — the git side (grouping and executing commits,
drafting the PR) is `/sdd-commit`'s job, meant to run right after this one.

The story's **tier** (spec.md front matter, absent → `full`) decides how much of that
there is to do. `full` hands sync documentation to promote; `standard` and `fast` omit
the design stage, so there is no delta, no decisions block and no architecture verdict —
the close-out is the `## AC Coverage` gate and the archive, and it runs in every tier.
Whatever the tier, sync closes the story and nothing else.

**Announce at start:** "Syncing documentation for spec-<number>."

**Output:**

- The design delta reconciled into the unit's living docs (`DOC_UNIT = use-case`): canonical OpenAPI merged (classified by `CONTRACT_DIFF`) and `flows/*.md` replaced under `<unit>/flows/`, with their inline Mermaid diagrams validated by `DIAGRAM_CHECK`. (Under `DOC_UNIT = story`: artifacts copied as is.) **Nothing to reconcile in `standard` or `fast`.**
- `docs/decisions.md` (repo root) with a new entry if `design.md` had a "Design Decisions" section (or unchanged, if it didn't apply).
- `docs/architecture/` updated by `/sdd-docs` if the story touched global architecture (or unchanged, if it didn't apply).
- The `work/active/spec-<number>/` folder moved to `work/done/spec-<number>/`.
- A suggestion to run `/commit spec-<number>` as the next step.

**Core principle:** sync syncs documentation, nothing else — it neither proposes nor
executes commits or PRs. It still reads `status`/`diff`/`log` read-only for Step 2's
gate check, but the git close-out lives in `/sdd-commit`.

---

## Parts of a sliced spec

A part id (`spec-0010.2`) is resolved as `~/.agents/contracts/SLICES.md` says. Where this section and the rows below disagree, this section wins.

- **A `code` part:** promote its docs and decisions inside its `Path` of `## Repos`, append
  `## Closure` with `**Synced:** <date>` to its `slice.md`, and move nothing. Then suggest
  `/sdd-commit <part>`.
- **A `gate` part:** require its dependencies `closed` (`status.mjs <part>`), take the
  evidence (the output of a check, or the developer's confirmation with a reference) and
  write it under `## Evidence` in its `slice.md`. Nothing is promoted. Without evidence the
  part stays open.
- **The spec id, with parts:** require every part `closed`; otherwise list the pending ones
  and change nothing. Run `git worktree remove` on each part's worktree, never with
  `--force` — one with pending changes stays and is reported — then archive the folder with
  Step 5. There is no design to promote at this level.
- **Branch gate:** it applies to a `code` part, in each of its checkouts. A `gate` part and the
  spec-level close have no working branch and run from `BASE_BRANCH`.

---

## Project profile (read first, always)

Read `.agents/profile.yaml` from the project root before anything else, as
`~/.agents/references/project-profile.md` describes: what a missing file means, how a
`null` key falls back, how a port resolves to an adapter, and why every path or command
shown here is only an example the profile overrides. The keys this skill reads are
listed under **Profile keys** in the `Contract` below.

---

## Contract

What this skill needs, what it guarantees, and what it may not do. **Check every
`Requires` row before any other work**, in this order — a failed precondition
stops the close-out at the start.

Two of the rows below are **tier-conditional**, because a `tier: fast` story has no
`plan.md` (spec.md front matter; absent → `full`). Where a plan exists — `full` and
`standard` alike — the two claims split cleanly: the `[X]` markers vouch for the tasks and
`plan.md`'s `## AC Coverage` for the criteria. Where it doesn't, `fast`, there are no tasks
to vouch for anything and only the second claim survives: `spec.md`'s `## AC Coverage` — one
line per AC, no `✗`, the check named in backticks — and that is the gate.

**Requires**

| Condition | If it fails |
|---|---|
| `pwd` == `WORKING_DIRECTORY` (absolute path, from the profile) | `cd` there before running anything |
| `work/active/spec-<number>/` exists | Check `work/done/spec-<number>/` — if it's already there the story was already synced: report it and stop |
| `node ~/.agents/scripts/validate-artifacts.mjs spec-<number>` exits `0` | Stop and report the issues it lists, verbatim — each one names the artifact and the broken contract. This is the mechanical form of the two rows below — the build's own gate and the AC Coverage one; don't re-derive by eye what it already checked. If `node` is unavailable (exit `2`), check both rows by hand and say the gate ran manually |
| The build is finished | `plan.md` exists and **all** its tasks are marked `[X]` — in `full` and `standard`, the tiers that write a plan. In `fast` there is no plan, so there are no tasks to check: the claim moves to that tier's `## AC Coverage` in `spec.md`, and no `[X]` marker vouches for it | Stop: "The plan still has incomplete tasks. Run `/build spec-<number>` first." |
| Every acceptance criterion was met | `## AC Coverage` exists with **zero** lines marked `✗` — in `plan.md` for `full` and `standard`, in `spec.md` for `fast`, where each line also names the check that proves the criterion, in backticks. If the section is missing entirely: in `full` and `standard` the plan predates this convention — ask the user to confirm AC coverage; in `fast` the close never happened, so the build is unfinished | Stop: "AC-<N> is not covered (`<reason from the line>`). The story isn't ready to close." (in `build_mode: evidence` the line points at the command that proves the AC rather than at a test — the gate is the same). Never infer coverage from the `[X]` markers, and in `fast` never infer it from a green suite: with no plan there is no task to vouch for the criterion |
| `design.md` exists | Two cases have no design to promote, and in both Steps 3 and 4 are **skipped silently**, going on to the archive: `build_mode: evidence` (spec.md front matter), whose carril never produced a contract, a flow or a `## Design Decisions` section, and the `standard` and `fast` tiers, which omit the design stage whatever the carril. Only in `full` + `tdd` is there one to promote: ask the user whether to skip doc promotion; do not invent module docs |
| `git branch --show-current` ≠ `BASE_BRANCH` | Stop and ask the user to switch to the working branch |

The `[X]` markers say the *tasks* were executed; `## AC Coverage` says the
*acceptance criteria* were met. Those are different claims, and a story can satisfy
the first without the second — which is exactly what this gate catches. Which artifact
carries each claim depends on the tier: both live in the workspace, `plan.md` and
`spec.md` respectively, and `fast` keeps only `spec.md` — where the section has to name
the check, precisely because there is no task whose verification could vouch for it.

**Produces**

- the design delta reconciled into the unit's living docs (Step 3) — in `full` only, the
  one tier that produces a design; `standard` and `fast` have no delta to promote
- a new entry at the top of `docs/decisions.md`, if `design.md` had one (Step 4) — no
  design, no decisions block to stack
- `work/done/spec-<number>/` (Step 5) — the whole workspace folder moved intact, so
  `spec.md` travels with it, and with it the `plan.md` that closed in `## AC Coverage`
  when the tier wrote one. `/sdd-commit` reads both from there
- `docs/architecture/` refreshed **through `/sdd-docs`**, never written here (Step 6)

**Writes** — nothing outside this list

- `<unit>/docs/` — the living docs of the units named in `design.md`: canonical
  `api.yaml`, `flows/*.md`, unit README (no `design.md`, no destinations)
- `docs/decisions.md` at the repo root
- `work/active/spec-<number>/` → `work/done/spec-<number>/` (filesystem move)

Not the project's source code (that's `/sdd-build` or `/sdd-hotfix`), not the story's own
`spec.md`/`design.md` (that's `/sdd-refine`), and not `docs/architecture/` — that scope
belongs strictly to `/sdd-docs`, which sync invokes rather than replaces.

**Never** — version control is managed by the user, same rule as `/sdd-build`. Sync
doesn't even propose a commit plan anymore (that moved to `/sdd-commit`); it only reads
git state for the Step 2 gate check.

- **Allowed (read-only):** `git status`, `git diff`, `git log`, `git branch --show-current`.
- **Forbidden:** `git add`, `git commit`, `git push`, `git merge`, `git rebase`,
  `git checkout -b`, `gh pr create` and any other state-changing git/gh command.

**Reverting** — every destination this skill overwrites is tracked by git, on the
story's working branch: `git checkout -- <path>` restores any living doc, and Step 5's
`mv` is undone by moving the folder back. That is the entire safety net, and it holds
only because sync never touches anything git doesn't already track.

**Escalates** — an unidentifiable destination module, an ambiguous unit, a
duplicate-flow clash (Step 3), or a failed CI gate (Step 2). Ask; never guess.

**Degrades** — `CI_GATES` unbound → offer per-app gates or an explicit warning;
`CONTRACT_DIFF` unbound → manual diff; `DIAGRAM_CHECK` unbound → manual review.

**Profile keys**

- `STORY_ID_PATTERN`, `WORKDIR_ACTIVE`, `WORKDIR_DONE` — the story's id and its
  workspace before and after the close, written throughout this document as
  `spec-<number>`, `work/active/spec-<number>/` and `work/done/spec-<number>/`
- `WORKING_DIRECTORY`, `BASE_BRANCH` — the location and branch gates in `Requires`
- `API_CONTRACT_MODE`, `DOC_UNIT` — the decision table in Step 3
- `DOCS_MODULE`, `DOCS_UNIT_FLOWS`, `DOCS_UNIT_README`,
  `DOCS_ARCHITECTURE` — where the living docs go (docs block)
- `CI_GATES`, `CONTRACT_DIFF`, `DIAGRAM_CHECK` (ports) — the pre-close gates
- `COMPONENT_TERM` and the stack block — the term for a deployable unit, and the stack
- `ARTIFACT_LANGUAGE`, `OUTPUT_LANGUAGE`, `IDENTIFIER_LANGUAGE` — see "Output language"

---

## Step 1: Read the story artifacts

**Skip the two artifact reads below when the tier produced neither** — a `standard` or
`fast` story has no `design.md` and no `docs/`. Their absence is the tier working as
declared, not a missing file, and nothing downstream is owed: Steps 3, 4 and 6 already
skip for those tiers. Everything else in the workspace (`spec.md`, and the `plan.md` when
one exists) is read as usual.

Read from `work/active/spec-<number>/`:

- `design.md` — affected apps and modules → defines each artifact's destination.
  **Read its `## Global Architecture Impact` verdict now and carry it forward**: Step 6
  promotes it, and by then Step 5 has moved this folder to `WORKDIR_DONE`. Note the
  Yes/No, and when it is Yes the C4 level and the concrete node/edge, verbatim.
- `docs/` — artifacts to promote (`diagram.md` sequence diagram,
  `component.md` C4 Level 3, `api.yaml`, `data-model.md`, etc.).

## Step 2: Pre-close verification

1. `git branch --show-current` — stop if it is the base branch.
2. `git status --porcelain` and `git diff --stat` (read-only) — inventory of
   what the story changed.
3. Offer to run the same gates as CI before closing the story. **Ask first** —
   it takes minutes. Call the `CI_GATES.run` port with the affected apps as `<apps>`.

   If the port is unbound (project with no declared gates) → offer to run the
   gates per app (individual lint/test/build) or continue the close-out with an
   explicit warning.

   If any gate fails → stop: the story is not ready to close. Report the
   failure; fix it directly, or use `/hotfix spec-<number>` if it traces back to
   a spec gap.

## Step 3: Reconcile the design delta into the living module docs

**Whole step applies to `full` only.** A `standard` or `fast` story produced no
`design.md` and no `docs/`, so it has no delta, no destination and nothing to reconcile —
skip Steps 3, 4 and 6 and go on to the archive. (The `Requires` row above already covers
the `evidence` carril, which has no design artifacts either.)

Two profile keys decide this step, one per artifact class. **They are resolved
independently** — read both rows of the table below and execute what each one says.
A project that mixes modes runs one row from each section; that is normal, not an
exception:

| Artifact class | Key | Value | Action | Section below |
|---|---|---|---|---|
| OpenAPI contract | `API_CONTRACT_MODE` | `delta` (default) | merge the delta into the canonical `api.yaml` | reconcile |
| OpenAPI contract | `API_CONTRACT_MODE` | `full` | copy the file as is | promote |
| Flows / diagrams | `DOC_UNIT` | `use-case` | replace the whole `flows/<slug>.md` | reconcile |
| Flows / diagrams | `DOC_UNIT` | `story` (default) | copy the Markdown artifacts as is | promote |

The per-mode procedure lives in `references/promotion-modes.md` — **read only the section
that matches the resolved `DOC_UNIT`**: `use-case` (replace whole flows, merge the canonical
`api.yaml`, duplicate guard, unit README, `DIAGRAM_CHECK`) or `story` (copy the artifacts as
is). Stories without design artifacts skip this step silently; note it in the final summary.

## Step 4: Append to the decisions log

`docs/decisions.md` (repo root — **not** `docs/architecture/`, that scope is
strictly `/sdd-docs`'s C4 diagrams) is a single cumulative, append-only
log of design decisions across **every** story, not just cross-cutting ones —
a decision scoped to one module still belongs here.

If `design.md` has a `## Design Decisions` section:

1. If `docs/decisions.md` doesn't exist yet, create it with a short header
   (append-only, reverse-chronological — most recent first).
2. Copy the section **verbatim** (don't paraphrase) as a new entry at the
   **top** of the log:

   ```markdown
   ## <item>-<number> — <short story title> (<close date>)

   <literal content of design.md's "Design Decisions" section>

   ---
   ```

3. Never edit or delete a previous entry — a superseded decision gets a new
   entry that references the old one.

If `design.md` has no such section, skip silently — not every story has a
significant decision to record. A tier that produced no `design.md` at all has nothing to
read here: it already skipped under the `Requires` gate.

## Step 5: Archive the story workspace

Move the whole folder (filesystem operation, not a git mutation):

```bash
# WORKDIR_ACTIVE -> WORKDIR_DONE, resolved from the profile
mv work/active/spec-<number> work/done/spec-<number>
```

`WORKDIR_ACTIVE`'s parent is tracked by git, so the move shows up in `git status` — `/sdd-commit`
picks it up from there as part of its own commit grouping.

Nothing is left behind to compensate for a reduced tier: a `fast` story's close travels
inside `spec.md`, which moves with the folder like every other artifact, so the archived
workspace is self-contained whatever the tier wrote.

## Step 6: Promote global architecture changes (if design.md already flagged one)

`/sdd-design` already determined, at design time, whether the story touches
global architecture — it's documented explicitly in `design.md`'s
**`## Global Architecture Impact`** section (always present, never
conditional — the `design-md` contract states why).
Sync does **not** re-derive this from a git diff — it just reads the
answer and promotes it.

1. Use the `## Global Architecture Impact` verdict **read in Step 1**, while the
   artifacts were still under `WORKDIR_ACTIVE`. Don't re-open `design.md` here: Step 5
   already moved it to `WORKDIR_DONE`, and re-reading it from the old path is the one
   way this step fails silently.
2. If it says **Yes**: invoke the `docs` skill in Update mode with
   this story's number (`spec-<number>`), passing along the level (Context/
   Container), the change, and the concrete node/edge already specified
   there — `docs` applies it, it doesn't have to infer it.
3. If it says **No**: skip silently, note "no global architecture changes"
   in the close-out summary.

This runs automatically as part of closing the story — filesystem-only, no
git mutation, same class of action as Step 3's doc promotion. No need to ask
the user first.

If `design.md` predates this section (an older story, written before this
convention existed) and doesn't have it, fall back to asking the user
directly whether the story touched global architecture — do not guess from
the diff. A tier that produced no `design.md` at all is not that case: there is no verdict
to read and nothing to promote, so skip the step and report "no global architecture
changes" — asking would be inventing a question the tier already answered.

## Step 7: Suggest /sdd-commit and close out

Report, in this order:

1. Artifacts promoted (destination paths) — or "no artifacts to promote".
2. Entry added to `docs/decisions.md` (its title) — or "no design decisions
   to record".
3. Folder archived under `work/done/spec-<number>/`.
4. `docs/architecture/` updated (what changed) — or "no global architecture
   changes", including the tiers that produced no design to read.
5. Explicitly suggest: "Run `/commit spec-<number>` to group and execute the commits
   and leave the PR drafted."

Then stop — grouping/executing commits and drafting the PR is `/sdd-commit`'s job,
not this skill's.

> If a defect shows up after the close and it originates in an ambiguity or gap in
> `spec.md`, don't reopen this skill — use `/hotfix spec-<number>`.

---

## Example

A full worked run — a close-out reconciling the docs — is in
`references/example.md`. Read it when the shape of the output is in doubt.

---

## Common Issues

The 5 that **interrupt a run** — it stops, or the call goes back to the user.
Every other failure mode is in `references/common-issues.md`, with its cause and
resolution.

| Issue | Cause | Resolution |
|---|---|---|
| Incomplete build | `/sdd-build` didn't finish: `plan.md` has tasks without `[X]` in `full` and `standard`, or — in `fast`, which has no tasks to read — `spec.md`'s `## AC Coverage` is missing | Stop — suggest `/build spec-<number>` |
| An AC marked `✗` in `## AC Coverage` | Tasks executed, but an acceptance criterion has no test behind it (in `fast`: the build ran, and the criterion is written down as unmet) | Stop — the story isn't ready to close; fix the gap, or `/hotfix spec-<number>` if it traces back to an ambiguous AC |
| Folder is already in `work/done/` | sync already ran for this story | Report it and stop |
| Current branch is the base branch | The user forgot to switch branches | Stop immediately, ask them to switch to the working branch |
| lint/test/build fails in Step 2 | Regression at close time | Stop — fix directly, or `/sdd-hotfix` if it traces back to a spec gap |

---

## Output language
**Conversational output** follows `~/.agents/references/chat-conventions.md` - the six blocks (announce, progress, question, summary, stop, handoff).

**Artifact prose follows `ARTIFACT_LANGUAGE`** (language block): the entries appended to
`docs/decisions.md` and anything you write into the living docs. Promoted content
keeps the language `/sdd-design` produced it in — never translate it on promotion.

The section names this skill reads (`## Design Decisions`, `## Global Architecture
Impact`) are structural contracts with `/sdd-design` — always English. Paths, schema
names and any other identifier follow `IDENTIFIER_LANGUAGE` (profile, language
block): promote them verbatim from the delta, and never translate one into English
because this document is written in it.
