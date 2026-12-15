// slices.mjs — a spec split into parts (`## Slices`), each walking its own flow.
// The contract is contracts/SLICES.md. Read-only: nothing here writes, and the
// only commands run are `git` and `gh` queries.

import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { key, workdir } from './profile.mjs';
import { section } from './story.mjs';

export const SLICE_TYPES = ['code', 'gate'];
export const DEFAULT_WORKTREE_PATTERN = '.worktrees/{{STORY_ID}}.{{SLICE}}-{{SLICE_NAME}}/{{REPO}}';

/** `<spec>.<n>` → the spec and the part number; an id with no suffix has none. */
export function splitSliceId(id) {
  const m = String(id).match(/^(.*)\.(\d+)$/);
  return m ? { specId: m[1], slice: Number(m[2]) } : { specId: String(id), slice: null };
}

/** The rows of a markdown table, header and separator dropped. */
function rows(body) {
  return (body ?? '').split(/\r?\n/)
    .filter((l) => l.trim().startsWith('|'))
    .slice(2)
    .map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
}

/** The `## Slices` table, or null when the spec declares no parts. */
export function parseSlices(specText) {
  const body = section(specText, 'Slices');
  if (body === null) return null;
  return rows(body).map(([number, name, type, acs, deps]) => ({
    number: Number(number),
    name,
    type,
    acs: (acs?.match(/AC-\d+/gi) ?? []).map((a) => a.toUpperCase()),
    dependsOn: (deps?.match(/\d+/g) ?? []).map(Number),
  }));
}

/** Everything wrong with a declaration, one sentence each. */
export function sliceIssues(slices, acIds, storyTier = 'full') {
  if (!slices) return [];
  const issues = [];
  if (storyTier === 'fast') issues.push('a `tier: fast` spec cannot declare slices');
  if (!slices.length) issues.push('`## Slices` declares no part');

  const numbers = slices.map((s) => s.number);
  for (const n of new Set(numbers.filter((n, i) => numbers.indexOf(n) !== i))) {
    issues.push(`slice ${n} is declared twice`);
  }
  for (const s of slices) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.name ?? '')) issues.push(`slice ${s.number}: name "${s.name}" is not kebab-case`);
    if (!SLICE_TYPES.includes(s.type)) issues.push(`slice ${s.number}: type "${s.type}" is not one of code, gate`);
    for (const d of s.dependsOn) {
      if (!numbers.includes(d)) issues.push(`slice ${s.number} depends on ${d}, which is not declared`);
    }
    for (const ac of s.acs) {
      if (!acIds.includes(ac)) issues.push(`slice ${s.number} lists ${ac}, which the spec does not have`);
    }
  }
  for (const ac of acIds) {
    const owners = slices.filter((s) => s.acs.includes(ac)).map((s) => s.number);
    if (owners.length === 0) issues.push(`${ac} belongs to no slice`);
    if (owners.length > 1) issues.push(`${ac} belongs to slices ${owners.join(', ')} — exactly one owns a criterion`);
  }
  const cycle = findCycle(slices);
  if (cycle) issues.push(`dependency cycle: slices ${cycle.join(' → ')}`);
  return issues;
}

function findCycle(slices) {
  const byNumber = new Map(slices.map((s) => [s.number, s]));
  const done = new Set();
  const walk = (n, path) => {
    if (path.includes(n)) return [...path.slice(path.indexOf(n)), n];
    if (done.has(n)) return null;
    for (const d of byNumber.get(n)?.dependsOn ?? []) {
      const found = walk(d, [...path, n]);
      if (found) return found;
    }
    done.add(n);
    return null;
  };
  for (const s of slices) {
    const found = walk(s.number, []);
    if (found) return found;
  }
  return null;
}

// ── Closure ─────────────────────────────────────────────────────────────────

export function defaultRun(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  return { ok: r.status === 0, stdout: r.stdout ?? '' };
}

