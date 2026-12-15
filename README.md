# SDD — a spec-driven development pipeline for coding agents

This repository is the ecosystem: **skills** (the pipeline stages and the convention
guides), **agents** (the subagents those stages delegate to for parallel or bulk
work), **stack packs**
(per-language wiring and artifact templates), **scripts** (the validators) and
**contracts** (what all of the above agree on).

The skills are global — installed once, they work on any project. One file adapts them
to each one: `.agents/profile.yaml` at the project root, created by `/sdd-bootstrap`.
Nothing here is project-specific.

This README is the map. The operational detail lives in each `SKILL.md`; this is the
flow, what each stage produces, and the rules they share.

## Install

```bash
npm install                 # js-yaml, used by the validators
npm run skills:sync         # link skills/ into ~/.claude/skills (OpenCode reads it too)
npm run agents:sync         # write the agents in each tool's native format
```

Both sync commands have a `:check` / `--dry-run` twin that shows what would change
without writing. Then, from a project: `/sdd-bootstrap` to create its profile, and
`/healthcheck` to verify everything holds together.

```bash
npm test                    # the parsers, the gates and the ecosystem's own consistency
npm run skills:check        # the ecosystem alone
```

`npm test` runs on every push and pull request, on Linux and Windows both
(`.github/workflows/checks.yml`) — the scripts resolve paths and emit shell
strings for hooks, and those differ between the two. The suite covers the
artifact parsers (`scripts/lib/`), the gates end to end over throwaway story
workspaces, the read-only guard, and one integration test asserting this repo
passes its own validator: the whole point is that a rename goes red here rather
than being discovered by a skill following a dead reference.

## Flow

The whole chain, which is what `full` — the default tier — runs:

```
/sdd-spec → /sdd-route → /sdd-prepare → /sdd-scan → /sdd-clarify → /sdd-route → /sdd-design → /sdd-plan → /sdd-build → /sdd-sync → /sdd-commit
```

| Skill | Input | Output |
|---|---|---|
| `/sdd-spec` | raw text or a tracker export (feature, bug, debt, incident, chore) | `spec.md`, typed |
| `/sdd-route` | `spec.md` — and, in its review run, `context.md` and the decision log | the story's route: the `tier` (inferred first, then confirmed or raised) and the `build_mode` |
| `/sdd-prepare` | the item | a fresh base branch + the story's working branch (`.branch`) |
| `/sdd-scan` | `spec.md` | `context.md` — the affected components surveyed, with detected gaps |
| `/sdd-clarify` | `spec.md` + `context.md` | precise ACs with scenarios and a decision log |
| `/sdd-design` | `spec.md` + `context.md` | `design.md` + `docs/` (contract, model, diagrams) — `full` only |
| `/sdd-plan` | the approved artifacts | `plan.md` — numbered tasks, each with its verification, plus a consolidated `### File Tree` — `full` and `standard` |
| `/sdd-build` | `plan.md` — or `spec.md` in the `fast` tier | code + green checks — `plan.md`'s tasks `[X]` and its `## AC Coverage`, or in `fast` the criterion closed in `spec.md`'s `## AC Coverage` |
| `/sdd-sync` | the closed story | module docs reconciled, workspace moved to `work/done/` |
| `/sdd-commit` | `work/done/` | commits + a drafted PR (never pushes) |

A stage is conditional in two ways: the carril, which drops `/sdd-design` in `evidence`
(see "Build modes"), and the tier, which drops `/sdd-scan`, `/sdd-clarify`, the review
`/sdd-route`, `/sdd-design` and `/sdd-plan` as it narrows (see "Execution tiers"). `/sdd-prepare` is the one condition
that belongs to the repository rather than to the story: it runs only when the base
isn't fresh.

Each skill has one responsibility: `/sdd-scan` surveys, `/sdd-clarify` decides the
ambiguities, `/sdd-route` decides the tier and the build mode. `/sdd-route` runs twice —
right after the specification, from the input alone, and after clarification, with the
survey and the decisions in view.

Two orchestrators chain the stages so nobody types them one by one — they implement
nothing and every stage keeps its own gates:

```
/sdd-spec  →  /sdd-ready  →  [/sdd-design]  →  /sdd-forge  →  /sdd-commit
 (review)     route · prepare ·   full+tdd      plan · build ·   (review)
              scan · clarify ·    only          sync
              route review
```

