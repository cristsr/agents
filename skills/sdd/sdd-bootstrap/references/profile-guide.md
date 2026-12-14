# Profile guide — the reasoning behind the keys

The template (`~/.agents/contracts/sdd-profile.template.yaml`) carries the contract: blocks,
keys and one-line comments. This file carries what doesn't fit in a comment — the
decisions a value encodes and the ones it silently makes for the whole pipeline.

Read it when filling a profile for the first time, when a key's default doesn't fit
the project, or when a skill reports a value it can't act on.

---

## Schema versions

`SCHEMA_VERSION` is the profile's contract with the validator, not a changelog:
it moves only when a profile written against the old shape would be *misread*
under the new one. Adding a key does not move it — an unknown key is a warning,
and a missing one falls back; the tier axis arrived exactly that way, with
`FAST_TIER_TYPES` and `STANDARD_TIER_TYPES` added to the `items` block while this
number stayed where it was, because a profile written before them still reads
correctly and the skills fall back to the same defaults. Renaming a block, moving a
key between blocks, or changing what a value means does move it, because those are
the changes a validator cannot detect and a skill would act on wrongly.

| Version | Shape | Migrating from it |
|---|---|---|
| 1 | Markdown, numbered sections (`## 3. Stack`) | Run `/sdd-bootstrap`: it rewrites the file as YAML blocks. Key **names** are unchanged — only their container is. Skills no longer cite "section &lt;n&gt;", and `validate-skills.mjs` reports any that still do. |
| 2 | YAML: `SCHEMA_VERSION` + named blocks + `ports` | `docs.DESIGN_OUTPUT_MODE` was renamed to `docs.DOC_UNIT`, and its values `full`/`full-flow` to `story`/`use-case`. Rename the key and map the value; nothing else moves. The bump is not cosmetic: under the new shape a profile still carrying the old key falls back to `story`, so a project documenting per use case would silently start writing per-story artifacts — the one failure a validator cannot detect on its own. |
| 3 | Same shape, `docs.DOC_UNIT` naming the documentation unit | Current. |

`validate-profile.mjs` names the migration in the failure itself, so a stale
profile reports what to do rather than which digit it expected:

```bash
node ~/.agents/scripts/validate-profile.mjs .agents/profile.yaml
```

**When bumping the version**, three things move together: the constant in
`validate-profile.mjs`, the `SCHEMA_VERSION` line in the template, and a row in
this table with its migration. A bump without the row leaves every project on
the old version with a failure it cannot act on.

---

## How the skills read a value

The profile is read whole, once, at the start of a run: `Read .agents/profile.yaml`.
There is no per-key lookup command — a skill that needed fifteen values would pay
fifteen shell calls for what one file read already answers.

Because the file is read rather than executed, its **shape is the guarantee**. Three
conventions keep it unambiguous:

| Convention | Meaning |
|---|---|
| A key holds `null` | Not configured. The skill uses the fallback its own contract declares. |
| A key is absent | Same as `null` — but the validator warns, because absence is usually an oversight, not a decision. |
| A key holds a list | Always a list, even with one item. `ITEM_TYPES: [feat]`, never `ITEM_TYPES: feat`. |

`null` never means "unknown". A required key left null is an error the validator
reports, not a gap for a skill to guess its way around.

**Citing keys.** A skill names a key by its bare name — `` `MODULE_ROOT` `` — and adds
the block only when the name alone is ambiguous or the reader needs to find it:
`` `MODULE_ROOT` (stack block) ``. Key names are unique across blocks, so a bare name
always resolves.

**Validate after every edit**, whether you or `/sdd-bootstrap` wrote it:

```bash
node ~/.agents/scripts/validate-profile.mjs .agents/profile.yaml
```

The script derives the valid key names from the template, so a key it calls unknown
is either a typo or a key that was never registered. It checks required values,
enums, list types, paths that must exist on disk, and the cross-key rules below.

---

## EVIDENCE_MODE_TYPES — who may leave the TDD carril

A story declares its carril in `spec.md`'s front matter: `build_mode: tdd` (the
default, and what the absence of the field means) or `build_mode: evidence`, where an
acceptance criterion is closed by an executable check over the deliverable — the
`VERIFY` port — instead of by a test written red-first.

That second carril exists for work the first one cannot express: a deliverable that is
not code (documentation, ADRs, a research spike, a skill or prompt definition), and
code where red-first is impossible by construction (a pure refactor, an infra chore, a
data migration). It is **not** a fast lane for work that simply lacks tests.

