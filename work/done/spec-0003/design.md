# design: spec-0003

## Design Decisions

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

## Cross-Service Flow

Una etapa recibe un id de parte, resuelve sus AC y artefactos, comprueba sus dependencias y trabaja el código en el repositorio o worktree de la parte. El detalle está en `docs/diagram.md`.

## Module Components

Se agregan el parser y estado de partes (`scripts/lib/slices.mjs`) y el contrato `contracts/SLICES.md`, y se modifican la resolución de stories, los gates, el template del profile y las skills; el detalle está en `docs/component.md`.

## Global Architecture Impact

**Does it touch global architecture?** Yes.

- **Level:** Container (Level 2)
- **Change:** new external integration
- **Concrete node/edge:** agregar el nodo `github["GitHub"]` y la arista `lib -- "reads each slice's pull request merge state with gh from" --> github`.

Esta spec no expone endpoints ni crea tablas (`API_CONTRACT` es `null` en el profile), así que no hay contrato de API, colección de cliente ni modelo de datos.

## Cambios por skill

| Skill | Cambio |
|---|---|
| `sdd-spec` | plantilla con `## Slices`; la transcribe si viene en el input |
| `sdd-route` | sugiere las partes en la revisión; enruta cada parte en su `slice.md` |
| `sdd-clarify` | solo a nivel de spec; rechaza un id de parte |
| `sdd-prepare` | dependencias, rama por repositorio, worktree, `## Repos` |
| `sdd-scan`, `sdd-design`, `sdd-plan`, `sdd-build`, `sdd-hotfix` | resuelven la parte según `contracts/SLICES.md` |
| `sdd-sync` | cierre de parte, evidencia de `gate`, cierre de la spec |
| `sdd-commit` | acepta una parte activa |
| `sdd-status` | muestra las partes |
| `sdd-refine` | edita `## Slices`; una parte cerrada no se toca |
| `sdd-ready`, `sdd-forge` | aceptan un id de parte |

## Quality Gates Validation

| Gate | Result | Justification |
|------|--------|---------------|
| Simplicity | ✅ | sin archivo de estado central: todo se calcula desde las carpetas |
| Anti-Abstraction | ✅ | la lectura compuesta reutiliza los parsers; un solo módulo nuevo |
| Integration-First | ✅ | los casos de monorepo y multirepo se prueban con repositorios git temporales |
| Test-First | ✅ | `tdd` sobre `scripts/`; las skills se verifican con `validate-skills.mjs` |

Riesgos conocidos:

- Las skills escriben `work/active/spec-<number>/` literalmente; la regla única hay que comprobarla con un recorrido real de una spec con partes.
- `scripts/lib/slices.mjs` y `contracts/SLICES.md` aún no existen, así que los diagramas nombran símbolos pendientes. Los diagramas se revisaron a mano porque no hay verificador configurado.
- `validate-skills.mjs` hoy falla por `skills/hindsight-coding-agent/`, una skill externa sin trackear; hay que resolverlo para que el build cierre en verde.
