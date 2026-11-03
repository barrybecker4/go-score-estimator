# Reusable Board component

**Date:** 2026-11-03  
**Status:** Approved

## Goal

One presentational `Board.svelte` draws Stones, Groups, and Score identically (matching the Claude design mockups). `BoardEditor` keeps interaction (stone cycling, keyboard focus, a11y labels) and adapts today’s props into `Board`’s API. Geometry lives in a pure TS module with unit tests; the three modes get SVG snapshot tests on a small 9×9 fixture.

## Decisions (locked)

| Topic | Choice |
|-------|--------|
| Relation to `BoardEditor` | Presentational `Board` underneath; editor keeps current public API |
| Groups input | Structured `{ id, points, status, unsure }[]` on `Board` |
| Coordinates | Fixed logical `s` (default 1000) in `viewBox`; CSS scales SVG; optional `size` overrides logical `s` |
| Scope this slice | `Board` + `board-geometry` + tests; `BoardEditor` adapter only — no `+page` prop redesign, no mockup chrome |
| Renderer | SVG (not canvas) |

## Architecture

```
BoardEditor.svelte          (interaction + adapter)
  └─ Board.svelte           (SVG drawing only)
       └─ board-geometry.ts (margin, cell, point↔pixel, hoshi, hit radius)
```

### `board-geometry.ts`

Pure helpers, no DOM:

- `DEFAULT_LOGICAL_SIZE = 1000`
- `margin(s) = 0.05 * s`
- `cellSize(s, n) = (s - 2 * margin(s)) / (n - 1)`
- `pointToPixel(x, y, n, s)` → `{ cx, cy }` with origin at top-left intersection
- `pixelToPoint(px, py, n, s)` → nearest in-bounds `{ x, y }`, or `null` if outside the board’s padded wood rect
- `hoshiPoints(n)` → standard star intersections for 9, 13, 19
- `stoneRadius(d) = 0.47 * d`
- `hitRadius(d, n) = n === 9 ? d * 0.55 : d * 0.5` (hit diameter ≥ cell; slightly larger on 9)

### `Board.svelte`

Presentational only. Props:

| Prop | Type | Notes |
|------|------|--------|
| `boardSize` | `9 \| 13 \| 19` | |
| `stones` | `(null \| 'black' \| 'white')[][]` | Row-major, length `boardSize` |
| `mode` | `'stones' \| 'groups' \| 'score'` | |
| `groups` | `BoardGroup[]` | See below |
| `focusedGroupId` | `string \| null` | Optional; default `null` |
| `lowConfidencePoints` | `Point[]` | Stones mode rings |
| `selectedPoint` | `Point \| null` | Stones mode selection |
| `territory` | `{ black: Point[]; white: Point[] }` | Score mode; default empty lists |
| `size` | `number \| undefined` | Logical SVG size; default 1000 |
| `onPointTap` | `(x, y) => void` | Optional |
| `onGroupTap` | `(id: string) => void` | Optional |

```ts
type BoardGroup = {
  id: string;
  points: Point[];
  status: 'alive' | 'dead';
  unsure: boolean;
};
```

Drawing order: wood → grid → hoshi → territory squares (score only) → stones → rings.

Whole SVG uses `role="img"` with `aria-label` summarizing size and mode (e.g. `"9 by 9 Go board, score view"`). Invisible hit circles use `hitRadius`. Per-intersection `role="button"` / rich labels stay in `BoardEditor` so existing a11y tests keep passing; `Board` does not render its own button grid.

Callbacks: `onPointTap(x, y)` when a hit target is activated. If that point belongs to a group, also call `onGroupTap(id)`. The editor may ignore one or the other.

### `BoardEditor.svelte`

Public API unchanged:

- `board`, `uncertain`, `confidence`, `statuses`, `territory` (point-key map), `onchange`, `onToggleChain`

Adapter responsibilities:

1. **Mode:** `score` if `Object.keys(territory).length > 0`; else `groups` if `onToggleChain` is set; else `stones`.
2. **Groups:** Orthogonal same-color chains (standard Go groups) → `BoardGroup[]`. Derive marks from points in the chain (assessment marks whole chains uniformly; if mixed, any dead-family wins, then any unsure/ambiguous):
   - `dead` / `unsure-dead` → `status: 'dead'`; else `status: 'alive'`
   - `unsure-alive` / `unsure-dead` / `ambiguous` → `unsure: true`; else `false`
   - `id` = lexicographically smallest `"x,y"` among the chain’s points