`EVIDENCE_MODE_TYPES` is the first of three guardrails and the only configurable one:

| Layer | Where it lives | Configurable |
|---|---|---|
| Which item types may opt in | `EVIDENCE_MODE_TYPES` (items block) | yes — this key |
| A non-empty `## Build Mode Rationale` in `spec.md` | the artifact contract | no |
| `validate-artifacts.mjs` + `/sdd-plan`'s step 0 re-check | the validator | no |

The default `[debt, chore, incident]` fits most repositories: `feat` and `bug` deliver
runtime behavior, which is exactly what a test is for. Widening it is a deliberate
edit someone can find in a diff — which is the point, and the reason the decision does
not live inside a conversation. A repository whose deliverables are mostly not code
(a documentation site, a skills ecosystem) is the legitimate case for adding `feat`.
`[]` turns the carril off entirely.

Two coherence rules the validator enforces: every type listed must exist in
`ITEM_TYPES`, and declaring eligible types while leaving `VERIFY` unbound raises a
warning — the mode would be nominally available with nothing to verify anything, and
`/sdd-plan` stops on such a story rather than running it.

---

## FAST_TIER_TYPES and STANDARD_TIER_TYPES — who may skip stages

A story declares how much of the pipeline it runs in `spec.md`'s front matter: `tier:
fast`, `tier: standard`, or no `tier` field at all. This axis is **not** the other half of
`build_mode` — it decides **which stages exist**, never how a criterion is closed. Both
fields may appear on one story, and every combination means something: a `chore` that
regenerates a lockfile is `fast` + `evidence`; a `feat` that adds an endpoint is `full` +
`tdd`.

| Tier | The stages it omits | What it pays instead |
|---|---|---|
| `full` | nothing — the pipeline as documented | — |
| `standard` | design: no `design.md`, no `docs/`, no API contract and no data model | `## Tier Rationale` in `spec.md`; `/sdd-plan` still runs and still orders the work |
| `fast` | planning: no clarification pass, no design and no plan | `## Tier Rationale`, `## Change Surface` and exactly one acceptance criterion in `spec.md`, plus the check that proves it — `/sdd-build` appends `## AC Coverage` there |

**The default is the absence of the field**: a story with no `tier` is `full`, which is
what every story written before this axis existed is. There is deliberately no
**DEFAULT_TIER** key, and none should be invented — a profile decides who may *enter* a
reduced tier, never which tier a story gets by default.

`FAST_TIER_TYPES` and `STANDARD_TIER_TYPES` are the first of four guardrails, and the
only configurable one:

| Layer | Where it lives | Configurable |
|---|---|---|
| Which item types may enter the tier | `FAST_TIER_TYPES`, `STANDARD_TIER_TYPES` (items block) | yes — these keys |
| A non-empty `## Tier Rationale` in the artifact | the artifact contract — the decision is written where a reader can audit it | no |
| `validate-artifacts.mjs`, re-checked at the start of the stages that run | the validator | no |
| No silent degradation: a reduced tier whose check cannot run stops the story | the consuming skill | no |

The defaults `[bug, debt, chore]` and `[feat, bug, debt, incident, chore]` fit most
repositories, and the asymmetry between them is deliberate. `feat` is absent from
`FAST_TIER_TYPES` because a new capability with one criterion is still a capability, and
`standard` is the tier that keeps the clarification pass without charging for a design.
`incident` is absent from both reduced tiers because a production remediation is rarely
confined to one symbol. Widening either list is a deliberate, auditable edit of
`.agents/profile.yaml` — never a decision taken inside one conversation. `[]` disables
that tier for the project.

Three coherence rules the validator enforces: a type listed in either key but absent from
`ITEM_TYPES` is an issue, since no item could ever carry it and the list would read as
enabled while admitting nothing; a type in `FAST_TIER_TYPES` that
`STANDARD_TIER_TYPES` excludes is a warning, because a type may skip the design stage
but not the clarification one; and declaring eligible fast types while neither
`TESTS.module` nor `TESTS.full` is bound is a warning — a fast story closes its criterion
by running its check, and with nothing bound it stops instead of degrading.

These two keys only decide who may enter. The axis itself — the three tiers, how the
tier is inferred from the input, how a story escalates, and what no tier ever relaxes —
is `~/.agents/contracts/TIERS.md`.

---

## Language — what ARTIFACT_LANGUAGE governs

