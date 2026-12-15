# context: spec-0003

## Item summary

**As a** desarrollador que usa el flujo SDD
**I want** dividir una spec en partes, secuenciales o paralelas, cada una con su recorrido
**So that** un trabajo que abarca varios microservicios siga siendo una sola spec

## Affected components

- scripts
- contracts y references
- skills/sdd

---

## scripts

### Affected module

`scripts/`

### Key artifacts

- `lib/profile.mjs`: `workdir(profile, storyId, which)` sustituye `{{STORY_ID}}` en `WORKDIR_ACTIVE` / `WORKDIR_DONE`; `listStories` lista las carpetas.
- `lib/profile.mjs`: `storyIdSource` / `storyIdMatcher` derivan la regex de `STORY_ID_PATTERN`; está anclada y rechaza `spec-0010.1`.
- `lib/story.mjs`: `readStory` lee `spec.md`, `context.md`, `design.md`, `plan.md`, `docs/` y `.branch` de una sola carpeta; `tier` y `buildMode` salen del front matter de `spec.md`.
- `status.mjs`: grafo `PIPELINE` con un solo recorrido por story; el estado se calcula desde disco.
- `validate-artifacts.mjs`: valida por story; la cobertura de AC se exige completa en un solo `plan.md` (o en `spec.md` en `fast`).
- `validate-profile.mjs`: lista las claves admitidas del profile (`paths.*`, `vcs.*`).
- `test/`: `node:test`, con pruebas de `status`, `story`, `profile` y `validate-artifacts`.

---

## contracts y references

### Affected module

`contracts/`, `references/`

### Key artifacts

- `contracts/TIERS.md`: contrato del eje `tier`; su regla es que la ausencia del campo conserva el comportamiento anterior.
- `contracts/sdd-profile.template.yaml`: `vcs.REPO_TOPOLOGY` (`mono-repo` | `multi-repo`), `BASE_BRANCH`, `PREP_SKILL`.
- `references/project-profile.md`: regla común de lectura del profile que citan las skills.

---

## skills/sdd

### Affected module

`skills/sdd/`

### Key artifacts

- `sdd-route`: único dueño de `tier` y `build_mode`; corre antes y después de aclarar.
- `sdd-prepare`: único que crea ramas; escribe `.branch` (una línea) y en `multi-repo` usa `git -C <component>`.
- `sdd-sync`: promueve docs, agrega a `docs/decisions.md` y mueve la carpeta a `work/done/`; no toca git.
- `sdd-commit`: exige que la story ya esté en `work/done/`.
- `sdd-plan`, `sdd-build`, `sdd-forge`: exigen `.branch` dentro de la carpeta de la story.
- Las skills escriben `work/active/spec-<number>/` literalmente en sus instrucciones.

### Available documentation

`README.md` (flujo, tiers, build modes).

---

## Detected gaps

- No existe nada sobre `git worktree` en skills, scripts, contratos ni agentes.
- No hay detección de "mergeado": ningún script consulta el estado de una rama o de un PR, y con *squash* la rama no figura como mergeada.
- `sdd-commit` solo trabaja sobre `work/done/`, pero una parte se commitea antes de que la spec se archive.
- `.branch` guarda un solo nombre; no registra por repositorio el estado ni la ruta del worktree.
- En `multi-repo` no está definido si la carpeta del Workspace que contiene `work/` está versionada.
- `sdd-sync` agrega decisiones arriba de `docs/decisions.md`; dos partes en paralelo chocarían ahí.
