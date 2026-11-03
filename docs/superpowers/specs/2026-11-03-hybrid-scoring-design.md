# Hybrid phase-gated scoring

**Date:** 2026-11-03  
**Status:** Approved

## Goal

Improve mid-game score approximation by using Monte Carlo ownership on empty points when the game is not finished, while keeping deterministic flood-fill territory for late/complete positions. Seki and dame stay conservative.

## Decisions

- **Architecture:** phase-gated dual scorer — late → flood-fill; early/middle → MC-first hybrid
- **Phase signal:** stone density + dame pressure
- **Empty assignment (non-late):** MC when `|ownership|` is high; enclosure only when uncertain; contested regions with low mean `|ownership|` forced neutral (seki/dame)
- **UI:** same integer ScorePanel totals; **Estimate** badge when the hybrid path was used
- **Ownership source:** reuse the map from the groups-review step (no second MC pass)

## Pipeline

1. Remove dead stones (unchanged).
2. Classify game phase from the live board.
3. If phase is `late`, or ownership is missing/unusable → flood-fill `countTerritory`; `estimated = false`.
4. Else → `hybridTerritoryFromOwnership`; `estimated = true`.
5. Apply existing Japanese/Chinese total formulas to the resulting point lists.

## Phase heuristic

- `density = occupied / size²`
- `damePressure = contestedEmptyPoints / max(emptyPoints, 1)`  
  Contested empties are points in regions adjacent to both black and white.
- `late` when `density >= 0.55` **and** `damePressure <= 0.12`
- `early` when `density < 0.35`
- else `middle`

Early and middle share the hybrid scorer; only `late` uses pure flood-fill.

## Hybrid territory rules

Constants (exported, tunable):

- `τ_own` — per-point MC assignment threshold: **0.18** in early game, **0.25** in middle (deadstones empty-point values rarely exceed ~0.5; life/death stone cutoffs ~0.8 are too high here)
- `τ_seki = 0.45` — small contested-region mean `|ownership|` below this → entire pocket neutral
- `sekiMaxRegionSize = 8` — seki veto only for pockets at most this large

For each empty region:

1. If it is a **small** contested pocket (`size ≤ 8`), adjacent to both colors, and mean `|ownership| < τ_seki` → all points **neutral** (classic seki / local dame). Large early-game empty seas are not vetoed this way.
2. Else each empty with `|ownership| >= τ_own` → black if ownership `> 0`, white if `< 0`.
3. Else enclosure fallback: single-color-adjacent region → that color; contested/neither → **neutral**.

## API

- `ScoreOptions.ownership?: number[][] | null`
- `ScoreResult.phase: GamePhase`
- `ScoreResult.estimated: boolean` — true when hybrid path used

Degraded paths: missing ownership, wrong dimensions, or non-finite values → flood-fill regardless of phase.

## Out of scope

- Fractional soft scores
- Second dedicated MC pass at score time
- Changing life/death thresholds or `@sabaki/deadstones` iteration count
- KataGo / stronger mid-game engines