`ARTIFACT_LANGUAGE` governs the **prose** of `spec.md`, `context.md`, `design.md`,
`plan.md`, the flow docs, the architecture docs, `docs/decisions.md`, `docs/rules.md`
and the OpenAPI `summary` / `description` fields. When it is null it follows
`OUTPUT_LANGUAGE`. No skill translates to English on its own: what a project writes
in its artifacts is this key's decision.

The key does not govern everything that is not prose — each category for its own
reason:

1. **Structural headings are a contract, not prose.** The skills locate them by
   exact name (`## Acceptance Criteria`, `## Ambiguity Resolution`, `## Global
   Architecture Impact`, `## Design Decisions`, `Task N`), so translating a heading
   breaks the pipeline the same way renaming `plan.md` would. Only the text
   **under** each heading follows `ARTIFACT_LANGUAGE`. English is simply the
   language the contract was written in.
2. **Identifiers are names, not sentences.** Paths, class names, fields, endpoints,
   YAML and frontmatter keys, error codes, table and column names are matched
   verbatim. Whether a team names things in English or another language is
   `IDENTIFIER_LANGUAGE`'s decision, and only that key's — no skill carries a
   default for the code surface, so a project that leaves it null leaves each skill
   guessing per file. Set it to what the codebase already does.
2b. **Code comments and test names go with the code**, so they follow
   `IDENTIFIER_LANGUAGE` too, not `ARTIFACT_LANGUAGE`. A comment sits one line
   above the symbol it explains and a test name *is* the sentence a symbol makes:
   splitting the two languages inside one file costs the reader more than either
   choice would on its own. The boundary is the file, not the grammar — prose that
   lives in an artifact follows the artifact, prose that lives in a `.ts` follows
   the code.

   What a comment may **say** is a separate question, and not a language setting:
   only what the code cannot say about itself, and never a reference to the story's
   artifacts (`AC-3`, `spec-0042`, `Task 7`). The story workspace is archived by
   `/sdd-sync` and the AC numbers move when `/sdd-refine` or `/sdd-hotfix` run, so a code
   comment citing one becomes a dead and then a lying pointer. That rule lives in
   the `design-principles` skill, § "Comments", and `/sdd-build` applies it while
   writing.
3. **The git surface is shared, and `GIT_LANGUAGE` decides its language.** Commit
   descriptions and the PR title and body are prose, but they are history read outside
   the project — CI, other teams, future maintainers. `GIT_LANGUAGE` null means English
   so the shared record stays readable to everyone; a team that works in another
   language sets it. The commit type and scope and the story key are never translated.
   Branch descriptions are `/sdd-prepare`'s and stay English unless the developer names
   the branch otherwise.

`OUTPUT_LANGUAGE` is separate from all of it: it is what the skills speak in chat —
announcements, questions, reports — and it never touches a file.

---

## The documentation block

The `docs` block points at the living docs **by folder, not by file**. The file
names inside each folder are conventions every skill shares — the same way
`spec.md`, `context.md` and `plan.md` are a fixed contract in the story workspace:

| Key | Points at | Fixed file names inside |
|---|---|---|
| `DOCS_ARCHITECTURE` | the C4 Level 1/2 folder | `context.md`, `containers.md` |
| `DOCS_MODULE` | the folder pattern for per-module docs (e.g. `apps/<app>/docs/`) | `<module>/api.yaml`, `<module>/<artifact>.md` |

The components themselves are not a docs key: they are identified from the stack
block's `MODULE_ROOT` — the folder where the code lives. Its subdirectories are the
components, and a component's docs are `<component>/README.md` and `<component>/docs/`
(the "docs next to the code it describes" rule, which `/sdd-sync` enforces as hard).

Because a folder outlives the files inside it, moving or renaming a doc never breaks
the profile. Two decisions ride on top of these pointers.

**The API contract axis** (`API_CONTRACT_MODE`) is `delta` by default **in any
project**: `/sdd-design` emits only the item's paths and schemas, and `/sdd-sync` merges them
into the module's canonical `api.yaml` — creating it if absent. This is why
`DOCS_MODULE` becomes required under `delta`: without the folder, the merge has no
destination. Switch to `full` only if you'd rather each story carry a complete
`docs/api.yaml` that `/sdd-sync` copies as is.

**The documentation-unit axis** (`DOC_UNIT`) says what a single document describes. It
is `story` by default: one diagram and one component doc per item. Moving to
`use-case` — one living document per use case, which stories create, modify or
deprecate — means setting the whole set together:

