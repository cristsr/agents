// Slices: a spec split into parts with dependencies. The declaration, the
// composed view of one part, and what counts as a part being closed.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import {
  parseSlices, sliceIssues, splitSliceId, mergeState, sliceClosure, sliceStatus, worktreePath,
} from '../lib/slices.mjs';
import { readStory, acceptanceCriteria, tier, buildMode } from '../lib/story.mjs';
import { loadProfile } from '../lib/profile.mjs';

const table = (...rows) => `## Slices\n\n| # | Name | Type | ACs | Depends on |\n|---|---|---|---|---|\n${rows.join('\n')}\n`;
const GOOD = table('| 1 | migrate | code | AC-1 | — |', '| 2 | deploy | gate | AC-2 | 1 |');
const SPEC = `---
type: feat
tier: standard
---

## Tier Rationale

parent reason

## Acceptance Criteria

### AC-1: One

THE SYSTEM SHALL one.

### AC-2: Two

THE SYSTEM SHALL two.

${GOOD}`;

test('parseSlices reads the table, and is null without the section', () => {
  assert.deepEqual(parseSlices(GOOD)[1], { number: 2, name: 'deploy', type: 'gate', acs: ['AC-2'], dependsOn: [1] });
  assert.equal(parseSlices('## Acceptance Criteria\n'), null);
});

test('sliceIssues accepts a sound declaration and names what is wrong in a bad one', () => {
  const acs = ['AC-1', 'AC-2'];
  const bad = (rows, t = 'full') => sliceIssues(parseSlices(table(...rows)), acs, t).join('\n');
  assert.equal(bad(['| 1 | a | code | AC-1 | — |', '| 2 | b | gate | AC-2 | 1 |']), '');
  assert.match(bad(['| 1 | a | code | AC-1 | — |']), /AC-2/);
  assert.match(bad(['| 1 | a | code | AC-1, AC-2 | — |', '| 2 | b | code | AC-2 | — |']), /AC-2/);
  assert.match(bad(['| 1 | a | code | AC-1, AC-2, AC-9 | — |']), /AC-9/);
  assert.match(bad(['| 1 | a | code | AC-1 | 2 |', '| 2 | b | code | AC-2 | 1 |']), /cycle.*1.*2/);
  assert.match(bad(['| 1 | a | code | AC-1, AC-2 | 1 |']), /cycle/);
  assert.match(bad(['| 1 | a | code | AC-1, AC-2 | 7 |']), /7/);
  assert.match(bad(['| 1 | a | code | AC-1 | — |', '| 1 | b | code | AC-2 | — |']), /twice|repeated/);
  assert.match(bad(['| 1 | Bad Name | code | AC-1, AC-2 | — |']), /kebab/);
  assert.match(bad(['| 1 | a | ops | AC-1, AC-2 | — |']), /code.*gate/);
  assert.match(bad(['| 1 | a | code | AC-1, AC-2 | — |'], 'fast'), /fast/);
});

test('splitSliceId separates the part number', () => {
  assert.deepEqual(splitSliceId('spec-0010.2'), { specId: 'spec-0010', slice: 2 });
  assert.deepEqual(splitSliceId('spec-0010'), { specId: 'spec-0010', slice: null });
});

/** A throwaway project: `files` maps a path under the root to its content. */
function project(files) {
  const root = mkdtempSync(join(tmpdir(), 'sdd-slices-'));
  const all = { '.agents/profile.yaml': 'paths:\n  WORKDIR_ACTIVE: work/active/{{STORY_ID}}/\n', ...files };
  for (const [name, body] of Object.entries(all)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), body);
  }
  return root;
}
const DIR = 'work/active/spec-0001';

test('a part reads its own ACs, route and artifacts', () => {
  const root = project({
    [`${DIR}/spec.md`]: SPEC,
    [`${DIR}/slices/2-deploy/slice.md`]: '---\nbuild_mode: evidence\n---\n\n## Evidence\n\nok\n',
    [`${DIR}/slices/2-deploy/context.md`]: '# ctx\n',
  });
  try {
    const profile = loadProfile(root);
    const story = readStory(profile, 'spec-0001.2');
    assert.deepEqual(acceptanceCriteria(story.text.spec).map((a) => a.id), ['AC-2']);
    assert.equal(tier(story.text.spec), 'full', 'the spec tier is not inherited');
    assert.equal(buildMode(story.text.spec), 'evidence');
    assert.doesNotMatch(story.text.spec, /parent reason/);
    assert.ok(story.files.context);
    assert.equal(story.slice.name, 'deploy');

    const missing = readStory(profile, 'spec-0001.9');
    assert.equal(missing.dir, null);
    assert.equal(missing.slices.length, 2);
    assert.equal(readStory(profile, 'spec-0001').text.spec, SPEC);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

const sh = (cwd, ...args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};

/** A repository on `main` with one commit and a `work` branch cut from it. */
function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'sdd-repo-'));
  sh(dir, 'init', '-q', '-b', 'main');
  sh(dir, 'config', 'user.email', 't@t');
  sh(dir, 'config', 'user.name', 't');
  sh(dir, 'commit', '-q', '--allow-empty', '-m', 'base');
  const baseSha = sh(dir, 'rev-parse', 'HEAD');
  sh(dir, 'checkout', '-q', '-b', 'work');
  return { dir, baseSha, state: (run) => mergeState({ repoDir: dir, branch: 'work', baseBranch: 'main', baseSha }, run) };
}

