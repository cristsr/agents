// story.mjs — reads a story workspace and parses the structural contract the SDD
// skills write into its artifacts.
//
// The headings parsed here are the SAME contract the README declares under
// "Language": `## Acceptance Criteria`, `### AC-N:`, `## Ambiguity Resolution`,
// `## Global Architecture Impact`, `## Design Decisions`, `### Task N:`,
// `## AC Coverage`. They stay English regardless of ARTIFACT_LANGUAGE, which is
// exactly what makes them parseable — this module is the machine reader that
// contract was always implying.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { workdir } from './profile.mjs';
import { parseSlices, sliceDirName, splitSliceId } from './slices.mjs';

/** `hu.md` is spec.md's legacy name (items predating the rename). */
const SPEC_NAMES = ['spec.md', 'hu.md'];

/**
 * Locates a story in the active workspace, falling back to the done one.
 * Returns the resolved paths and the text of every artifact that exists.
 */
export function readStory(profile, storyId) {
  const { specId, slice } = splitSliceId(storyId);
  // A story whose own id ends in a number (`release-1.2`) is not a part of another.
  const whole = isDir(workdir(profile, storyId, 'active')) || isDir(workdir(profile, storyId, 'done'));
  if (slice !== null && !whole) return readSlice(profile, storyId, specId, slice);

  const active = workdir(profile, storyId, 'active');
  const done = workdir(profile, storyId, 'done');

  let dir = null;
  let location = null;
  if (isDir(active)) { dir = active; location = 'active'; }
  else if (isDir(done)) { dir = done; location = 'done'; }

  const story = { id: storyId, dir, location, activeDir: active, doneDir: done, files: {}, text: {} };
  if (!dir) return story;

  story.files.spec = SPEC_NAMES.map((n) => join(dir, n)).find(existsSync) ?? null;
  for (const [id, name] of [['context', 'context.md'], ['design', 'design.md'], ['plan', 'plan.md']]) {
    const path = join(dir, name);
    story.files[id] = existsSync(path) ? path : null;
  }
  story.files.docs = isDir(join(dir, 'docs')) ? join(dir, 'docs') : null;
  story.files.branch = existsSync(join(dir, '.branch')) ? join(dir, '.branch') : null;

  for (const id of ['spec', 'context', 'design', 'plan']) {
    story.text[id] = story.files[id] ? read(story.files[id]) : null;
  }
  return story;
}

/**
 * One part of a spec, as a story of its own: the artifacts of its folder, and a
 * composed spec holding only its criteria and its own route — so every parser and
 * gate downstream reads a part exactly as it reads a whole story.
 */
function readSlice(profile, storyId, specId, number) {
  const parent = readStory(profile, specId);
  const slices = parseSlices(parent.text.spec) ?? [];
  const part = slices.find((s) => s.number === number) ?? null;
  const story = { id: storyId, dir: null, location: null, files: {}, text: {}, slice: part, slices };
  if (!parent.dir || !part) return story;

  const dir = join(parent.dir, 'slices', sliceDirName(part));
  const file = (name) => (existsSync(join(dir, name)) ? join(dir, name) : null);
  Object.assign(story, { dir, location: parent.location });
  story.files = {
    spec: parent.files.spec,
    slice: file('slice.md'),
    context: file('context.md'),
    design: file('design.md'),
    plan: file('plan.md'),
    docs: isDir(join(dir, 'docs')) ? join(dir, 'docs') : null,
    branch: file('.branch'),
  };
  for (const id of ['slice', 'context', 'design', 'plan']) {
    story.text[id] = story.files[id] ? read(story.files[id]) : null;
  }
  story.text.spec = composeSpec(parent.text.spec, part, story.text.slice);
  return story;
}

const ROUTE_HEADINGS = /^##\s+(Tier Rationale|Build Mode Rationale|Change Surface|AC Coverage)\s*$/i;

