# spec-0003: Dividir una spec en partes con dependencias — Implementation Plan

**Story:** `work/active/spec-0003/`

**Skill(s):** `scripts`, `contracts`, `references`, `skills`

**Goal:** que una spec pueda dividirse en partes con dependencias, cada una con su recorrido, sin cambiar las specs que no declaran partes.

**Architecture:** un módulo nuevo (`scripts/lib/slices.mjs`) concentra el parseo y el estado de las partes; `readStory` entrega una vista compuesta para que los gates reutilicen sus parsers. Las skills resuelven una parte con una sola regla, `contracts/SLICES.md`.

**Stack:** JavaScript (Node 22, ESM) · node:test

**Implementation groups:** Group A: Tasks 1-11, secuenciales.

### AC → Task traceability

| AC | Covered by |
|----|-----------|
| AC-1 | Task 2, Task 4, Task 8 |
| AC-2 | Task 3, Task 7, Task 8, Task 11 |
| AC-3 | Task 5, Task 7, Task 9 |
| AC-4 | Task 4, Task 5, Task 10 |
| AC-5 | Task 6 |
| AC-6 | Task 4, Task 6, Task 10 |
| AC-7 | Task 5, Task 9, Task 10 |
| AC-8 | Task 7, Task 9, Task 10 |
| AC-9 | Task 2, Task 3, Task 4, Task 6 |

---

### File Tree

Consolidated from every task's `**Files:**` lines — regenerate it if a task's Files
change, never hand-edit it independently of the tasks.

**scripts**

```
├── scripts/lib/skills.mjs                    (modify)
├── scripts/test/skills.test.mjs              (test)
├── scripts/lib/slices.mjs                    (create)
├── scripts/test/slices.test.mjs              (test)
├── scripts/lib/story.mjs                     (modify)
├── scripts/test/story.test.mjs               (test)
├── scripts/validate-artifacts.mjs            (modify)
├── scripts/test/validate-artifacts.test.mjs  (test)
├── scripts/status.mjs                        (modify)
├── scripts/test/status.test.mjs              (test)
├── scripts/validate-profile.mjs              (modify)
└── scripts/test/validate-profile.test.mjs    (test)
```

**contracts**

```
├── contracts/SLICES.md                  (create)
└── contracts/sdd-profile.template.yaml  (modify)
```

**references**

```
└── references/project-profile.md  (modify)
```

**skills**

```
├── skills/sdd/sdd-spec/SKILL.md                     (modify)
├── skills/sdd/sdd-spec/references/spec-template.md  (modify)
├── skills/sdd/sdd-route/SKILL.md                    (modify)
├── skills/sdd/sdd-clarify/SKILL.md                  (modify)
├── skills/sdd/sdd-refine/SKILL.md                   (modify)
├── skills/sdd/sdd-prepare/SKILL.md                  (modify)
├── skills/sdd/sdd-sync/SKILL.md                     (modify)
├── skills/sdd/sdd-commit/SKILL.md                   (modify)
├── skills/sdd/sdd-scan/SKILL.md                     (modify)
├── skills/sdd/sdd-design/SKILL.md                   (modify)
├── skills/sdd/sdd-plan/SKILL.md                     (modify)
├── skills/sdd/sdd-build/SKILL.md                    (modify)
├── skills/sdd/sdd-hotfix/SKILL.md                   (modify)
├── skills/sdd/sdd-status/SKILL.md                   (modify)
├── skills/sdd/sdd-ready/SKILL.md                    (modify)
└── skills/sdd/sdd-forge/SKILL.md                    (modify)
```

**README.md**

```
└── README.md  (modify)
```

### Task 0: Verify the working branch [X]

**Steps:**

**Step 1: Verify the working branch is checked out**

```bash
git branch --show-current          # expected: feat/spec-0003-spec-slices
git status --porcelain -- . ":!work"   # expected: empty
```

Expected: en `feat/spec-0003-spec-slices` y sin cambios fuera de `work/`.

### Task 1: El healthcheck ignora las skills excluidas de git [X]

**Files:**

- Modify: `scripts/lib/skills.mjs`
- Test: `scripts/test/skills.test.mjs`

**Contract:**