| Key | Value under `use-case` |
|---|---|
| `DOC_UNIT` | `use-case` — complete `flows/*.md` with inline `sequenceDiagram` |
| `DOCS_UNIT_FLOWS` | `<unit>/flows/<use-case>.md` |
| `DOCS_UNIT_README` | `<unit>/README.md` — arc42-lite + component `flowchart` (C4 L3) |
| `DIAGRAM_CHECK` (port) | the project's gate, e.g. `npm run docs:validate` |

There is no separate "sync mode": how `/sdd-sync` consumes the design delta follows
`DOC_UNIT` — `use-case` replaces each `flows/*.md` whole, `story` copies
the Markdown artifacts as is. One key, one decision.

Half of the set is worse than none of it: `/sdd-design` writes flows that `/sdd-sync` has
nowhere to put, or `/sdd-sync` replaces files nothing produces. The validator refuses a
half-configured pair for exactly this reason.

The `DIAGRAM_CHECK` port is what keeps the diagrams honest — it checks that every
identifier in a diagram names a real symbol in the code. Left unbound, the living
documents drift silently and the diagrams become fiction.

---

## Ports: capabilities, not tools

The `ports` block is the only one that doesn't hold plain values. A skill never names
a tool — it names a capability and calls it, and this block says what provides that
capability here. Swapping Jest for pytest is one line in this block; no skill changes,
because no skill ever knew about Jest.

The full catalog — every port, its operations, its placeholders and which skills
consume it — is `~/.agents/contracts/PORTS.md`. Four things decide most of the wiring:

**Most of it is already wired.** Adapters resolve in layers: the stack packs
(`<STACK_REFS>/ports.yaml`, base → specific) carry the stack idiom, and this file
overrides on top, **per operation**. `null` inherits, a list overrides, and `[]`
means "this project genuinely doesn't have that capability — ignore the packs". A
TypeScript project inherits its test runner, its contract linter and its collection
exporter without writing a single command; a NestJS project layers the `nestjs` pack
on top; what almost every project writes is `CI_GATES`, because no two repos run
their gates alike.

The dividing line: if the answer would be the same in any project of this stack, it
belongs in the pack. If it depends on how *this* repo is wired — an nx target, a
custom npm script, a CI entry point — it belongs here. `/sdd-bootstrap` reads
`package.json`, the CI workflow and the test config to fill in that second half
rather than asking you for commands the repo already declares.

**Order is preference, not sequence.** Each operation holds a list; the first
*available* adapter wins and the rest are never consulted. `CODE_SURVEY` is the port
where this matters most, because its adapters differ in **depth**:

1. a graph adapter (`mcp:mcp__codegraph__codegraph_explore`) returns call paths and
   blast radius —
   the only depth that answers "what breaks if I change this";
2. `agent:sdd-code-explorer` returns a structured inventory without call paths. It is
   global and language-agnostic, so **no per-project installation is needed**;
3. `inline` returns the same inventory, spent against the main context.

`?model=` on an agent adapter is the single point where a project picks the
explorer's model: the skill passes it as the `model` parameter, which takes
precedence over the agent's frontmatter. **Do not duplicate the agent into
`.claude/agents/` just to change its model** — Claude Code replaces the whole
definition rather than merging it, so the copy silently drifts from the global one.

**A failure is not an absence.** If an adapter resolves and then exits non-zero, that
result reaches the skill; the next adapter is *not* tried. Otherwise a red test suite
would fall through to a second runner and be reported green.

**Unbound is a domain decision, not a config one.** A port with no usable adapter
sends the skill to its own `Degrades` row. That is why this block has no
`on_unbound` setting: whether a missing capability is a warning or a full stop
belongs to the skill, and a project cannot turn `/sdd-build`'s test gate into a warning
by editing a profile.

---

## The stack packs

`STACK_REFS` is a **list** of pack paths, ordered base → specific — always a list,
even when the project points at a single pack (`[ ~/.agents/stacks/generic ]`). A bare
path still resolves, and the validator warns on it: the layered form is what a project
grows into, and a scalar has to change shape the day a second pack arrives. Each pack is a
layer; the later it sits, the more specific it is. **Packs hold configuration and
templates, nothing else** — all knowledge lives in the skills:

| In a pack | What it holds |
|---|---|
| `ports.yaml` | the layer's default port adapters — the first wiring layer |
| `references/` | the artifact templates the skills fill, and the ones the packs override — `context-template.md`, `api-template.md`, `data-model-template.md`, `task-structure-template.md`, `scan-guide.md`, `openapi-to-dto-mapping.md`. A pack overrides a template an artifact contract declares as a floor; the contract's own copy is what a project with no pack resolves to |

