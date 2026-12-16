---
type: feat
origin: manual
---

# spec-0003: Dividir una spec en partes con dependencias

## User Story

**As a** desarrollador que usa el flujo SDD
**I want** dividir una spec en partes (slices), secuenciales o paralelas, cada una con su propio recorrido
**So that** los refactors y features que abarcan varios microservicios sigan siendo una sola spec

## Acceptance Criteria

### AC-1: Declaración de partes y dependencias

WHEN una spec declara partes, THE SYSTEM SHALL exigir una sección `## Slices` en `spec.md` con el número, nombre, tipo (`code` o `gate`), AC y dependencias de cada parte. Cada microservicio independiente puede ser una parte.

#### Scenario: declaración válida
- **WHEN** `## Slices` declara las partes 1 (AC-1) y 2 (AC-2), y la 2 depende de la 1
- **THEN** el validador termina con código 0

#### Scenario: AC sin parte o repetido
- **WHEN** AC-2 no aparece en ninguna parte, o aparece en dos
- **THEN** el validador termina con código 1 y nombra AC-2

#### Scenario: dependencia circular o inexistente
- **WHEN** la parte 1 depende de la 2 y la 2 de la 1, o una parte depende de un número que no existe
- **THEN** el validador termina con código 1 y nombra las partes implicadas

#### Scenario: tier fast
- **WHEN** una spec con `tier: fast` declara partes
- **THEN** el validador la rechaza

### AC-2: Recorrido propio por parte

WHEN se invoca una etapa con un id de parte, THE SYSTEM SHALL ejecutar su recorrido con el `tier`, el `build_mode` y los artefactos de esa parte, guardados en su propia carpeta dentro de la spec, resuelta desde `WORKDIR_ACTIVE` / `WORKDIR_DONE` del profile.

#### Scenario: parte existente
- **GIVEN** `spec-0010` declara la parte 1
- **WHEN** se invoca una etapa con `spec-0010.1`
- **THEN** sus artefactos se leen y escriben en la carpeta de la parte 1, y sus AC son los que la parte declara en `spec.md`

#### Scenario: parte inexistente
- **WHEN** se invoca `spec-0010.9`
- **THEN** la etapa se detiene y lista las partes declaradas

### AC-3: Dependencias y paralelismo

WHEN se intenta empezar una parte, THE SYSTEM SHALL permitirlo solo si todas sus dependencias están cerradas; las partes independientes pueden construirse a la vez sin escribir en `spec.md` ni en la carpeta de otra parte.

Una parte `code` está cerrada cuando su documentación está sincronizada y su código está mergeado a la rama base en todos los repositorios que tocó. Una parte `gate` está cerrada cuando tiene su evidencia.

#### Scenario: dependencia sin mergear
- **GIVEN** la parte 2 depende de la 1 y la 1 está sincronizada pero sin mergear
- **WHEN** se intenta preparar la parte 2
- **THEN** se detiene y nombra los repositorios pendientes

#### Scenario: merge que no se puede detectar
- **GIVEN** el merge fue con squash y no hay forma de consultar el PR
- **WHEN** se intenta preparar la parte 2
- **THEN** pregunta al desarrollador y registra su confirmación en la parte 1

#### Scenario: partes independientes
- **WHEN** las partes 1 y 2 no dependen entre sí
- **THEN** ambas pueden estar en curso a la vez

### AC-4: Parte de tipo gate

WHEN se cierra una parte `gate` (p. ej. un despliegue), THE SYSTEM SHALL registrar su evidencia sin crear rama, design ni plan.

#### Scenario: evidencia válida
- **GIVEN** las dependencias de la parte 3 están cerradas
- **WHEN** se registra la salida de un comando de verificación o la confirmación del desarrollador con su referencia
- **THEN** la parte 3 queda cerrada

#### Scenario: sin evidencia o con código sin mergear
- **WHEN** falta la evidencia, o una dependencia `code` no está mergeada
- **THEN** la parte no se cierra y se indica el motivo

### AC-5: Estado por parte

WHEN se consulta el estado de una spec con partes, THE SYSTEM SHALL mostrar el estado de cada parte, calculado desde disco, y cuáles se pueden empezar.

#### Scenario: estado mixto
- **GIVEN** la parte 1 cerrada, la 2 en curso y la 3 dependiente de ambas
- **WHEN** se consulta `spec-0010`
- **THEN** muestra 1 cerrada, 2 en curso con su siguiente etapa y 3 bloqueada por la 2

### AC-6: Cierre de la spec

WHEN el desarrollador cierra la spec de forma explícita (`/sdd-sync spec-0010`), THE SYSTEM SHALL archivarla de activa a done solo si todas las partes están cerradas.

#### Scenario: todas cerradas
- **WHEN** las partes 1, 2 y 3 están cerradas
- **THEN** la carpeta de la spec, con sus partes, pasa a `WORKDIR_DONE`