- `discoverSkills(root)` omite una carpeta de skill que git ignora (`git check-ignore`); sin git o fuera de un repo no omite nada.

**Cases:**

- skill listada en `.git/info/exclude` → no se descubre
- carpeta que no es un repo git → se descubren todas

**Cycle:** casos como tests en rojo → implementar → verde.

**Verify:** `npm test` → PASS

### Task 2: Leer y validar la declaración de partes [X]

**Files:**

- Create: `scripts/lib/slices.mjs`
- Test: `scripts/test/slices.test.mjs`

**Contract:**

- `parseSlices(specText): Slice[] | null` — lee la tabla `## Slices` (`#`, `Name`, `Type`, `ACs`, `Depends on`); `Slice = {number, name, type, acs, dependsOn}`; `null` sin sección.
- `sliceIssues(slices, acIds, tier): string[]` — los incumplimientos, nombrando los AC o las partes implicadas.

**Cases:**

- tabla válida de dos partes → dos `Slice`, sin incumplimientos
- sin `## Slices` → `null`
- AC sin parte, o en dos, o inexistente → incumplimiento que lo nombra
- ciclo, autodependencia o dependencia inexistente → incumplimiento con las partes
- número repetido, nombre no kebab-case, tipo distinto de `code`/`gate` → incumplimiento
- `tier: fast` con partes → incumplimiento

**Cycle:** casos como tests en rojo → implementar → verde.

**Verify:** `npm test` → PASS

### Task 3: Resolver un id de parte [X]

**Files:**

- Modify: `scripts/lib/slices.mjs`
- Modify: `scripts/lib/story.mjs`
- Test: `scripts/test/story.test.mjs`

**Contract:**

- `splitSliceId(id): {specId, slice: number | null}`
- `readStory(profile, 'spec-0010.2')` — carpeta `slices/2-<name>/` de la spec (activa o done); `text.spec` compuesto con el front matter de `slice.md`, solo los AC de la parte y las secciones de `slice.md`; `slice` y `slices` en el resultado.
- un id sin sufijo se lee como hoy.

**Cases:**

- parte declarada → sus AC, su `tier` y `build_mode`, y `context`/`design`/`plan`/`.branch` de su carpeta
- parte declarada sin carpeta → carpeta nula esperada y `slices` disponible
- parte no declarada → `dir: null` con las partes declaradas
- spec sin partes → resultado idéntico al actual

**Cycle:** casos como tests en rojo → implementar → verde.

**Verify:** `npm test` → PASS

### Task 4: El validador aplica las reglas de partes [X]

**Files:**

- Modify: `scripts/validate-artifacts.mjs`
- Test: `scripts/test/validate-artifacts.test.mjs`

**Contract:**

- valida `## Slices` con `sliceIssues` en la spec; acepta ids de parte; la numeración consecutiva de AC solo se exige en la spec completa.
- una spec en `done` con partes exige cada parte cerrada en disco (`## Closure` o `## Evidence`).

**Cases:**

- declaración inválida → exit 1 que nombra el AC o la parte
- id de parte con AC-2 y AC-4 → sin error de numeración
- parte `gate` con `plan.md` o `design.md` → warning
- spec archivada con una parte sin cerrar → exit 1
- spec sin partes → salida idéntica a la actual

**Cycle:** casos como tests en rojo → implementar → verde.

**Verify:** `npm test` → PASS

### Task 5: Estado de cierre y detección de merge [X]

**Files:**

- Modify: `scripts/lib/slices.mjs`
- Test: `scripts/test/slices.test.mjs`

**Contract:**

- `mergeState({repoDir, branch, baseBranch, baseSha}, run): 'merged' | 'pending' | 'unknown'` — git primero, luego `gh pr list --head <branch> --state merged`; `run(cmd, args, cwd)` inyectable.
- `sliceClosure(sliceDoc, context, run): {closed, pending: string[]}` — `code`: `**Synced:**` y cada repo de `## Repos` mergeado o anotado en `**Merged:**`; `gate`: `## Evidence` no vacía.
- punta de rama igual a `baseSha` nunca cuenta como mergeada.

**Cases:**

