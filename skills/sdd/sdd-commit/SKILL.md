---
name: sdd-commit
description: >
  Second half of closing a story, right after /sdd-sync: groups the working
  tree's changes into logical commits and executes them (`git add` +
  `git commit`), verifying the index before each one, and drafts the PR
  title and body — never running `gh pr create` or `git push`, those stay as
  ready-to-run commands for the user. Use when the user says "/sdd-commit
  spec-XXXX", "commit the changes", "execute the commits", "leave the PR
  drafted", or right after /sdd-sync suggests running /sdd-commit.
  Do NOT use to promote docs or archive the story workspace (use /sdd-sync first
  — /sdd-commit expects work/done/spec-{number}/ to already exist).
  Do NOT use to push or open the PR — git push and gh pr create stay as
  ready-to-run commands for the user.
---

# commit

## Overview

Second half of the story-closing pipeline, right after `/sdd-sync`: `/sdd-sync`
promotes documentation and archives `work/active/spec-<number>/` →
`work/done/spec-<number>/`; `/sdd-commit` takes the resulting working tree and
turns it into real commits on the current branch, and drafts the PR.

**Announce at start:** "Preparing commits for spec-<number>."

**Output:** N commits executed on the current branch (one per logical unit, aligned
with `plan.md`'s tasks where the tier wrote a plan) + PR title and body printed in the
chat + a ready-to-run `gh pr create` command.

**Core principle:** the user decides what gets published — `/sdd-commit` runs
`git add`/`git commit` locally (reversible, invisible to others until
pushed), but never `git push` or `gh pr create`. Those stay as text commands
for the user to run.

This is the last link of the pipeline: downstream there is no other skill,
only the user.

---

## Parts of a sliced spec

A part id (`spec-0010.2`) is resolved as `~/.agents/contracts/SLICES.md` says. Where this section and the rows below disagree, this section wins.

- **A part id:** the part stays under `WORKDIR_ACTIVE`; require its `**Synced:**` line
  instead of the archive. Commit in each `Path` of `## Repos`, leaving out everything under
  `WORKDIR_ACTIVE`, and draft one PR per repository.
- **The spec id, after it closed:** the archived folder is what remains to commit, on a
  branch of its own cut from `BASE_BRANCH`: ask its name and create it with
  `git checkout -b`, allowed for this one case.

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
`Requires` row before any other work** — this is the only skill in the pipeline that
mutates the repository, so a failed precondition stops the run before the first
`git add`, not after it.

**Requires**

| Condition | If it fails |
|---|---|
| `pwd` == `WORKING_DIRECTORY` (absolute path, from the profile) | `cd` there before running anything |
| `WORKDIR_DONE` (`work/done/spec-<number>/`) exists | If only `WORKDIR_ACTIVE` (`work/active/spec-<number>/`) exists → stop: "Run `/sync spec-<number>` first — `/sdd-commit` works on the already-archived story, not on `work/active/`." If neither exists → stop and ask for the correct story number |
| That folder contains `spec.md` (or its legacy `hu.md`) and — in `full` and `standard` — `plan.md` | Say which one is missing and ask before continuing: `spec.md` feeds the PR body in every tier, and `plan.md` feeds the commit grouping where the tier wrote one. `tier: fast` (spec.md front matter, absent → `full`) writes no plan and closes in `spec.md`'s `## AC Coverage`: there the grouping comes from that single criterion — one logical group, hence one commit. Never invent ACs or groups |
| `git branch --show-current` ∉ {`main`, `master`, `BASE_BRANCH`} | Stop and ask the user to switch to the story's working branch. The two literals are checked **on top of** the profile's key, exactly as `/sdd-build` and `/sdd-hotfix` do: a project whose `BASE_BRANCH` is `develop` still must never take commits on `main`, and this is the one skill that writes history |
| `git status --porcelain` is not empty | Nothing to commit. Check `git log` — the commits may already exist from an earlier run; report what you found and stop instead of drafting a PR for an empty change |

**Produces** — the next step belongs to the user, not to another skill

- N commits on the current branch, one per logical group of `plan.md`'s tasks —
  or one for the whole story when the tier wrote no plan, since a `fast` story has a
  single criterion and therefore a single group. Each one created only after the index
  was verified (Step 3)
- every group accounted for: committed, or explicitly listed as unrelated and left
  uncommitted (Step 5). No group goes unmentioned
- the PR title and body printed in the chat, plus a ready-to-run `gh pr create`
  command — text for the user, never executed

**Writes** — nothing outside this list

- the git index and the current branch's history (`git add`, `git restore --staged`,
  `git commit`)