`/sdd-ready` is interactive — it relays the stages' questions. `/sdd-forge` is not.

**How much of that chain a story runs is its execution tier** (see "Execution tiers").
`full` — the default, and the absence of the field — is the line above. `standard` drops
`/sdd-design`. `fast` goes `/sdd-spec → /sdd-route → /sdd-prepare → /sdd-build → /sdd-sync`.

**Support skills:** `/sdd-ready` (spec → ready for design, relaying the stages' questions) ·
`/sdd-forge` (plan → build → sync, unattended) · `/sdd-hotfix`
(post-build defect traced to an ambiguous AC) · `/sdd-refine` (targeted artifact
corrections) · `/sdd-status` (where a story sits) ·
`/healthcheck` (validate the ecosystem) · `/sdd-rules` (the project's non-negotiables) ·
`/sdd-docs` (C4 Level 1/2) · `/sdd-bootstrap` (the profile) · `/hexagonal-audit` (turns
architecture debt into draft stories).

## Execution tiers

A story declares **how much of the pipeline it runs** in `spec.md`'s front matter.
`/sdd-route` infers it from the input right after the specification is written — never
by asking, and never by reading the code, which is `/sdd-scan`'s survey — and writes it
with its reason. **The absence of the field means `full`**, so every story predating this axis
keeps every stage it had.

```yaml
tier: fast                # fast | standard; absent → full
```

| | `full` (default) | `standard` | `fast` |
|---|---|---|---|
| Applies to | features, multi-component changes, schema or contract changes, critical integrations | a change circumscribed to one component, with no contract or schema change | a defect or small refactor with a single criterion |
| `/sdd-scan`, `/sdd-clarify` | required | required | skipped |
| `/sdd-design` | required | skipped | skipped |
| `/sdd-plan` | required | required — a flat, atomic breakdown, no `[P]` groups | skipped |
| `/sdd-build` reads | `plan.md` | `plan.md` | `spec.md`, and it closes there |
| `## AC Coverage` lives in | `plan.md` | `plan.md` | `spec.md` |

`fast` is not "the pipeline with the checks turned off". It replaces the omitted stages
with three things written into `spec.md` before any code exists: **exactly one**
acceptance criterion, a `## Change Surface` naming the files and symbols the change is
confined to, and the **check** that closes it. `/sdd-build` executes it, runs the check
and appends `## AC Coverage` to that file; a change that reaches outside the declared
surface stops the build instead of widening it. The working branch, the pre-close suite,
the provenance check and the archive run in every tier.

**The guardrail — four layers, only the first configurable**, the same shape as
`build_mode`'s. The item's `type` must be in `FAST_TIER_TYPES` / `STANDARD_TIER_TYPES`
(profile, defaults `[bug, debt, chore]` and `[feat, bug, debt, incident, chore]`);
`spec.md` must carry a non-empty `## Tier Rationale`; `validate-artifacts.mjs` rejects
the story mechanically when either fails; and a reduced tier whose check cannot run
**stops** rather than closing by eye. Features stop at `standard` and incidents at
`full`: a new capability, or a production remediation, is rarely one symbol wide.

**The inference is provisional and moves one way.** `/sdd-route`'s review run may
*raise* a tier — it adds work, never removes it — writing the reason into
`## Tier Rationale`. Lowering is the developer's decision: `/sdd-route` asks and never
takes it on its own. The contract is `~/.agents/contracts/TIERS.md`; the reading that
picks the value is `sdd-route/references/tier-inference.md`.

## Parts of a spec

A spec that spans several repositories, or has a deploy in the middle, can declare
`## Slices`: parts that own their criteria, depend on each other or run in parallel, and
walk their own flow. The spec stays one contract.

```
once:          /sdd-spec → /sdd-route → /sdd-prepare → /sdd-scan → /sdd-clarify → /sdd-route (approves the parts)
code part:     /sdd-route spec-0010.1 → /sdd-prepare → … → /sdd-sync → /sdd-commit
gate part:     /sdd-sync spec-0010.2        (records the evidence)
close:         /sdd-sync spec-0010          (every part closed) → /sdd-commit spec-0010
```

A part that depends on another starts once that one is merged. Two parts in the same
repository at once use a `git worktree`. The contract is `~/.agents/contracts/SLICES.md`.

## Build modes

A story declares its carril in `spec.md`'s front matter. `/sdd-route` resolves it, and
**the absence of the field means `tdd`** — so every story predating this axis is
unaffected.

```yaml
build_mode: evidence      # absent → tdd
```

The invariant is the same in both: **every AC has a declared, executable way of being
checked.** TDD is one implementation; `evidence` is another, for deliverables no test
suite covers (docs, ADRs, research, skills) and for code where red-first is impossible
by construction (a pure refactor, an infra chore, a data migration).

| | `tdd` (default) | `evidence` |
|---|---|---|
| `/sdd-design` | required | skipped — as in every reduced tier (see "Execution tiers") |
| Implementation order | the sequence diagram | dependencies between deliverables |
| Per-task cycle | red → implement → green | (baseline) → change → check green |
| Verification port | `TESTS` | `VERIFY` |
| An `## AC Coverage` line points at | a test | the command that proves it |

Unchanged in both: `Task 0`, the AC → Task traceability table, the `[P]` groups, and
the rule that a `✗` in `## AC Coverage` is an unfinished build. Those three are plan
constructs, so they exist wherever a plan does — `full` and `standard`; a `fast` story
keeps the same closing rule without them, in `spec.md`.

**The guardrail — three layers, only the first configurable.** The relaxed carril is
deliberately hard to reach: the item's `type` must be in `EVIDENCE_MODE_TYPES`
(profile, default `[debt, chore, incident]`); `spec.md` must carry a non-empty
`## Build Mode Rationale`; and `validate-artifacts.mjs` plus `/sdd-plan`'s step 0 reject
the story mechanically when either fails. A fourth follows from the port model:
`VERIFY` unbound **stops** the run rather than degrading to "reviewed by eye". And
`/sdd-route` may never choose `evidence` on its own — it is always asked.

## The profile

`.agents/profile.yaml` is the only thing that adapts these global skills to a project:
a `SCHEMA_VERSION` plus named blocks (`identity`, `items`, `intake`, `paths`,
`language`, `vcs`, `stack`, `docs`, `mcp`) holding uppercase keys, plus `ports`.

A key holding `null` is **not configured**: the skill uses the fallback its own
contract declares. It never means "unknown" — a required key left null is an error.
Artifact file names (`spec.md`, `context.md`, `design.md`, `plan.md`) are a contract
between skills, not settings.

Which keys a skill reads is listed in that skill's own `Contract` block. The schema
is `contracts/sdd-profile.template.yaml`; the reasoning behind each value is
`skills/sdd/sdd-bootstrap/references/profile-guide.md`.

```bash
node ~/.agents/scripts/validate-profile.mjs .agents/profile.yaml
```

## Language

Three axes, three profile keys — no skill decides the language on its own:

| Axis | Key | Covers |
|---|---|---|
| Conversation | `OUTPUT_LANGUAGE` | announcements, questions, closing reports |
| Artifact prose | `ARTIFACT_LANGUAGE` | the text inside every artifact |
| Identifiers | `IDENTIFIER_LANGUAGE` | paths, classes, fields, endpoints, YAML keys — **and code comments and test names**, which belong to the codebase rather than to the artifact prose |

No skill ships a default for any of the three. `IDENTIFIER_LANGUAGE` in particular
is read, never assumed: a project that leaves it null gets a warning from
`validate-profile.mjs`, not English by default.

**Structural headings stay in English regardless.** They are a contract between
skills, parsed by name: `## Acceptance Criteria`, `## Ambiguity Resolution`,
`## Build Mode Rationale`, `## Tier Rationale`, `## Change Surface`,
`## Technical Context`, `## Global Architecture Impact`,
`## Design Decisions`, `### AC → Task traceability`, `### File Tree`,
`## AC Coverage`, and `Task N`.
Translating one breaks the pipeline; only the text *under* it follows
`ARTIFACT_LANGUAGE`. Front-matter keys and values are identifiers too.

**The git surface follows `GIT_LANGUAGE`** (English when unset): commit descriptions and
the PR title and body — shared history read outside the project.

## Ports

A skill never names a tool. It names a **capability** — a port — and the profile's
`ports` block says which command, agent or MCP tool provides it here:

`TESTS` · `VERIFY` · `CI_GATES` · `CONTRACT_LINT` · `CONTRACT_DIFF` ·
`DIAGRAM_CHECK` · `API_CLIENT_EXPORT` · `PROJECT_GRAPH` · `CODE_SURVEY`

Each port holds an ordered adapter list per operation, resolved in layers (stack packs
first, profile on top). The first **available** adapter wins; one that resolves and
then fails is a real failure and propagates. A port with no usable adapter is
*unbound*, and the skill applies the degraded behavior its own `Degrades` row
declares — the profile never decides that.

The catalog — operations, placeholders, consumers and how to add one — is
`contracts/PORTS.md`.

## The artifacts never name the pipeline

An artifact says **what** it specifies, designs or plans — never which skill wrote it,
at which PHASE, or which Step of another skill produced a line in it. No "written by
`/sdd-clarify`", no "(via `/sdd-sync`)", no "see PHASE 3.5". The same rule the code follows for
AC numbers applies here, for the same reasons: the reader of a `spec.md`, a living doc
or a PR body does not run this pipeline, the stage names change when a skill is
refactored, and a citation nothing validates is a second source of truth.

Two consequences worth naming, because both are easy to leak:

- A template's `<!-- -->` comments are instructions to whoever fills it in. They are
  **not** content: they never reach the artifact, and neither do the `[bracketed]`
  placeholders explaining what to write.
- Referencing the **story** is different and stays allowed — `spec-0042` in a decision
  log entry or a flow's `introduced_by` is project traceability, not a signature.

`validate-artifacts.mjs` warns when a story's artifacts break this.

## The artifacts cite paths relative to the project

Every path an artifact writes down is **relative to the project root** —
`work/active/spec-0042/plan.md`, `docs/rules.md`, `apps/api/src/…`. The ecosystem's
own files are the one exception, and they are cited as `~/.agents/…`, which names a
location without naming a machine.

Nobody types `C:\Users\styve\.agents\docs\rules.md` into a spec on purpose. It arrives
as evidence: a validator or a shell prints an absolute path, and the line is quoted
whole into the artifact — where it survives the commit, the review and the archive,
and is false on every clone but the one it was written on.

So the scripts don't print them either. `scripts/lib/paths.mjs` is the one place that
decides how a path is spoken: relative to the working directory, `~/…` outside it but
under home, absolute only when it is neither — at which point the absoluteness is the
finding. The single exception is the `root` field of the `--json` reports, which is
what everything else in them is relative to.

`validate-artifacts.mjs` warns when a story's artifacts carry one anyway. It knows the
four spellings that leak — a Windows drive, a POSIX home, a WSL or Git-Bash mount, a
`file://` URL — and, because the profile tells it where the project root is, it also
catches a project living anywhere else (`/srv/app/…`), which no pattern could tell
from a route. A route (`/api/v1/invoices`), a command (`/sdd-design`) and a `~/…` citation
are not machine paths and never fault.

## Artifact checks

Two scripts answer mechanically what a skill would otherwise judge by eye. Both run
from the project root and resolve the profile themselves.

```bash
node ~/.agents/scripts/status.mjs [<story-id>] [--json] [--all]
node ~/.agents/scripts/validate-artifacts.mjs <story-id> [--strict] [--json] | --all
```

**`status.mjs`** models the pipeline as a dependency graph and computes each stage
from what is on disk, so `/sdd-status` renders an answer instead of deriving one. It also
flags a *regression* — an unfinished stage sitting behind finished ones, where
`/sdd-hotfix` is the way back in.

**`validate-artifacts.mjs`** checks that the artifacts hold their shape: the
structural headings above, AC numbering and scenario form, the traceability table
against `spec.md`'s ACs, every task's `**Files:**` path against the `### File Tree`,
and `## AC Coverage` with zero `✗` — in `plan.md`, or in `spec.md` for a `fast` story,
which has no plan to close in. It checks both axes of the front matter too: `build_mode`'s
guardrails (`EVIDENCE_MODE_TYPES`, `## Build Mode Rationale`) and the tier's (the
allowlist, `## Tier Rationale`, one criterion for `fast`, `## Change Surface` with a
declared check, and no `[NEEDS CLARIFICATION]` marker — the pass that would resolve one
is the stage the tier omits). It also warns when an
artifact names the pipeline instead of its subject, or cites a path that only exists
on one machine (the two sections above). It validates only what exists, so a story at
the context stage is not faulted for having no plan.
Exit codes: `0` valid · `1` issues · `2` could not run.

It runs at the gates each skill declares — `/sdd-plan`'s Step 0 and `/sdd-build`'s Step 0,
`/sdd-forge`'s preflight, `/sdd-sync`'s `Requires`, and `/healthcheck --all`. `/sdd-status`
never runs it: it reports the stage and names the command as the next step.

```bash
node ~/.agents/scripts/validate-code-provenance.mjs [<base-ref>] [--working] [--json]
```

**`validate-code-provenance.mjs`** is the same rule applied to the other direction:
the **code** carries no reference to the story that produced it. It reads the added
lines of `BASE_BRANCH...HEAD` and **fails** on any that cite an AC, a task, a `work/`
path or the project's own story id (`STORY_ID_PATTERN`, so `HU-1234` is caught where
that is the spelling). `plan.md` and the docs are exempt — the traceability belongs
there. `/sdd-build` (Step 3.2) and `/sdd-hotfix` (PHASE 6) run it before closing.

