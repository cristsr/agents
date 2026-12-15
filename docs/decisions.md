# Design decisions

Append-only log of the design decisions, most recent first. A superseded decision gets a new
entry that cites the old one.

## spec-0003 — Dividir una spec en partes con dependencias (2026-12-15)

- **Dónde viven los artefactos de cada parte:** solo en el Workspace. `work/` del checkout principal es la única copia; los PR de parte llevan código y documentación viva, y la carpeta de la spec se commitea una vez, al cerrarla.

- **Declaración:** tabla `## Slices` en `spec.md` con las columnas `#`, `Name` (kebab-case), `Type` (`code` | `gate`), `ACs` y `Depends on`.

- **Carpeta de una parte:** `slices/<n>-<name>/` dentro de la spec. El id `spec-0010.2` se resuelve por el número.

- **Archivo propio de la parte:** `slice.md` guarda `tier` y `build_mode` en su front matter, sus rationales, `## Change Surface` y `## AC Coverage` (en `fast`), `## Repos`, `## Evidence` (en `gate`) y `## Closure`.

- **Lectura compuesta:** para un id de parte, `readStory` arma el `spec` con el front matter de `slice.md`, solo los AC de la parte y las secciones de `slice.md`. Así `status` y el validador reutilizan sus parsers; la numeración de AC se comprueba solo en la spec completa.

- **Regla única para las skills:** `contracts/SLICES.md` define la resolución y `references/project-profile.md` la enlaza. Para una parte, `spec.md` es el de la spec (solo lectura), el resto está en la carpeta de la parte y los comandos de código corren en la raíz que indique `## Repos`.

- **Registro por repositorio:** `.branch` sigue siendo una línea con el nombre de la rama. `## Repos` anota, por repositorio, el commit base y la ruta del checkout o worktree.

- **Parte cerrada:** `code` necesita `## Closure` con la sincronización y el merge de todos sus repositorios; `gate` necesita `## Evidence`.

- **Detección del merge:** primero git (la punta de la rama difiere del commit base y es ancestro de la rama base), después `gh pr list`, y si nada lo determina, confirmación del desarrollador. La comparación con el commit base evita dar por mergeada una rama sin commits.

- **Cuándo hay worktree:** cuando el checkout del repositorio está en la rama de otra parte sin cerrar. La ruta sale de `WORKTREE_PATTERN` (bloque `paths`), por defecto `.worktrees/{{STORY_ID}}.{{SLICE}}-{{SLICE_NAME}}/{{REPO}}`, excluida en `.git/info/exclude`.

- **Árbol limpio:** al preparar una parte, lo que esté bajo `WORKDIR_ACTIVE` y `WORKDIR_DONE` no cuenta como cambio pendiente; con los artefactos solo en el Workspace, un monorepo nunca estaría limpio.

- **Cierres:** `/sdd-sync spec-0010.2` promueve la documentación en la raíz de la parte y anota la sincronización, sin mover carpetas. En una parte `gate` registra la evidencia. `/sdd-sync spec-0010` exige todas cerradas, quita los worktrees limpios y archiva.

- **Commit de una parte:** `/sdd-commit spec-0010.2` acepta la parte en `work/active/` y commitea solo código y documentación. El commit de la carpeta de la spec ocurre tras el cierre.

- **Orquestadores:** `/sdd-ready` y `/sdd-forge` aceptan un id de parte. Con el id de una spec que ya declaró partes, se detienen tras la aclaración y listan las que se pueden empezar.


---