No file on disk: this skill creates, edits, moves and deletes nothing. Not the
story's artifacts under `work/done/spec-<number>/` (that's `/sdd-sync`), not the source
code (that's `/sdd-build` or `/sdd-hotfix`), not the living docs (that's `/sdd-sync`).

**Never** — regardless of what the user asks inside this flow

- **Allowed, and executed here:** `git status`, `git diff`, `git log`,
  `git branch --show-current`, `git add <explicit paths>`,
  `git restore --staged <path>`, `git commit -m`.
- **Forbidden:** `git push`, `git merge`, `git rebase`, `git checkout -b`,
  `git commit --amend`, `git reset --hard`, `gh pr create` — anything that publishes,
  shares or rewrites state. They are delivered as ready-to-run text; if the user
  insists, they confirm and run it themselves, outside this skill.
- **Also forbidden:** `git add -A` and `git add .` — they stage what nobody inspected,
  which is the exact failure Step 3's index checklist exists to prevent.

**Reverting** — the commits are local until someone pushes them:
`git reset --soft HEAD~<n>` returns the last n commits to the index without touching
the working tree, and `git restore --staged <path>` takes a wrongly staged file back
out. That is the entire safety net, and it holds only while nothing has been pushed —
which is precisely why `git push` sits in `Never`.

**Escalates** — a change whose story membership isn't clear (Step 2), files already
staged by something before this run (Step 3), or an index that doesn't match the
expected group after a `git add`. Ask; never guess and never commit "to save time".

**Degrades** — if `/sdd-sync` skipped the gates or `CI_GATES` is unbound, the PR body's
Testing section says the gates were not run. Never report a pass you didn't see.

**Profile keys**

- `STORY_ID_PATTERN`, `WORKDIR_DONE` — the story's id and its archived workspace,
  written throughout this document as `spec-<number>` and `work/done/spec-<number>/`
- `WORKDIR_ACTIVE` — only to tell "not synced yet" from "wrong story number" in `Requires`
- `WORKING_DIRECTORY`, `BASE_BRANCH` — the two gates in `Requires`, and the PR's base
- `CI_GATES` (port) — named (not run) in the PR body's Testing section (Step 4)
- `GIT_LANGUAGE` — the language of the commit descriptions and of the PR title and body;
  unset or `null` means English. See "Output language"
- `OUTPUT_LANGUAGE` — see "Output language"
- `COMMIT_SKILLS`, `COMMIT_CONVENTION_FILES` — the project's commit conventions, loaded in Step 2; null/empty means plain conventional commits

---

## Step 1: Read the story artifacts

From `work/done/spec-<number>/` (already archived by `/sdd-sync`):

- `spec.md` — goal (As/I want/So that) and ACs → feed the PR body. This is the one input
  in every tier, `fast` included.
- `plan.md` — executed tasks → feed the commit grouping. `full` and `standard` only: a
  `fast` story has none, and its `spec.md`'s `## AC Coverage` — one line for its single
  criterion — stands in for the tasks, grouping the story into one commit.

## Step 2: Inventory the working tree

```bash
git status --porcelain
git diff --stat
git log --oneline -10
```

- Split the changes into (a) ones that belong to this story and (b)
  unrelated changes (other work in progress on the same branch). When in
  doubt, ask the user — don't assume.
- **Load the project's commit conventions** before drafting any message: every skill in
  `COMMIT_SKILLS` (by name) and every file in `COMMIT_CONVENTION_FILES` (read it). Where
  they define the message shape (ticket prefix, allowed types, length, body/footer), they
  override the default below; where they are silent, the default holds. A listed skill or
  file that doesn't exist: say so and continue with the rest. The Step 3 index checklist and
  the `Never` list are not overridable by a convention.