It also prints **notes** — never failures — for loose `//` comments on single
properties, the shape `design-principles` asks you to replace with a better name.
That half stays advisory on purpose: a project that adopts JSDoc/TSDoc documents its
properties by standard, and no script can tell which convention is in force. A story
id in code is wrong everywhere; a documented property is wrong only sometimes, and
the difference belongs in the exit code.

## Repository layout

```
skills/       sdd/ (the pipeline) · conventions/ (loaded via stack.SKILLS) · meta/
agents/       provider-agnostic subagents + targets.yaml (native formats)
stacks/       generic · typescript · nestjs — ports.yaml + artifact templates
scripts/      the validators and the sync tools
  lib/        the parsers they share (story, profile, skills, prose)
  hooks/      the guard scripts targets.yaml wires into each provider
  test/       node:test suites — `npm test`
contracts/    PORTS.md · TIERS.md · sdd-profile.template.yaml · artifacts/<artifact>/ (one per artifact)
references/   chat-conventions.md, shared by every skill
```

A guard script lives in `scripts/hooks/` and is referenced from `targets.yaml`
through `{AGENTS_ROOT}`, which `sync-agents.mjs` resolves to this repo's absolute
path at emit time. That indirection is the whole point: a literal path there
works on the machine that wrote it and silently disables the guard everywhere
else — and a control that fails to start is worse than one that isn't declared.

