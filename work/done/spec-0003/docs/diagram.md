# Flow diagram: spec-0003

```mermaid
sequenceDiagram
  actor Dev
  participant Stage as sdd stage skills
  participant Lib as scripts/lib
  participant WS as Workspace work/
  participant Repo as component repo
  participant GH as gh

  Dev->>Stage: /sdd-prepare spec-0010.2
  Stage->>Lib: readStory(spec-0010.2)
  Lib->>WS: spec.md (## Slices) + slices/2-name/slice.md
  Lib-->>Stage: ACs de la parte y dependencias
  Stage->>Lib: sliceState(dependencias)
  Lib->>Repo: git merge-base --is-ancestor
  opt git no lo determina
    Lib->>GH: gh pr list --state merged
  end
  Lib-->>Stage: cerrada / pendiente / desconocido
  opt desconocido
    Stage->>Dev: ¿ya está mergeada?
    Dev-->>Stage: confirmación
    Stage->>WS: ## Closure de la dependencia
  end
  Stage->>Repo: rama, y git worktree si el repo está ocupado
  Stage->>WS: .branch y ## Repos de la parte
  Dev->>Stage: design, plan, build, sync, commit de spec-0010.2
  Stage->>WS: artefactos de la parte
  Stage->>Repo: código y documentación viva
  Dev->>Stage: /sdd-sync spec-0010
  Stage->>Repo: git worktree remove (sin cambios pendientes)
  Stage->>WS: work/active/spec-0010 a work/done/spec-0010
```