- **Always use conventional commits** as the floor, regardless of past repo style. Unless a
  loaded convention says otherwise, every
  message is `type(scope): description` — imperative mood, no period at end,
  description in `GIT_LANGUAGE` (profile, language block; English when unset),
  regardless of `ARTIFACT_LANGUAGE`. The `type` and the `scope` are identifiers and
  stay as the convention spells them. Scopes match the module/package name
  (e.g. `finances`, `ledger`, `core`, `shared`). See
  [conventionalcommits.org](https://www.conventionalcommits.org/).

## Step 3: Group and execute commits

### The index checklist — before every single commit, no exceptions

> Real incident that motivated this rule: a `git add <the task's files>`
> followed by `git commit` without checking the index swept in 31 unrelated
> files that were already `staged` from a previous session (deletes from old
> stories). The resulting commit mixed the story's changes with unrelated
> ones. Never assume the index is empty at the start.

1. `git status --porcelain` **before** touching anything — note what's
   already in the index (non-empty first column = already staged by
   something before this run).
2. If something already staged doesn't belong to the current commit group →
   warn the user and `git restore --staged <path>` those files before
   continuing (doesn't touch the working tree, only the index — reversible).
3. `git add <exact files of the group>` — name explicit files, never
   `git add -A` nor `git add .`.
4. `git status --porcelain` **after** the `add` — confirm the index
   contains **exactly** the expected files, no more, no less.
5. Only then, `git commit -m "..."`.

If step 4 shows anything unexpected, stop and resolve it before committing —
don't push forward "to save time".

### Executing the groups

For each logical group (aligned with `plan.md`'s tasks where the tier wrote a plan —
never one giant commit; a `fast` story has exactly one group, so exactly one commit):

1. Run the index checklist above.
2. `git commit -m "..."` using conventional-commit format:
   `type(scope): description` in `GIT_LANGUAGE` (or the loaded convention's shape).
3. Repeat for the next group.

The commit covering the `work/done/spec-<number>/` archive (the `mv`
`/sdd-sync` already ran) goes in its own `docs(<scope>):` commit, or gets folded
into the last one — decide explicitly and say so in the summary.

Unrelated changes identified in Step 2 stay uncommitted — list them in the
final summary so the user decides what to do with them.

## Step 4: Draft the PR (text only, not executed)

**Title** — conventional commit plus the story key (the short title in `GIT_LANGUAGE`):

```
<type>(<scope>): spec-<number> <short story title in GIT_LANGUAGE>
```

e.g. `feat(movement): spec-0009 add transfers between own accounts` in English.

**Body** (markdown, in `GIT_LANGUAGE`; the example below is in English, so write the
section headings and the prose in the configured language). The testing line reports the gate result
`/sdd-sync` already produced in its Step 2; write the result, not where it came from —
a PR is read by people who don't run this pipeline, and naming the skill that
produced a line tells them nothing they can act on:

```markdown
## Summary
<As/I want/So that from spec.md, condensed in 2-3 lines>

## Implemented features
- <feature 1 based on ACs>
- <feature 2 based on ACs>

## Acceptance criteria
- [x] AC1 …
- [x] AC2 …

## Main changes
- <module/task> — <what was done>

## Documentation
- Story archived in `work/done/spec-<number>/`

## Testing
- `CI_GATES` (tests) ✓ — or "not run"

## Migrations
- `<timestamp>-<Name>` — <what it creates/alters> (or "None")
```

Print the title and the full body in the chat, and close with the
ready-to-run command (not executed) — the base is `BASE_BRANCH` from the
profile (e.g. `develop`), never a hardcoded branch name:

```bash
gh pr create --base <BASE_BRANCH> --title "<title>" --body "<body>"
```

## Step 5: Close-out summary

Report, in this order:

1. Commits executed (short hash + message for each).
2. Unrelated changes left uncommitted (if any).
3. PR title and body + ready-to-run `gh pr create` command.

Then stop — push and opening the PR stay in the user's hands.

---

## Example

A full worked run — the commit grouping and the drafted PR — is in
`references/example.md`. Read it when the shape of the output is in doubt.

---

## Common Issues

The 5 that **interrupt a run** — it stops, or the call goes back to the user.
Every other failure mode is in `references/common-issues.md`, with its cause and
resolution.

| Issue | Cause | Resolution |
|---|---|---|
| `work/done/spec-<number>/` doesn't exist | `/sdd-sync` hasn't run yet | Stop — suggest `/sync spec-<number>` first |
| The index has unexpected files after a `git add` | Something was left staged from a previous session | Stop, `git restore --staged <path>`, re-verify before committing |
| `git status --porcelain` is empty | The commits already ran, or `/sdd-sync` left nothing pending | Check `git log`; report it and stop — don't draft a PR for an empty change |
| Current branch is the base branch | The user forgot to switch branches | Stop immediately, ask them to switch to the working branch |
| User asks to run `git push` or `gh pr create` | Out of this skill's scope | Remind them those are text commands for the user to run; don't execute them even if asked within this flow — confirm explicitly outside the skill if they insist |

---

## Output language
**Conversational output** follows `~/.agents/references/chat-conventions.md` - the six blocks (announce, progress, question, summary, stop, handoff).

**Commit descriptions and the PR title and body follow `GIT_LANGUAGE`** (profile, language
block), deliberately independent of `ARTIFACT_LANGUAGE`: git history and the PR are the
repo's shared record, read outside the project. Unset or `null` means English, so a
project that never declares the key keeps the previous behavior. The commit `type` and
`scope`, the story key and every path or symbol quoted from the code are identifiers and
stay verbatim. The language is the profile's decision, not this skill's.
