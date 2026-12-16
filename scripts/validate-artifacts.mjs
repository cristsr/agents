#!/usr/bin/env node
// validate-artifacts.mjs — validates a story's artifacts against the structural
// contract the SDD skills share.
//   node ~/.agents/scripts/validate-artifacts.mjs <story-id> [--strict] [--json]
//   node ~/.agents/scripts/validate-artifacts.mjs --all [--strict]
//
// The README already declares that the structural headings are a contract
// between skills — `## Ambiguity Resolution`, `## Global Architecture Impact`,
// `## Design Decisions`, `### AC → Task traceability`, `## AC Coverage`, `Task N` —
// and that translating one breaks the pipeline. Until now nothing enforced it.
// This does, mechanically, at the gates each skill declares.
//
// It validates only what EXISTS: a story at the `context` stage is not faulted for
// having no plan.md. What it refuses to accept is an artifact that exists and lies
// about its shape.
//
// Exit codes: 0 = valid · 1 = issues found · 2 = could not run (unknown story)

import { loadProfile, listStories, storyIdMatcher, key } from './lib/profile.mjs';
import { rel as toRel, machinePaths } from './lib/paths.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  readStory, frontMatter, acceptanceCriteria, clarificationMarkers,
  tasks, taskFiles, traceability, acCoverage, hasHeading, section,
  buildMode, BUILD_MODES, tier, TIERS, changeSurface, pipelineFootprint,
} from './lib/story.mjs';
import { parseSlices, sliceDirName, sliceIssues } from './lib/slices.mjs';

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const strict = argv.includes('--strict');
const all = argv.includes('--all');
const storyArg = argv.find((a) => !a.startsWith('--')) ?? null;

const profile = loadProfile();

if (!storyArg && !all) {
  console.error('usage: validate-artifacts.mjs <story-id> [--strict] [--json] | --all');
  process.exit(2);
}

const targets = all
  ? listStories(profile, 'active').filter((id) => storyIdMatcher(profile).test(id))
  : [storyArg];

const reports = [];
for (const id of targets) {
  const report = validate(id);
  if (!report) {
    if (!all) {
      console.error(`FAIL: no story workspace for "${id}".`);
      process.exit(2);
    }
    continue;
  }
  reports.push(report);
}

render(reports);

// ── Validation ──────────────────────────────────────────────────────────────