/** The repositories a part touched: `## Repos` → `| Repo | Base | Path |`. */
export function sliceRepos(sliceDoc) {
  const clean = (c) => (c ?? '').replace(/`/g, '');
  return rows(section(sliceDoc, 'Repos')).map(([repo, base, path]) => ({
    repo: clean(repo), base: clean(base), path: clean(path),
  }));
}

/**
 * Whether a part's branch reached the base branch: 'merged' | 'pending' | 'unknown'.
 * A tip still equal to the recorded base has no work on it, so it is never merged —
 * without that check an empty branch is an ancestor of the base and reads as done.
 */
export function mergeState({ repoDir, branch, baseBranch, baseSha }, run = defaultRun) {
  const rev = run('git', ['rev-parse', '--verify', branch], repoDir);
  const tip = rev.ok ? rev.stdout.trim() : null;
  if (tip && baseSha && tip.startsWith(baseSha)) return 'pending';
  if (tip) {
    for (const ref of [`origin/${baseBranch}`, baseBranch]) {
      if (run('git', ['merge-base', '--is-ancestor', tip, ref], repoDir).ok) return 'merged';
    }
  }
  // A squash leaves no ancestry behind; the pull request is what still knows.
  const pr = run('gh', ['pr', 'list', '--head', branch, '--state', 'merged', '--json', 'headRefOid'], repoDir);
  if (!pr.ok) return 'unknown';
  let merged = [];
  try { merged = JSON.parse(pr.stdout); } catch { return 'unknown'; }
  return merged.some((p) => !tip || p.headRefOid === tip) ? 'merged' : 'pending';
}

/**
 * `{ closed, synced, pending }` for one part. A `gate` is closed by its evidence
 * once its dependencies are; a `code` part by its sync plus every repository merged
 * — seen by git/gh, or confirmed by the developer in `## Closure`.
 */
export function sliceClosure(part, sliceDoc, { root, branch, baseBranch = 'main', run = defaultRun, closedDeps = () => true }) {
  if (part.type === 'gate') {
    const pending = [];
    if (!section(sliceDoc, 'Evidence')) pending.push('no `## Evidence`');
    if (!closedDeps()) pending.push('dependencies are not closed');
    return { closed: pending.length === 0, synced: false, pending };
  }
  const closure = section(sliceDoc, 'Closure') ?? '';
  const synced = /\*\*Synced:\*\*\s*\S/.test(closure);
  if (!synced) return { closed: false, synced, pending: ['not synced'] };

  const confirmed = [...closure.matchAll(/\*\*Merged:\*\*\s*`([^`]+)`/g)].map((m) => m[1]);
  const repos = sliceRepos(sliceDoc);
  if (!repos.length) return { closed: false, synced, pending: ['no repository recorded in `## Repos`'] };
  const pending = repos
    .filter((r) => !confirmed.includes(r.repo))
    .filter((r) => !branch || mergeState({ repoDir: join(root, r.repo), branch, baseBranch, baseSha: r.base }, run) !== 'merged')
    .map((r) => `${r.repo} is not merged`);
  return { closed: pending.length === 0, synced, pending };
}

// ── The parts of a spec ─────────────────────────────────────────────────────

const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '');

export function sliceDirName(part) {
  return `${part.number}-${part.name}`;
}

/** The spec's folder: active, or done once it was archived. */
export function specDir(profile, specId) {
  return [workdir(profile, specId, 'active'), workdir(profile, specId, 'done')].find(existsSync) ?? null;
}

/**
 * Every declared part with its state: `blocked` | `ready` | `in-progress` |
 * `synced` (awaiting merge) | `closed`, computed from disk and git. Null when the
 * spec declares no parts.
 */
export function sliceStatus(profile, specId, run = defaultRun) {
  const dir = specDir(profile, specId);
  const slices = dir && parseSlices(read(join(dir, 'spec.md')));
  if (!slices) return null;
  const baseBranch = key(profile, 'BASE_BRANCH', 'main');
  const byNumber = new Map(slices.map((s) => [s.number, s]));
  const memo = new Map();

  const evaluate = (number) => {
    if (memo.has(number)) return memo.get(number);
    const part = byNumber.get(number);
    // Seeding the memo first is what keeps a dependency cycle from recursing.
    memo.set(number, { closed: false });
    const folder = join(dir, 'slices', sliceDirName(part));
    const doc = read(join(folder, 'slice.md'));
    const branch = read(join(folder, '.branch')).trim() || null;
    const blockedBy = part.dependsOn.filter((d) => byNumber.has(d) && !evaluate(d).closed);
    const closure = sliceClosure(part, doc, {
      root: profile.root, branch, baseBranch, run, closedDeps: () => blockedBy.length === 0,
    });
    const status = closure.closed ? 'closed'
      : closure.synced ? 'synced'
      : blockedBy.length ? 'blocked'
      : branch ? 'in-progress' : 'ready';
    const entry = {
      ...part, status, closed: closure.closed, blockedBy, pending: closure.pending,
      routed: Boolean(doc), folder,
    };
    memo.set(number, entry);
    return entry;
  };
  return slices.map((s) => evaluate(s.number));
}

export function worktreePath(pattern, { storyId, slice, name, repo }) {
  return (pattern || DEFAULT_WORKTREE_PATTERN)
    .replaceAll('{{STORY_ID}}', storyId)
    .replaceAll('{{SLICE}}', String(slice))
    .replaceAll('{{SLICE_NAME}}', name)
    .replaceAll('{{REPO}}', repo);
}