The source tree groups skills by **who owns the knowledge**; the installed tree is
flat and generated, so **skill names must be unique across categories**. Both Claude
Code and OpenCode resolve `<root>/<name>/SKILL.md`, and `sync-skills.mjs` links each
source skill into `~/.claude/skills/<name>` — it only manages links pointing into the
source tree, never silently replacing a real directory it finds there.

Agents declare a `tier` and semantic `capabilities`, naming no concrete model or tool;
`agents/targets.yaml` translates that into each host's native format. That `tier` is the
**model** tier (`reasoning` / `balanced` / `fast`) and has nothing to do with a story's
execution tier, which is the `tier` of `spec.md`'s front matter — two axes on two
different objects, which is why they are spelled in the same word and never read by the
same script. Installed files
carry a `GENERATED` marker and the script refuses to overwrite anything without it —
**always edit the source**.

Stack packs are **config + templates only**; all knowledge lives in skills. A project
lists them in `STACK_REFS`, ordered base → specific, and a later pack overrides an
earlier one per port operation and per template file. A template resolves most specific
pack first, then to the **floor** the artifact's own contract carries
(`contracts/artifacts/<artifact>/`) — so a project with no pack, or a pack with nothing
for that path, still resolves one.

**Contracts** sit in `contracts/` rather than inside a skill because more than one skill
reads them: filing them under `/sdd-bootstrap` would have a validator and three stack packs
reaching into one skill's folder for something that is not its property. The rule: **what
more than one skill must agree on lives there; what a single skill consults on its own
lives in that skill's `references/`.** Two kinds live there:

- `PORTS.md` · `sdd-profile.template.yaml` — what the tooling validates against.
- `artifacts/<artifact>/` — one pipeline artifact's rules: what it requires, how it is
  generated, how it is checked, who may change it afterwards and who reads it. The
  producer, every consumer and the validators read the same file, which is the point;
  the layout, the front matter and the required sections are `contracts/artifacts/README.md`.
