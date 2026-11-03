# Score territory wash

**Date:** 2026-11-03  
**Status:** Approved

## Goal

After the user clicks “See score”, graphically show inferred territory and dead groups on the board so the numeric score is easy to verify visually.

## Visual approach

Soft per-intersection territory wash (not classic square marks, heatmap, or merged polygons).

| Element | Treatment |
|---------|-----------|
| Empty black/white territory | Soft translucent fill (~25–35% opacity, ~70–80% of stone spacing) in owner color |
| Dead-stone intersections | Same wash in the **capturing** color; stone remains visible but **faded** |
| Dame (neutral) | Unmarked bare wood; count stays in the score panel only |
| Living stones | No wash |
| Unsure purple rings | Hidden on the Score step when territory is shown |

Wash appears **only on the Score step**, not during Review.

## Behavior

- Group toggle on Score still works; wash and totals recalculate from the same `deadPoints` as scoring.
- Ruleset / komi / capture edits refresh one shared `ScoreResult` so the board wash stays in sync with the panel.
- Chinese vs Japanese: wash mirrors empty-region territory after dead removal (Japanese territory / Chinese eye-space). Do **not** tint living stones for Chinese area.

## Architecture

1. Extend `scorePosition` / `ScoreResult` so black and white territory are available as `Point[]` (panel counts remain derived from lengths). Dame stay as `neutral: Point[]`.
2. After `removeDeadStones`, empty regions that include former dead points naturally join the capturing player’s territory lists — no special-case paint logic in the scorer.
3. Lift scoring state (ruleset, komi, captures, `scorePosition`) so `+page` owns one `ScoreResult` used by both `ScorePanel` and `BoardEditor`.
4. Pass an optional `territory` map (`"x,y"` → `'black' | 'white'`) into `BoardEditor` when `step === 'score'`. Draw fills under the stone layer; keep faded dead styling on top.
5. Extend intersection a11y labels for territory points.

## Out of scope

- Classic OGS-style square marks or dame hatch
- Ownership heatmap from the life/death worker
- Merged region polygons
- Separate result-only board component