/** git is real; gh answers whatever the case needs. */
const withGh = (answer) => (cmd, args, cwd) => {
  if (cmd === 'gh') return answer;
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  return { ok: r.status === 0, stdout: r.stdout ?? '' };
};

test('mergeState: no commits, ancestor, squash with a PR, squash without gh', () => {
  const r = repo();
  try {
    assert.equal(r.state(withGh({ ok: false, stdout: '' })), 'pending', 'a branch with no commits is not merged');
    sh(r.dir, 'commit', '-q', '--allow-empty', '-m', 'change');
    const tip = sh(r.dir, 'rev-parse', 'work');
    assert.equal(r.state(withGh({ ok: false, stdout: '' })), 'unknown');
    assert.equal(r.state(withGh({ ok: true, stdout: '[]' })), 'pending');
    assert.equal(r.state(withGh({ ok: true, stdout: `[{"headRefOid":"${tip}"}]` })), 'merged');
    sh(r.dir, 'checkout', '-q', 'main');
    sh(r.dir, 'merge', '-q', '--no-ff', 'work', '-m', 'merge');
    assert.equal(r.state(withGh({ ok: false, stdout: '' })), 'merged');
  } finally {
    rmSync(r.dir, { recursive: true, force: true });
  }
});

const SLICE_DOC = (closure) => `## Repos\n\n| Repo | Base | Path |\n|---|---|---|\n| api | abc | api |\n| web | abc | web |\n\n## Closure\n\n${closure}\n`;

test('sliceClosure: a code part needs its sync and every repo merged', () => {
  const part = { type: 'code', dependsOn: [] };
  const run = (cmd) => (cmd === 'gh' ? { ok: false, stdout: '' } : { ok: false, stdout: '' });
  const closure = (text) => sliceClosure(part, SLICE_DOC(text), { root: '/r', branch: 'work', baseBranch: 'main', run });
  assert.equal(closure('').closed, false);
  const half = closure('**Synced:** 2026-01-01\n\n**Merged:** `api` (confirmed)');
  assert.equal(half.closed, false);
  assert.match(half.pending.join(), /web/);
  assert.equal(closure('**Synced:** 2026-01-01\n\n**Merged:** `api` (confirmed)\n\n**Merged:** `web` (confirmed)').closed, true);
});

test('sliceClosure: a gate part needs evidence and its dependencies closed', () => {
  const part = { type: 'gate', dependsOn: [1] };
  const doc = '## Evidence\n\ndeployed\n';
  assert.equal(sliceClosure(part, '', { closedDeps: () => true }).closed, false);
  assert.equal(sliceClosure(part, doc, { closedDeps: () => false }).closed, false);
  assert.equal(sliceClosure(part, doc, { closedDeps: () => true }).closed, true);
});

test('sliceStatus marks what can start and what blocks the rest', () => {
  const spec = SPEC.replace(GOOD, table(
    '| 1 | a | gate | AC-1 | — |', '| 2 | b | code | AC-2 | — |', '| 3 | c | gate | — | 1, 2 |'));
  const root = project({
    [`${DIR}/spec.md`]: spec,
    [`${DIR}/slices/1-a/slice.md`]: '## Evidence\n\nok\n',
    [`${DIR}/slices/2-b/.branch`]: 'feat/x\n',
  });
  try {
    const list = sliceStatus(loadProfile(root), 'spec-0001', () => ({ ok: false, stdout: '' }));
    assert.deepEqual(list.map((s) => s.status), ['closed', 'in-progress', 'blocked']);
    assert.deepEqual(list[2].blockedBy, [2]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('worktreePath fills the default and a custom pattern', () => {
  const ids = { storyId: 'spec-0010', slice: 2, name: 'adaptar', repo: 'ledger' };
  assert.equal(worktreePath(null, ids), '.worktrees/spec-0010.2-adaptar/ledger');
  assert.equal(worktreePath('../wt/{{REPO}}-{{STORY_ID}}-{{SLICE}}', ids), '../wt/ledger-spec-0010-2');
});

test('a story id that merely ends in a number is not a part', () => {
  const root = project({ 'work/active/release-1.2/spec.md': SPEC });
  try {
    assert.equal(readStory(loadProfile(root), 'release-1.2').text.spec, SPEC);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