- rama con commits y ancestro de la base → `merged`
- rama sin commits → `pending`
- squash con PR mergeado → `merged`
- squash sin `gh` → `unknown`; con `**Merged:** ... (confirmed)` → cerrada
- multirepo con un repo pendiente → abierta y nombra ese repo
- `gate` sin evidencia, o con una dependencia `code` sin mergear → abierta

**Cycle:** casos como tests con repos git temporales → implementar → verde.

**Verify:** `npm test` → PASS

### Task 6: `status` muestra las partes [X]

**Files:**

- Modify: `scripts/status.mjs`
- Modify: `scripts/lib/slices.mjs`
- Test: `scripts/test/status.test.mjs`

**Contract:**

- `sliceStatus(profile, specId, run): {number, name, status, blockedBy, next}[]` con `status` en `blocked` | `ready` | `in-progress` | `synced` | `closed`.
- con un id de spec con partes: el recorrido llega a `route`, luego la lista de partes, y `sync` queda `ready` solo con todas cerradas.
- con un id de parte: su recorrido; `gate` omite context, clarify, route, design, plan y build.

**Cases:**

- parte 1 cerrada, 2 en curso, 3 dependiente de ambas → 3 bloqueada por 2
- todas cerradas → siguiente `/sdd-sync <spec>`
- falta una → `sync` bloqueado y la nombra
- spec sin partes → reporte idéntico al actual

**Cycle:** casos como tests en rojo → implementar → verde.

**Verify:** `npm test` → PASS

### Task 7: Contrato de partes y clave de worktrees [X]

**Files:**

- Create: `contracts/SLICES.md`
- Modify: `references/project-profile.md`
- Modify: `contracts/sdd-profile.template.yaml`
- Modify: `scripts/validate-profile.mjs`
- Modify: `scripts/lib/slices.mjs`
- Test: `scripts/test/slices.test.mjs`
- Test: `scripts/test/validate-profile.test.mjs`

**Contract:**

- `SLICES.md`: tabla `## Slices`, formato de `slice.md` (`## Repos`, `## Evidence`, `## Closure`), estados, resolución de rutas, árbol limpio sin contar `WORKDIR_*`, y nombrado de worktrees.
- `paths.WORKTREE_PATTERN`, `null` por defecto → `.worktrees/{{STORY_ID}}.{{SLICE}}-{{SLICE_NAME}}/{{REPO}}`.
- `worktreePath(pattern, {storyId, slice, name, repo}): string`

**Cases:**

- patrón por defecto → `.worktrees/spec-0010.2-adaptar/ledger`
- patrón propio sin `{{STORY_ID}}`, `{{SLICE}}` o `{{REPO}}` → issue del validador de profile (en monorepo `{{REPO}}` es opcional)

**Cycle:** casos como tests en rojo → implementar → verde.

**Verify:** `npm test` → PASS

### Task 8: Declarar, aclarar, enrutar y corregir partes [X]

**Files:**

- Modify: `skills/sdd/sdd-spec/SKILL.md`
- Modify: `skills/sdd/sdd-spec/references/spec-template.md`
- Modify: `skills/sdd/sdd-route/SKILL.md`
- Modify: `skills/sdd/sdd-clarify/SKILL.md`
- Modify: `skills/sdd/sdd-refine/SKILL.md`

**Contract:**

- `sdd-spec` transcribe `## Slices` si viene en el input; `sdd-route` la propone en la revisión y la escribe solo con aprobación, y enruta cada parte en su `slice.md`; `sdd-clarify` rechaza un id de parte; `sdd-refine` edita `## Slices` sin tocar partes cerradas.

**Cases:**

- cada skill enlaza `contracts/SLICES.md` y no repite sus reglas

**Cycle:** editar → healthcheck.

**Verify:** `npm run skills:check` → sin ISSUES

### Task 9: Preparar una parte [X]

**Files:**

- Modify: `skills/sdd/sdd-prepare/SKILL.md`

**Contract:**

- exige dependencias cerradas y, si el merge es `unknown`, pregunta y anota la confirmación en la dependencia.
- una rama por repo tocado; worktree con `WORKTREE_PATTERN` cuando el checkout está en la rama de otra parte sin cerrar, excluido en `.git/info/exclude`.
- escribe `.branch` y `## Repos` (repo, commit base, ruta); el árbol limpio no cuenta `WORKDIR_*`.