3. **focusedGroupId:** always `null` in this slice (unsure rings still drawn for all unsure groups; focused styling is covered by Board snapshot tests with an explicit id).
4. **lowConfidencePoints:** parse `uncertain` `"x,y"` strings.
5. **selectedPoint:** `{ x: activeX, y: activeY }` when `mode === 'stones'`; `null` in groups/score.
6. **territory:** split `"x,y" → 'black'|'white'` into `{ black, white }` point lists.
7. **Taps:** `onPointTap` → existing `activate`; `onGroupTap` → representative point → `onToggleChain` when present.
8. Keep keyboard roving tabindex, arrow navigation, and `intersectionLabel` / confidence titles on per-point buttons. Implementation may place those buttons as an overlay grid or as children wrapping Board hit targets; behavior must match current tests.

## Visual rules

All geometry from logical size `s` and board size `n`:

- `m = 0.05·s`, `d = (s − 2m)/(n − 1)`
- Wood: fill `var(--wood)`, corner radius 6 (user units), soft 1–2px-equivalent drop shadow
- Grid: 1 user-unit strokes, `var(--grid)`
- Hoshi: 5 user-unit filled circles at standard positions
- Stones: radius `0.47·d`
  - Black radial gradient `#58544c` → `#151311`
  - White radial gradient `#ffffff` → `#e5e0d4`, hairline inset ring `#b3a995`
  - Small drop shadow on both

### Mode overlays

**stones**

- `lowConfidencePoints`: 2px solid `var(--check)` ring, radius `r+3`
- `selectedPoint`: 3px solid `var(--check)`, radius `r+4`, halo `rgba(91,63,168,0.25)` (3px blur-equivalent)

**groups**

- Dead groups: stone opacity `0.38`
- Unsure groups: 2px dashed `var(--check)` ring per stone, radius `r+3`
- Focused group (`focusedGroupId`): 3px solid rings, radius `r+4`, plus halo

**score**

- Dead groups: opacity `0.38`
- Territory: rounded squares side `0.92·d`, corner radius 22% of side
  - Black `rgba(28,20,12,0.294)`
  - White `rgba(255,255,255,0.385)`
- Below stones in z-order; no unsure/selection rings

### Relation to score-territory-wash spec

`docs/superpowers/specs/2026-11-03-score-territory-wash-design.md` described a soft wash and listed classic square marks as out of scope. **This design supersedes that visual treatment:** Score mode uses the mockup’s rounded squares. Territory *data* plumbing (`ScoreResult` point lists → editor map → board) stays as in that earlier work.

## Testing

1. **`board-geometry.test.ts`**
   - `pointToPixel` / `pixelToPoint` round-trip for corners and center on 9/13/19
   - `margin` / `cellSize` formulas
   - `hoshiPoints` sets for 9, 13, 19

2. **`Board` snapshot tests** (`Board.test.ts`)
   - Fixed `size` (e.g. 1000), shared 9×9 position with black/white stones
   - Three snapshots: `stones` (with low-confidence + selected), `groups` (dead + unsure + focused), `score` (dead + territory)
   - Assert on SVG markup (`container.querySelector('svg')?.innerHTML` or serialized outer HTML)

3. **`BoardEditor` existing tests**
   - Keep behavior coverage; update queries only if DOM structure under the SVG changes
   - Still: line counts, cycle stone, keyboard, uncertain rings, dead/territory classes or equivalent data attributes if class names move into `Board`

## Out of scope

- Changing `+page.svelte` to pass `mode` / structured groups / `focusedGroupId` directly
- Mockup chrome (Black/White/Erase tools, groups checklist panel, score bar on the board)
- Canvas renderer
- Per-point buttons inside `Board` itself (editor retains them)
- Reworking life/death or scoring algorithms

## File plan

| Path | Action |
|------|--------|
| `src/lib/components/board-geometry.ts` | Add |
| `src/lib/components/board-geometry.test.ts` | Add |
| `src/lib/components/Board.svelte` | Add |
| `src/lib/components/Board.test.ts` | Add (+ snapshots) |
| `src/lib/components/BoardEditor.svelte` | Refactor to compose `Board` + adapter |
| `src/lib/components/board-groups.ts` (optional) | Extract status→groups clustering if it keeps the editor thin |
| `src/lib/components/BoardEditor.test.ts` | Adjust if needed |