function composeSpec(specText, part, sliceDoc) {
  const lines = specText.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').split(/\r?\n/);
  const kept = [];
  let skipping = 0;
  for (const line of lines) {
    const heading = line.match(/^(#{1,6})\s/);
    if (heading && skipping && heading[1].length <= skipping) skipping = 0;
    const ac = line.match(/^###\s+AC-(\d+)\s*:/i);
    if (ac && !part.acs.includes(`AC-${ac[1]}`)) skipping = 3;
    else if (ROUTE_HEADINGS.test(line)) skipping = 2;
    if (!skipping) kept.push(line);
  }
  // The spec's `tier` and `build_mode` are its own: a part declares its route in slice.md.
  const own = frontMatter(sliceDoc) ?? {};
  const fm = { ...frontMatter(specText), tier: own.tier, build_mode: own.build_mode };
  const head = Object.entries(fm).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n');
  const body = (sliceDoc ?? '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
  return `---\n${head}\n---\n${kept.join('\n')}\n${body}`;
}

function isDir(path) {
  try { return statSync(path).isDirectory(); } catch { return false; }
}

function read(path) {
  try { return readFileSync(path, 'utf8'); } catch { return null; }
}

// ── spec.md ─────────────────────────────────────────────────────────────────

/** The `---` front-matter as a flat map of scalars, or null when absent. */
export function frontMatter(text) {
  const m = text?.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const out = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/);
    if (kv) out[kv[1]] = kv[2].trim().replace(/^["'](.*)["']$/, '$1');
  }
  return out;
}

/** The two carriles a story can be built in. Order is not significant. */
export const BUILD_MODES = ['tdd', 'evidence'];

/**
 * The story's `build_mode`, from spec.md's front matter.
 *
 * Absent (or no front matter at all) means `tdd`: every story written before the
 * mode existed is a TDD story, and that is the safe default — `evidence` is the
 * one that has to be asked for, justified and validated. Returns the raw value
 * when it is not a known mode, so the caller can report it instead of silently
 * normalizing a typo into the relaxed carril.
 */
export function buildMode(specText) {
  const value = frontMatter(specText)?.build_mode;
  return value ? value.trim() : 'tdd';
}

/**
 * The three execution tiers, from most to least ceremony. Order is not significant.
 *
 * A tier decides which STAGES a story runs; `build_mode` decides how its acceptance
 * criteria are closed. They are orthogonal axes, and both live in spec.md's front
 * matter.
 */
export const TIERS = ['fast', 'standard', 'full'];

/**
 * The story's `tier`, from spec.md's front matter.
 *
 * Absent (or no front matter at all) means `full`: every story written before this
 * axis existed runs the whole pipeline, and that is the safe default — a reduced tier
 * is the one that has to be inferred, justified and validated. Returns the raw value
 * when it is not a known tier, so the caller can report it instead of silently
 * normalizing a typo into a flow that skips stages.
 */
export function tier(specText) {
  const value = frontMatter(specText)?.tier;
  return value ? value.trim() : 'full';
}

/**
 * The `## Change Surface` block a `tier: fast` spec carries — the scope contract that
 * replaces the design and the plan the tier omits.
 *
 * `**Confined to:**` lists the files and symbols the change is allowed to touch, in
 * backticks; the caller distinguishes a path from a symbol by shape, because only a
 * path can be checked against the filesystem. `**Check:**` names the command that
 * closes the criterion. Returns null when the section is absent.
 */
export function changeSurface(text) {
  const body = section(text, 'Change Surface');
  if (body === null) return null;
  const confined = body.match(/^\s*\*\*Confined to:\*\*\s*(.*)$/im)?.[1] ?? '';
  const check = body.match(/^\s*\*\*Check:\*\*\s*(.*)$/im)?.[1] ?? '';
  const tokens = [...confined.matchAll(/`([^`]+)`/g)].map((m) => m[1].trim()).filter(Boolean);
  const isPath = (t) => /[\\/]/.test(t) || /\.[A-Za-z0-9]+$/.test(t);
  return {
    body,
    confined: confined.trim(),
    check: check.trim(),
    paths: tokens.filter(isPath),
    symbols: tokens.filter((t) => !isPath(t)),
    command: check.match(/`([^`]+)`/)?.[1]?.trim() ?? null,
  };
}

/**
 * Every `### AC-N: <title>` under `## Acceptance Criteria`, in order of
 * appearance, with the body text and the scenarios that hang off it.
 */
export function acceptanceCriteria(text) {
  if (!text) return [];
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => /^##\s+Acceptance Criteria\s*$/i.test(l));
  if (start === -1) return [];
  const end = nextHeading(lines, start + 1, 2);

  const acs = [];
  for (let i = start + 1; i < end; i++) {
    const m = lines[i].match(/^###\s+AC-(\d+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const bodyEnd = nextHeading(lines, i + 1, 3, end);
    const block = lines.slice(i + 1, bodyEnd);
    acs.push({
      id: `AC-${m[1]}`,
      number: Number(m[1]),
      title: m[2].trim(),
      line: i + 1,
      body: block.filter((l) => !/^####\s/.test(l)).join('\n').trim(),
      scenarios: scenarios(block),
      ears: block.some((l) => /\b(THE SYSTEM SHALL|SHALL)\b/.test(l)),
    });
  }
  return acs;
}

/** `#### Scenario: <name>` blocks with their WHEN/THEN bullet lines. */
function scenarios(block) {
  const out = [];
  for (let i = 0; i < block.length; i++) {
    const m = block[i].match(/^####\s+Scenario\s*:\s*(.*)$/i);
    if (!m) continue;
    const end = block.findIndex((l, k) => k > i && /^#{1,4}\s/.test(l));
    const body = block.slice(i + 1, end === -1 ? block.length : end);
    out.push({
      name: m[1].trim(),
      steps: body.filter((l) => /^\s*[-*]\s+\*\*(GIVEN|WHEN|THEN|AND)\*\*/i.test(l)),
      hasWhen: body.some((l) => /^\s*[-*]\s+\*\*WHEN\*\*/i.test(l)),
      hasThen: body.some((l) => /^\s*[-*]\s+\*\*THEN\*\*/i.test(l)),
    });
  }
  return out;
}

/** Unresolved `[NEEDS CLARIFICATION: ...]` markers. */
export function clarificationMarkers(text) {
  if (!text) return [];
  return text.split(/\r?\n/).reduce((acc, line, i) => {
    if (/\[NEEDS CLARIFICATION/i.test(line)) acc.push({ line: i + 1, text: line.trim() });
    return acc;
  }, []);
}

// ── plan.md ─────────────────────────────────────────────────────────────────

/**
 * Every `### Task N: <title>` heading, with its `[X]` (done, written by /sdd-build at
 * the end of the heading) and `[P]` (parallel group) markers. State lives on the
 * heading line only — the checkbox lists inside a task body are TDD steps.
 */
export function tasks(text) {
  if (!text) return [];
  const lines = text.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^###\s+Task\s+(\d+|HOTFIX-\d+)\s*(?:[:—–-]\s*(.*))?$/i);
    if (!m) continue;
    out.push({
      id: `Task ${m[1]}`,
      number: /^\d+$/.test(m[1]) ? Number(m[1]) : null,
      hotfix: /^HOTFIX/i.test(m[1]),
      title: (m[2] ?? '').replace(/\[[xXpP]\]/g, '').trim(),
      line: i + 1,
      parallel: /\[P\]/.test(lines[i]),
      done: /\[[xX]\]/.test(lines[i]),
    });
  }
  return out;
}

/** The `### AC → Task traceability` table, as a map of AC id → raw cell. */
export function traceability(text) {
  if (!text) return null;
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => /^###\s+AC\s*(?:→|->)\s*Task traceability/i.test(l));
  if (start === -1) return null;
  const end = nextHeading(lines, start + 1, 3);
  const map = new Map();
  for (const line of lines.slice(start + 1, end)) {
    const m = line.match(/^\|\s*(AC-\d+)\s*\|\s*(.*?)\s*\|/i);
    if (m) map.set(m[1].toUpperCase(), m[2]);
  }
  return map;
}

/**
 * The `**Files:**` lines inside every task — `Create`/`Modify`/`Delete`/`Test`
 * paths, the same ones `### File Tree` consolidates. Only backtick-quoted paths
 * count, which is what naturally skips a note like
 * `- Test: (no unit test for pure DTOs)`. A trailing `:123-145` line-range suffix
 * (used by /sdd-hotfix's `Modify:` lines) is stripped — the tree is file-level.
 */
export function taskFiles(text) {
  if (!text) return [];
  const lines = text.split(/\r?\n/);
  const fileLine = /^\s*-\s*(Create|Modify|Delete|Test)\s*:\s*`([^`]+)`/i;
  const out = [];
  for (const t of tasks(text)) {
    const end = nextHeading(lines, t.line, 3);
    for (let i = t.line; i < end; i++) {
      const m = lines[i].match(fileLine);
      if (!m) continue;
      const path = m[2].trim().replace(/:\d+(-\d+)?$/, '');
      out.push({ taskId: t.id, kind: m[1], path, line: i + 1 });
    }
  }
  return out;
}

/** The `## AC Coverage` section /sdd-build appends: one line per AC, ✓ or ✗. */
export function acCoverage(text) {
  if (!text) return null;
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => /^##\s+AC Coverage\s*$/i.test(l));
  if (start === -1) return null;
  const end = nextHeading(lines, start + 1, 2);
  const rows = [];
  for (const line of lines.slice(start + 1, end)) {
    const m = line.match(/^\s*(AC-\d+)\s*:\s*(.*)$/i);
    if (!m) continue;
    rows.push({ id: m[1].toUpperCase(), text: m[2], covered: m[2].includes('✓'), uncovered: m[2].includes('✗') });
  }
  return rows;
}

// ── shared ──────────────────────────────────────────────────────────────────

/** True when a `## Heading` (any level ≤ 3) with this exact name exists. */
export function hasHeading(text, name) {
  if (!text) return false;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^#{2,4}\\s+${escaped}\\s*$`, 'im').test(text);
}

/** The body under a heading, up to the next heading of the same level or higher. */
export function section(text, name) {
  if (!text) return null;
  const lines = text.split(/\r?\n/);
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^(#{2,4})\\s+${escaped}\\s*$`, 'i');
  const start = lines.findIndex((l) => re.test(l));
  if (start === -1) return null;
  const level = lines[start].match(/^#+/)[0].length;
  const end = nextHeading(lines, start + 1, level);
  return lines.slice(start + 1, end).join('\n').trim();
}

// The pipeline is the machinery, not the subject: an artifact records the decision,
// never which skill, PHASE or Step produced it. The leak is never deliberate — it is
// a template's instruction comment copied along with the content, or a note meant for
// the writer ("resolved by /sdd-prepare") left inside the block that gets written down.
// Both read as helpful and both rot: the stage names move when a skill is refactored,
// and whoever reads the artifact afterwards does not run this pipeline.
const SKILL = 'spec|route|clarify|design|plan|build|sync|hotfix|refine|scan|docs|commit|prepare|forge|bootstrap|rules';
const FOOTPRINTS = [
  // Checked first: a leaked comment usually CONTAINS one of the patterns below, and
  // naming the comment points at the cause (a template pasted whole) rather than at
  // the sentence inside it.
  [/<!--/, 'carries a template instruction comment'],
  // "(via /sdd-sync)", "written by /sdd-clarify", "produced by /sdd-design", "resolved by /sdd-prepare"
  [new RegExp(`\\((?:via|by|from)\\s+\`?/(?:${SKILL})\`?[^)]*\\)`, 'i'), 'names the skill that produced it'],
  [new RegExp(`\\b(?:written|created|produced|generated|resolved|appended|added|promoted)\\s+by\\s+\`?/(?:${SKILL})\\b`, 'i'), 'names the skill that produced it'],
  // "result from /sdd-sync Step 2", "see /sdd-plan PHASE 3.5"
  [new RegExp(`/(?:${SKILL})\`?\\s+(?:PHASE|Step)\\s*\\d`, 'i'), 'names the stage that produced it'],
  [/\bPHASE\s*\d/, 'cites a skill PHASE'],
];

/**
 * Lines where an artifact talks about the pipeline instead of its subject.
 * Returns `[{ line, text, reason }]` — empty when the artifact keeps to itself.
 */
export function pipelineFootprint(text) {
  if (!text) return [];
  const found = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const hit = FOOTPRINTS.find(([re]) => re.test(line));
    if (hit) found.push({ line: i + 1, text: line, reason: hit[1] });
  });
  return found;
}

function nextHeading(lines, from, maxLevel, limit = lines.length) {
  for (let i = from; i < limit; i++) {
    const m = lines[i].match(/^(#{1,6})\s/);
    if (m && m[1].length <= maxLevel) return i;
  }
  return limit;
}