#### Scenario: falta una
- **WHEN** la parte 3 no está cerrada
- **THEN** no se mueve nada y se listan las partes pendientes

### AC-7: Monorepo y multirepo

WHEN se prepara una parte `code`, THE SYSTEM SHALL crear una rama por cada repositorio que la parte toque (una sola en monorepo), y cada una tiene su propio PR.

#### Scenario: multirepo
- **WHEN** la parte 1 toca los repositorios `payments` y `ledger`
- **THEN** cada uno tiene su rama y su PR

### AC-8: Worktrees para el trabajo en paralelo

WHEN se prepara una parte y otra parte ya está en curso en el mismo repositorio, THE SYSTEM SHALL crear un `git worktree` con un nombre estándar y configurable en el profile, que identifique spec, parte y repositorio.

#### Scenario: segunda parte en paralelo
- **GIVEN** la parte 1 está en curso en `ledger`
- **WHEN** se prepara la parte 2 de `spec-0010` sobre `ledger`
- **THEN** se crea un worktree `spec-0010.2-<nombre>/ledger` bajo la carpeta de worktrees del profile

#### Scenario: sin paralelismo
- **WHEN** no hay otra parte en curso en el repositorio
- **THEN** se trabaja en el checkout normal

#### Scenario: limpieza al cerrar la spec
- **WHEN** se cierra la spec
- **THEN** se eliminan sus worktrees sin cambios pendientes, y los que tengan cambios se conservan y se informan

### AC-9: Compatibilidad

WHEN una spec no declara partes, THE SYSTEM SHALL comportarse como hoy: mismas etapas, rutas y validaciones.

#### Scenario: story existente
- **WHEN** se ejecutan los tests y el validador sobre stories sin `## Slices`
- **THEN** sus resultados no cambian

## Business Rules

- `sdd-route` sugiere las partes después de aclarar y el desarrollador las aprueba; si vienen en el input, `sdd-spec` las transcribe.
- Se aclara una vez a nivel de spec y se releva, diseña y construye por parte.

## Ambiguity Resolution

- **AC-1 · autonomous (medium):** ¿Cómo se declaran las partes? → **sección `## Slices`** en `spec.md`, con encabezado y valores (`code`, `gate`) en inglés.
  *Rationale:* los encabezados estructurales y los enums se parsean por nombre. *Source:* `contracts/TIERS.md` (level 4).

- **AC-1 · autonomous (medium):** ¿Puede una spec `fast` tener partes, o haber partes dentro de partes? → **No** a ambas.
  *Rationale:* `fast` admite un solo AC y no corre aclaración; no se pidió anidamiento. *Source:* `contracts/TIERS.md`.

- **AC-3 · consulted:** ¿Qué desbloquea una parte secuencial? → **El código de la anterior mergeado** en todos sus repositorios (developer's decision).

- **AC-3 · consulted:** ¿Cómo se detecta el merge si hubo squash? → **Automático (git, o el PR si `gh` está disponible) con confirmación del desarrollador como respaldo** (developer's decision).

- **AC-3 · autonomous (low):** ¿Qué son "artefactos compartidos"? → **`spec.md` y las carpetas de otras partes**. La documentación viva y `docs/decisions.md` viajan en la rama de cada parte y sus conflictos se resuelven al mergear.
  *Rationale:* diferirlos al cierre dejaría la documentación atrasada respecto del código mergeado.
  *No precedent:* hoy solo hay una story por rama.

- **AC-4 · autonomous (medium):** ¿Qué vale como evidencia de un `gate`? → **Salida de un comando o confirmación del desarrollador con referencia**.
  *Rationale:* un despliegue no siempre es verificable desde esta máquina. *Source:* modo `evidence` en `sdd-route/references/build-mode.md`.

- **AC-6 · autonomous (high):** ¿Quién elimina los worktrees y cuándo? → **`sdd-sync` al cerrar la spec**, solo los que no tengan cambios (developer's decision sobre `sdd-sync`).
  *Rationale:* el sync de una parte corre antes del commit; borrar ahí perdería trabajo.

- **AC-7 · consulted:** ¿Ramas en multirepo? → **Una por repositorio** (developer's decision).

- **AC-8 · consulted:** ¿Cuándo se usa worktree? → **Solo cuando hay otra parte en curso en ese repositorio** (developer's decision).

- **AC-8 · autonomous (low):** ¿Nombre por defecto? → **`.worktrees/<spec-id>.<n>-<nombre>/<repo>`**.
  *Rationale:* agrupa por parte y asocia spec, parte y repositorio. *No precedent:* el repo no usa worktrees.

- **Tier · autonomous (high):** ¿Algún tier reducido para este item? → **full** (se mantiene).
  *Rationale:* toca varios componentes y cambia contratos que consumen scripts y skills.
  *Source:* `context.md`.

- **Build mode · autonomous (high):** ¿TDD o evidence? → **tdd** (default).
  *Rationale:* la spec agrega comportamiento ejecutable en los scripts de validación y estado.
