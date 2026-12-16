# Slices — one spec, several parts

A spec can be split into **parts** (`slices`), sequential, parallel or mixed. The spec
stays one contract (one problem, one list of criteria); each part walks its own flow.
A spec with no `## Slices` section behaves exactly as before: this file does not apply.

## Declaring them

In `spec.md`, the section heading, column names and `code` / `gate` stay in English:

```markdown
## Slices

| # | Name | Type | ACs | Depends on |
|---|---|---|---|---|
| 1 | migrate-logic | code | AC-1 | — |
| 2 | deploy | gate | AC-2 | 1 |
| 3 | clean-legacy | code | AC-3 | 2 |
```

- Every criterion belongs to exactly one part. One that spans two is split.
- `Name` is kebab-case; `Depends on` lists part numbers; no cycles.
- `code` changes repositories; `gate` changes none (a deploy, a manual operation).
- A `tier: fast` spec has no parts, and a part has no parts of its own.
- The developer approves the division. Clarification happens once, on the spec.

## A part's id and folder

`spec-0010.2` is part 2 of `spec-0010`, in `<spec folder>/slices/2-<name>/`:

| File | Holds |
|---|---|
| `slice.md` | front matter `tier` / `build_mode` and their rationales; `## Change Surface` and `## AC Coverage` (`fast`); `## Repos`; `## Evidence` (`gate`); `## Closure` |
| `context.md`, `design.md`, `plan.md`, `docs/`, `.branch` | as for a whole story |

**Resolving a part id**, for every stage:

- its criteria are the ones its row lists, read from the spec's `spec.md`, which a part
  never edits;
- wherever a skill says `work/active/spec-<number>/`, read the part's folder; wherever it
  says it writes `spec.md`, the part writes `slice.md`;
- its `tier` and `build_mode` are `slice.md`'s, never inherited from the spec;
- code commands run in each `Path` of `## Repos`, never assumed to be the main checkout;
- a precondition that asks for `spec.md` is met by the spec's, not by a file in the part's
  folder.

`status.mjs <part>` and `validate-artifacts.mjs <part>` accept the id.

## The workspace is the only copy

The story folders live in the workspace (the main checkout). Part branches and pull
requests carry code and living docs, never the spec folder, which is committed once,
after the spec closes. So when a part is prepared, changes under `WORKDIR_ACTIVE` and
`WORKDIR_DONE` do not make a tree dirty.

## `slice.md` sections

```markdown
## Repos

| Repo | Base | Path |
|---|---|---|
| payments | 1a2b3c4 | payments |
| ledger | 5d6e7f8 | .worktrees/spec-0010.2-adapt/ledger |

## Evidence

<command and its output, or what the developer confirmed, with a reference>

## Closure

**Synced:** 2026-01-01

**Merged:** `ledger` (confirmed)
```

`Repo` is the repository's directory from the project root (`.` in a mono-repo), `Base`
the commit the branch was cut from, `Path` where its code is checked out.

## When a part is closed

| Type | Closed when |
|---|---|
| `code` | `**Synced:**` is written **and** every repo of `## Repos` is merged into the base branch |
| `gate` | `## Evidence` is not empty **and** its dependencies are closed |

Merged is read from git, then from `gh pr list`; when neither can tell, the developer
confirms it and a `**Merged:**` line records it. A part can start only when every part it
depends on is closed. Parts with no dependency between them run at the same time, and
none writes in another's folder (the one exception: recording a merge confirmation on a
finished dependency). Living docs and the decisions log travel on each part's branch.

States: `blocked` → `ready` → `in-progress` → `synced` (awaiting merge) → `closed`.

## Branches and worktrees

One branch name per part, in every repository it touches, each with its own pull request.

A part works in the normal checkout. When that checkout is on the branch of another part
that is not closed, the part gets a worktree instead:

```bash
git -C <repo> fetch origin
git -C <repo> worktree add -b <branch> <path> origin/<BASE_BRANCH>
```

The local base branch may be stale, since the occupied checkout is never pulled. With no
remote, cut from `<BASE_BRANCH>`.

`<path>` comes from `WORKTREE_PATTERN` (default
`.worktrees/{{STORY_ID}}.{{SLICE}}-{{SLICE_NAME}}/{{REPO}}`; `{{REPO}}` is dropped in a
mono-repo). Add its root to `.git/info/exclude`.

## Closing the spec

An explicit run on the spec id, once every part is closed: remove the parts' worktrees
with `git worktree remove` (never `--force`; one with pending changes stays and is
reported), then archive the spec folder, parts included.