function validate(storyId) {
  const story = readStory(profile, storyId);
  if (!story.dir) return null;

  const issues = [];
  const warnings = [];
  const notes = [];        // counts, rendered in the header
  const observations = []; // quality signals that are not defects
  const issue = (artifact, message) => issues.push({ artifact, message });
  const warn = (artifact, message) => warnings.push({ artifact, message });

  const closed = story.location === 'done';
  // Clarified means /sdd-clarify wrote its decision log. context.md alone no longer
  // says so: /sdd-scan writes it first, and a story between the two is mid-pipeline.
  const clarified = hasHeading(story.text.spec, 'Ambiguity Resolution');
  const mode = buildMode(story.text.spec);
  const evidence = mode === 'evidence';
  if (evidence) notes.push('evidence mode');
  // The tier is the other axis: `build_mode` says how a criterion is closed, the tier
  // says which stages exist at all. Absent means `full`, exactly as absent means `tdd`.
  const storyTier = tier(story.text.spec);
  const fastTier = storyTier === 'fast';
  const reducedTier = storyTier !== 'full';
  if (reducedTier) notes.push(`${storyTier} tier`);

  // ── spec.md ───────────────────────────────────────────────────────────────
  const acs = acceptanceCriteria(story.text.spec);
  if (!story.files.spec) {
    issue('spec.md', 'missing — every story starts here (/sdd-spec)');
  } else {
    const fm = frontMatter(story.text.spec);
    const itemTypes = key(profile, 'ITEM_TYPES', ['feat', 'bug', 'debt', 'incident', 'chore']);
    if (!fm) {
      warn('spec.md', 'no front-matter — `type` and `origin` are what /sdd-clarify and /sdd-design frame the item with');
    } else {
      if (!fm.type) warn('spec.md', 'front-matter has no `type`');
      else if (Array.isArray(itemTypes) && itemTypes.length && !itemTypes.includes(fm.type)) {
        issue('spec.md', `front-matter type "${fm.type}" is not one of ITEM_TYPES (${itemTypes.join(', ')})`);
      }
      if (!fm.origin) warn('spec.md', 'front-matter has no `origin`');

      // ── build_mode: the two guardrails a script can enforce ────────────────
      // A story with no `build_mode` is TDD, which is why the relaxed carril is
      // the only one that has anything to prove here.
      if (fm.build_mode && !BUILD_MODES.includes(mode)) {
        issue('spec.md', `front-matter build_mode "${fm.build_mode}" is not one of: ${BUILD_MODES.join(', ')} (absent means tdd)`);
      } else if (evidence) {
        const eligible = key(profile, 'EVIDENCE_MODE_TYPES', ['debt', 'chore', 'incident']);
        if (Array.isArray(eligible) && fm.type && !eligible.includes(fm.type)) {
          issue('spec.md', `build_mode "evidence" is not open to type "${fm.type}" — eligible types are (${eligible.join(', ')}). Widen EVIDENCE_MODE_TYPES in .agents/profile.yaml if this project's deliverables warrant it; never force the field`);
        }
        const rationale = section(story.text.spec, 'Build Mode Rationale');
        if (!hasHeading(story.text.spec, 'Build Mode Rationale')) {
          issue('spec.md', 'build_mode "evidence" without a `## Build Mode Rationale` section — the mode is only valid when why-not-TDD and what-verifies-it are written down');
        } else if (!rationale) {
          issue('spec.md', '`## Build Mode Rationale` is empty — state why TDD does not apply and which check closes the ACs instead');
        }
      }

      // ── tier: the axis that decides which stages exist ─────────────────────
      // A story with no `tier` field is `full`, which is why only a story that
      // declares one has anything to prove here — the same shape as the build_mode
      // guardrails above, one level up. A `tier: full` written explicitly is an
      // escalation recorded in place, so it keeps the rationale and nothing else.
      if (fm.tier && !TIERS.includes(storyTier)) {
        issue('spec.md', `front-matter tier "${fm.tier}" is not one of: ${TIERS.join(', ')} (absent means full)`);
      } else if (fm.tier) {
        const tierRationale = section(story.text.spec, 'Tier Rationale');
        if (!hasHeading(story.text.spec, 'Tier Rationale')) {
          issue('spec.md', `tier "${storyTier}" without a \`## Tier Rationale\` section — the tier is only valid when why the full flow does not apply, and what covers the stages it omits, are written down`);
        } else if (!tierRationale) {
          issue('spec.md', '`## Tier Rationale` is empty — state the signals that matched and what closes the criterion instead');
        }
        if (reducedTier) {
          const tierKey = fastTier ? 'FAST_TIER_TYPES' : 'STANDARD_TIER_TYPES';
          // The documented defaults, spelled out rather than derived from ITEM_TYPES:
          // a fallback that followed the item types would widen the tier's allowlist
          // the moment a project adds a type, and widening it is meant to be a
          // deliberate edit of the profile.
          const eligible = key(profile, tierKey, fastTier
            ? ['bug', 'debt', 'chore']
            : ['feat', 'bug', 'debt', 'incident', 'chore']);
          if (Array.isArray(eligible) && fm.type && !eligible.includes(fm.type)) {
            issue('spec.md', `tier "${storyTier}" is not open to type "${fm.type}" — eligible types are (${eligible.join(', ')}). Widen ${tierKey} in .agents/profile.yaml if this project's items warrant it; never force the field`);
          }
        }
      }
    }

    if (!hasHeading(story.text.spec, 'Acceptance Criteria')) {
      issue('spec.md', 'missing `## Acceptance Criteria` — a structural heading, never translated');
    } else if (acs.length === 0) {
      issue('spec.md', '`## Acceptance Criteria` holds no `### AC-N:` heading — the ACs are the only contract with the rest of the pipeline');
    } else {
      acs.forEach((ac, i) => {
        // A part keeps the numbers its spec gave its criteria.
        if (!story.slice && ac.number !== i + 1) {
          issue('spec.md', `${ac.id} breaks the numbering — ACs are numbered in order of appearance, expected AC-${i + 1} (line ${ac.line})`);
        }
        if (!ac.title) warn('spec.md', `${ac.id} has no title after the colon (line ${ac.line})`);
        if (!ac.body) issue('spec.md', `${ac.id} has an empty body — an AC with no criterion is not verifiable (line ${ac.line})`);
        // Scenarios are optional; when present, their shape is not.
        ac.scenarios.forEach((s) => {
          if (!s.name) warn('spec.md', `${ac.id} has a "#### Scenario:" heading with no name`);
          if (!s.hasWhen || !s.hasThen) {
            issue('spec.md', `${ac.id} scenario "${s.name}" is missing **WHEN** or **THEN** — a scenario without both is not executable`);
          }
        });
        // /sdd-clarify only rewrites an AC in EARS when it fails testability, so
        // neither form is mandatory — but an AC with no EARS wording and no
        // scenario is the shape ambiguity hides in. Worth naming, not failing.
        if (clarified && !ac.ears && ac.scenarios.length === 0) {
          observations.push(`${ac.id} ("${ac.title}") has neither EARS wording nor a scenario`);
        }
      });
      notes.push(`${acs.length} ACs`);
    }

    const markers = clarificationMarkers(story.text.spec);
    if (markers.length) {
      const where = markers.map((m) => `line ${m.line}`).join(', ');
      if (clarified) issue('spec.md', `${markers.length} unresolved [NEEDS CLARIFICATION] marker(s) after /sdd-clarify (${where}) — /sdd-design refuses to proceed while any remain`);
      else warn('spec.md', `${markers.length} [NEEDS CLARIFICATION] marker(s) pending (${where}) — /sdd-clarify resolves them`);
    }

    if (fastTier && story.files.context) {
      warn('context.md', 'present in a `tier: fast` story — that tier runs no survey');
    }

    // ── tier: fast, the guardrails a script can enforce ──────────────────────
    // The tier omits the clarification pass, the design and the plan, so what those
    // stages would have established has to be in the spec before any code exists: one
    // criterion, no open question, a declared surface, and the check that closes it.
    if (fastTier) {
      if (acs.length !== 1) {
        issue('spec.md', `tier "fast" requires exactly one acceptance criterion — this spec carries ${acs.length}. The tier omits the clarification pass, the design and the plan; run the story at "standard" when it has more than one criterion`);
      }
      if (markers.length) {
        issue('spec.md', `tier "fast" with ${markers.length} unresolved [NEEDS CLARIFICATION] marker(s) — the pass that resolves them is the one this tier omits, so an item whose input is silent about something that changes the implementation cannot run fast`);
      }
      const surface = changeSurface(story.text.spec);
      if (surface === null) {
        issue('spec.md', 'tier "fast" without a `## Change Surface` section — the tier writes no plan and no design, so the files the change is confined to and the check that closes it are the only scope contract the build has');
      } else {
        if (!surface.paths.length && !surface.symbols.length) {
          issue('spec.md', '`## Change Surface` names no file or symbol — `**Confined to:**` takes at least one backtick-quoted path or symbol');
        }
        for (const p of surface.paths) {
          if (!existsSync(join(profile.root, p))) {
            warn('spec.md', `\`## Change Surface\` declares "${p}", which does not exist under the project root — a fast-tier change modifies what is already there`);
          }
        }
        if (!surface.command) {
          issue('spec.md', '`## Change Surface` names no check — `**Check:**` takes the command that closes the criterion, in backticks');
        }
      }
    }
  }

  // ── slices ────────────────────────────────────────────────────────────────
  const slices = story.slice ? null : parseSlices(story.text.spec);
  if (slices) {
    for (const message of sliceIssues(slices, acs.map((a) => a.id), storyTier)) issue('spec.md', message);
    notes.push(`${slices.length} slices`);
    if (closed) {
      for (const part of slices) {
        const path = join(story.dir, 'slices', sliceDirName(part), 'slice.md');
        const doc = existsSync(path) ? readFileSync(path, 'utf8') : '';
        const done = part.type === 'gate'
          ? Boolean(section(doc, 'Evidence'))
          : /\*\*Synced:\*\*\s*\S/.test(section(doc, 'Closure') ?? '');
        if (!done) issue('spec.md', `archived with slice ${part.number} (${part.name}) not closed`);
      }
    }
  }
  if (story.slice?.type === 'gate' && (story.files.design || story.files.plan)) {
    warn('slice.md', 'a `gate` part closes with evidence — it has no design and no plan');
  }

  // ── design.md ─────────────────────────────────────────────────────────────
  if (story.files.design) {
    if (reducedTier) {
      // Only `full` has a design stage: `standard` and `fast` omit it, and the way
      // back is `full`, not the tier above the one the story is in.
      warn('design.md', `present in a \`tier: ${storyTier}\` story — that tier omits the design stage. Raise the story to \`full\`, or drop the artifact`);
    }
    if (!hasHeading(story.text.design, 'Global Architecture Impact')) {
      issue('design.md', 'missing `## Global Architecture Impact` — always present, never inferred; /sdd-sync reads it to decide whether to invoke /sdd-docs');
    } else {
      const body = section(story.text.design, 'Global Architecture Impact') ?? '';
      if (!/\b(yes|no|sí|si|none|ninguno)\b/i.test(body)) {
        issue('design.md', '`## Global Architecture Impact` carries no yes/no answer — /sdd-sync cannot decide whether the architecture docs need refreshing');
      }
    }
    for (const heading of ['Module Components', 'Quality Gates Validation']) {
      if (!hasHeading(story.text.design, heading)) warn('design.md', `missing \`## ${heading}\` (the design-md contract)`);
    }
  }

  // ── plan.md ───────────────────────────────────────────────────────────────
  const taskList = tasks(story.text.plan);
  const doneTasks = taskList.filter((t) => t.done);
  if (story.files.plan && fastTier) {
    warn('plan.md', 'present in a `tier: fast` story — the tier writes no plan, and the close belongs to `## AC Coverage` in spec.md. Raise the tier, or delete the file');
  }
  if (story.files.plan) {
    const trace = traceability(story.text.plan);
    if (trace === null) {
      issue('plan.md', 'missing the `### AC → Task traceability` table — /sdd-build refuses to start without it');
    } else if (acs.length) {
      for (const ac of acs) {
        if (!trace.has(ac.id.toUpperCase())) {
          issue('plan.md', `${ac.id} is absent from the traceability table — never save a plan with an uncovered AC`);
        } else if (!/task\s*\d/i.test(trace.get(ac.id.toUpperCase()))) {
          issue('plan.md', `${ac.id} maps to no task in the traceability table ("${trace.get(ac.id.toUpperCase())}")`);
        }
      }
      for (const id of trace.keys()) {
        if (!acs.some((ac) => ac.id.toUpperCase() === id)) {
          warn('plan.md', `the traceability table lists ${id}, which no longer exists in spec.md`);
        }
      }
    }

    if (taskList.length === 0) {
      issue('plan.md', 'no `### Task N:` heading found — /sdd-build and /sdd-hotfix locate tasks by that exact name');
    } else {
      if (taskList[0].id !== 'Task 0') {
        issue('plan.md', `the first task is "${taskList[0].id}", not Task 0 — Task 0 verifies the working branch and is always first`);
      }
      const numbered = taskList.filter((t) => t.number !== null);
      numbered.forEach((t, i) => {
        if (t.number !== i) {
          issue('plan.md', `task numbering breaks at "${t.id}" (line ${t.line}) — expected Task ${i}`);
        }
      });
      notes.push(`${doneTasks.length}/${taskList.length} tasks`);
    }

    const files = taskFiles(story.text.plan);
    if (files.length) {
      const tree = section(story.text.plan, 'File Tree');
      if (!tree) {
        issue('plan.md', 'missing `### File Tree` — every task with Create/Modify/Delete/Test files needs it consolidated in the header');
      } else {
        for (const f of files) {
          if (!tree.includes(f.path)) {
            issue('plan.md', `${f.taskId}'s ${f.kind.toLowerCase()} path "${f.path}" is missing from \`### File Tree\` (line ${f.line}) — regenerate it after editing a task's Files`);
          }
        }
      }
    }

    const coverage = acCoverage(story.text.plan);
    const built = taskList.length > 0 && doneTasks.length === taskList.length;
    if (built || closed) {
      if (!coverage) {
        issue('plan.md', built
          ? 'every task is [X] but there is no `## AC Coverage` section — /sdd-build appends it, and /sdd-sync reads it before closing the story'
          : 'archived without a `## AC Coverage` section — /sdd-sync reads it before closing the story');
      } else {
        const uncovered = coverage.filter((r) => r.uncovered);
        if (uncovered.length) {
          issue('plan.md', `${uncovered.length} AC(s) marked ✗ in AC Coverage (${uncovered.map((r) => r.id).join(', ')}) — a ✗ is an unfinished build, not a footnote`);
        }
        for (const ac of acs) {
          if (!coverage.some((r) => r.id === ac.id.toUpperCase())) {
            issue('plan.md', `${ac.id} has no line in "## AC Coverage" — one line per AC in spec.md, no more and no fewer`);
          }
        }
        // What counts as "a concrete reference" depends on the carril: a test path
        // in tdd, a quoted command or an artifact path in evidence. The evidence
        // mode has no red-first step to vouch for the check, so the reference is
        // the only thing standing between a ✓ and an assertion — it is an issue
        // there, not the warning it can afford to be in tdd.
        const reference = evidence ? /`[^`]+`|[./]\w+/ : /[./]\w+/;
        const unreferenced = coverage.filter((r) => r.covered && !reference.test(r.text));
        for (const r of unreferenced) {
          if (evidence) issue('plan.md', `${r.id} is marked ✓ with no evidence — an evidence-mode line names the command that proves it (in backticks) or the artifact path and its validator`);
          else warn('plan.md', `${r.id} is marked ✓ with no concrete test reference`);
        }
      }
    }
  }

  // ── `## AC Coverage` in spec.md: how a `tier: fast` story closes ───────────
  // The tier writes no plan, so the section that proves every criterion moves to the
  // artifact the tier kept. The gate is the same one the plan carries — one line per
  // AC, no ✗ — and stricter about the reference: with no plan there is no task whose
  // verification could vouch for the check, so the line has to name it.
  if (fastTier && story.files.spec) {
    const specCoverage = acCoverage(story.text.spec);
    if (specCoverage) {
      for (const r of specCoverage) {
        if (r.uncovered) {
          issue('spec.md', `${r.id} is marked ✗ in \`## AC Coverage\` — a ✗ is an unfinished build, not a footnote`);
        } else if (!/`[^`]+`/.test(r.text)) {
          issue('spec.md', `${r.id} is marked ✓ with no check — a fast-tier line names the command that proves it, in backticks`);
        }
      }
      for (const ac of acs) {
        if (!specCoverage.some((r) => r.id === ac.id.toUpperCase())) {
          issue('spec.md', `${ac.id} has no line in "## AC Coverage" — one line per AC in spec.md, no more and no fewer`);
        }
      }
    } else if (closed) {
      issue('spec.md', 'archived without a `## AC Coverage` section — a fast-tier story closes there, and the archive step reads it before moving the workspace');
    }
  }

  // ── the artifacts don't name the pipeline ─────────────────────────────────
  // README § "The artifacts never name the pipeline". Reported once per artifact
  // with the first offending line, so a template pasted whole doesn't drown the
  // report in identical warnings.
  // A part's composed spec has no line numbers of its own: what it wrote is slice.md.
  const ARTIFACTS = [story.slice ? ['slice', 'slice.md'] : ['spec', 'spec.md'], ['context', 'context.md'], ['design', 'design.md'], ['plan', 'plan.md']];
  for (const [id, name] of ARTIFACTS) {
    const marks = pipelineFootprint(story.text[id]);
    if (!marks.length) continue;
    const first = marks[0];
    const more = marks.length > 1 ? `, and ${marks.length - 1} more line(s)` : '';
    warn(name, `line ${first.line} ${first.reason}: "${truncate(first.text)}"${more} — the artifact records the decision, not who made it`);
  }

  // ── the artifacts carry no machine paths ──────────────────────────────────
  // README § "The artifacts cite paths relative to the project". The leak is
  // never typed: a validator or a shell prints an absolute path and the line is
  // quoted into the artifact, where it stops being true the moment anyone else
  // clones the repo. Same reporting shape as above — first line, then a count.
  for (const [id, name] of ARTIFACTS) {
    const found = machinePaths(story.text[id], profile.root);
    if (!found.length) continue;
    const first = found[0];
    const more = found.length > 1 ? `, and ${found.length - 1} more line(s)` : '';
    warn(name, `line ${first.line} cites a path from one machine ("${truncate(first.match, 50)}")${more} — write it relative to the project root`);
  }

  // ── closed stories ────────────────────────────────────────────────────────
  // The equivalent of `openspec validate --archived`: a story only leaves
  // work/active with its plan fully executed.
  if (closed && taskList.length && doneTasks.length !== taskList.length) {
    issue('plan.md', `archived with ${taskList.length - doneTasks.length} task(s) still unchecked — /sdd-sync should not have closed it`);
  }

  return {
    storyId,
    location: story.location,
    dir: rel(story.dir),
    issues,
    warnings,
    notes,
    observations,
    ok: issues.length === 0 && (!strict || warnings.length === 0),
  };
}

// ── Report ──────────────────────────────────────────────────────────────────

function render(reports) {
  if (asJson) {
    const failed = reports.filter((r) => !r.ok).length;
    console.log(JSON.stringify({ version: '1.0', strict, root: profile.root, stories: reports }, null, 2));
    process.exit(failed ? 1 : 0);
  }

  let failed = 0;
  for (const r of reports) {
    const header = `${r.storyId} · ${r.location}`;
    const summary = r.notes.length ? ` — ${r.notes.join(' · ')}` : '';
    if (r.issues.length === 0 && r.warnings.length === 0) {
      console.log(`OK: ${header}${summary}`);
      for (const o of r.observations) console.log(`  note: ${o}`);
      continue;
    }
    console.log(`${header}${summary}`);
    for (const o of r.observations) console.log(`  note: ${o}`);
    if (r.warnings.length) {
      console.log(`  WARNINGS (${r.warnings.length}):`);
      for (const w of r.warnings) console.log(`    ${w.artifact}: ${w.message}`);
    }
    if (r.issues.length) {
      console.log(`  ISSUES (${r.issues.length}):`);
      for (const i of r.issues) console.log(`    ${i.artifact}: ${i.message}`);
    }
    if (!r.ok) failed++;
  }
  process.exit(failed ? 1 : 0);
}

function truncate(text, max = 70) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function rel(path) {
  return toRel(path, profile.root);
}