The layers in practice:

- `~/.agents/stacks/typescript/` — the **language ecosystem**: jest adapters, the
  task template (jest flavor). Usable alone by any TS project, NestJS or not.
- `~/.agents/stacks/nestjs/` — the **framework templates**: the Nest-flavored
  artifact templates. Layers on top of a language pack; it contributes no port
  adapters of its own.

The per-framework **knowledge** (DI binding, module blueprint, exception filters,
audit material) is NOT in a pack — it lives in the `nestjs` **skill** (`skills/nestjs/`),
loaded by name through `stack.SKILLS`. That is the responsibility split: skills own
the rules, packs own the wiring and the artifact shapes. A skill never depends on a
pack; a pack only feeds the `<STACK_REFS>/references/...` templates.

A NestJS TypeScript project points at both — `STACK_REFS: [ ~/.agents/stacks/typescript,
~/.agents/stacks/nestjs ]` — and a plain TypeScript project (Express, CLI, frontend)
points at `typescript` only. The list is the reason peras and manzanas no longer mix:
nothing Nest-specific reaches a project that never added the `nestjs` pack, and
nothing Nest-specific is loaded as knowledge unless `stack.SKILLS` names `nestjs`.

**Resolution** — for any resource (`ports.yaml` operation or `references/<file>`),
search the packs from the **most specific (last) to the least (first)**; the first
pack that provides it wins, and what no pack provides falls back to the **floor the
artifact's contract carries** (`~/.agents/contracts/artifacts/<artifact>/`), which is
stack-generic. When `STACK_REFS` is null there is no pack layer at all — skills use
those floors and inherit no adapters. A template and its floor are one document in two
places only while a pack genuinely overrides it; a copy that is byte-identical to the
floor is a duplicate, and gets deleted.

**Stack knowledge is not a profile key, and it is not a pack key either.** How this
stack injects a dependency, shapes a DTO or lays out a module is documented in the
framework skill's own files — the `nestjs` skill's `references/nestjs-binding.md`
spends a section on *why* ports are abstract classes rather than interfaces;
the `api-contract` artifact contract's `openapi-to-dto-mapping.md` carries the full
field-by-field mapping; `<STACK_REFS>/references/scan-guide.md` says what to read and
what to skip
per file type. A one-line key summarizing any of them adds nothing a
skill can act on and creates a second version to keep in sync. When a skill needs that
knowledge, it reads the document.

This is also why the profile declares no injection style, no DTO shape and no survey
target list: the
question "how does this stack do X" is never a project setting. What *is* a project
setting is which stack you are on (`LANGUAGE`, `FRAMEWORK`, `STACK_REFS`) and where
its code lives (`MODULE_ROOT`).

---

## MCP servers

`mcp.EXPECTED` lists the MCP servers the pipeline relies on. The harness is what
actually provides them (`.mcp.json`); this key only declares which ones matter here,
which buys two things:

1. **An `mcp:` adapter can be checked.** Adapter names follow the harness convention
   `mcp__<server>__<tool>` (Claude Code; opencode spells the same tool `<server>_<tool>`,
   e.g. `codegraph_codegraph_explore`), so the validator extracts the server and
   confirms it is expected. An adapter naming a server nobody declared would never be available, and
   the port would silently fall through to a shallower one forever.
2. **`/healthcheck` can report a missing server** instead of leaving you to wonder why
   surveys got shallow.

A pack may offer an `mcp:` adapter the project hasn't declared — `CODE_SURVEY` ships
with `mcp:mcp__codegraph__codegraph_explore` first in both packs. That is an
*opportunity*, not
a requirement: without `codegraph` in `EXPECTED` the adapter is skipped and the chain
moves to the agent, and the validator says so as a note. Declaring it in the profile's
own `ports` while leaving it out of `EXPECTED` is a different thing — a file
contradicting itself — and that is an issue.

## Commit conventions (`vcs.COMMIT_SKILLS`, `vcs.COMMIT_CONVENTION_FILES`)

How `/sdd-commit` words its commits beyond plain conventional commits. `COMMIT_SKILLS` lists skill names (e.g. `conventional-commit`), `COMMIT_CONVENTION_FILES` lists paths (e.g. `docs/git-convention.md`); both null by default. `/sdd-commit` loads them before drafting and they win over its default shape, never over the index checklist or its `Never` list.