**Cases:**

- sin id de parte, el comportamiento actual no cambia

**Cycle:** editar → healthcheck.

**Verify:** `npm run skills:check` → sin ISSUES

### Task 10: Cerrar partes y spec [X]

**Files:**

- Modify: `skills/sdd/sdd-sync/SKILL.md`
- Modify: `skills/sdd/sdd-commit/SKILL.md`

**Contract:**

- `sdd-sync <parte>`: promueve docs en la raíz de la parte y anota `**Synced:**`, sin mover carpetas; en `gate` registra `## Evidence`.
- `sdd-sync <spec>`: exige todas cerradas, `git worktree remove` sin `--force` (informa las que queden) y mueve a `WORKDIR_DONE`.
- `sdd-commit <parte>`: acepta la parte activa, commitea en la ruta de cada repo sin `work/`, y deja un PR por repo.

**Cases:**

- spec sin partes → ambos gates actuales intactos

**Cycle:** editar → healthcheck.

**Verify:** `npm run skills:check` → sin ISSUES

### Task 11: Las demás etapas resuelven una parte [X]

**Files:**

- Modify: `skills/sdd/sdd-scan/SKILL.md`
- Modify: `skills/sdd/sdd-design/SKILL.md`
- Modify: `skills/sdd/sdd-plan/SKILL.md`
- Modify: `skills/sdd/sdd-build/SKILL.md`
- Modify: `skills/sdd/sdd-hotfix/SKILL.md`
- Modify: `skills/sdd/sdd-status/SKILL.md`
- Modify: `skills/sdd/sdd-ready/SKILL.md`
- Modify: `skills/sdd/sdd-forge/SKILL.md`
- Modify: `README.md`

**Contract:**

- cada etapa declara en `Contract` cómo acepta un id de parte, enlazando `contracts/SLICES.md`.
- `sdd-ready` y `sdd-forge` con una spec que ya tiene partes se detienen y listan las que se pueden empezar; `sdd-status` las muestra.
- `README.md` explica cuándo dividir y los comandos.

**Cases:**

- cada `SKILL.md` queda bajo 500 líneas

**Cycle:** editar → healthcheck.

**Verify:** `npm run skills:check` → sin ISSUES

## AC Coverage

AC-1: Declaración de partes y dependencias — ✓ scripts/test/slices.test.mjs::sliceIssues accepts a sound declaration and names what is wrong in a bad one; scripts/test/validate-artifacts.test.mjs::a criterion in no slice is named

AC-2: Recorrido propio por parte — ✓ scripts/test/slices.test.mjs::a part reads its own ACs, route and artifacts; scripts/test/status.test.mjs::a code part is routed before anything else

AC-3: Dependencias y paralelismo — ✓ scripts/test/slices.test.mjs::mergeState: no commits, ancestor, squash with a PR, squash without gh; scripts/test/status.test.mjs::a blocked part reports its dependencies and points at the one in the way

AC-4: Parte de tipo gate — ✓ scripts/test/slices.test.mjs::sliceClosure: a gate part needs evidence and its dependencies closed; scripts/test/status.test.mjs::a gate part goes straight to its close

AC-5: Estado por parte — ✓ scripts/test/status.test.mjs::a sliced spec lists its parts and what blocks them

AC-6: Cierre de la spec — ✓ scripts/test/validate-artifacts.test.mjs::a spec cannot be archived with an open part; scripts/test/status.test.mjs::with every part closed the spec is ready to close

AC-7: Monorepo y multirepo — ✓ scripts/test/slices.test.mjs::sliceClosure: a code part needs its sync and every repo merged

AC-8: Worktrees para el trabajo en paralelo — ✓ scripts/test/slices.test.mjs::worktreePath fills the default and a custom pattern; scripts/test/validate-profile.test.mjs::a worktree pattern that cannot tell parts apart is rejected (la creación y el borrado del worktree son instrucciones de skill, sin test)

AC-9: Compatibilidad — ✓ scripts/test/slices.test.mjs::a story id that merely ends in a number is not a part; `node --test "scripts/test/*.test.mjs"` → 224/224 con los tests previos sin partes intactos
