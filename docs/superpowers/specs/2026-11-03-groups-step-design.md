# Rebuild Groups step (step 4)

**Date:** 2026-11-03  
**Status:** Approved  
**Mockup:** Step 4 “Groups” (hint, board with dead/unsure/focus marks, legend, sheet with Unsure|All + Alive|Dead rows, Back + See score)

## Goal

Replace the current Groups chrome (multi-sentence explanation, Ambiguity % slider, `BoardEditor` intersection-button grid, AppShell bottom bar, no group list) with the mockup layout: decide alive/dead for ambiguous groups via board taps and a bottom sheet, filling 390×844 without page scroll. Life/death analysis and override persistence stay in `+page`; stone editing remains on the Stones step (stepper).

## Decisions (locked)

| Topic | Choice |
|-------|--------|
| Component split | New `GroupsStep.svelte`; presentational `Board` in `groups` mode (not `BoardEditor`) |
| Bottom bar | **Inside** the sheet footer; hide AppShell `BottomBar` when `step === 'review'` |
| Ambiguity cutoff | Keep reading `readAmbiguityStrictness()` (localStorage / default 0.55). Do **not** expose a slider or write from the UI (`writeAmbiguityStrictness` / `setAmbiguityStrictness` unused by Groups) |
| Unsure filter | Lists groups with `BoardGroup.unsure === true` (reader-flagged ambiguous) |
| All groups filter | Lists every group |
| Header count `N` | Length of the **visible** filtered list |
| Region label | From group centroid → `top`/`middle`/`bottom` × `left`/`centre`/`right` (British “centre”) |
| Score / Stones | Out of scope; Score may keep `BoardEditor` for now |
| Empty Unsure | “0 groups to check”, empty scroll area, no placeholder rows |
| See score gating | Disable primary until `ownership !== null` (analysis finished) |

## Architecture

```
+page.svelte
  ownership, overrides, ambiguityStrictness (read-only)
  statuses / decisions / toggleGroup
  showBottomBar = false when step === 'review'
  └─ GroupsStep.svelte
       ├─ hint + Board (mode="groups") + legend
       ├─ sheet: Unsure|All + group rows (Alive|Dead)
       └─ BottomBar (Back + See score)
```

### `+page.svelte` ownership

- Keep: `assessChains` / `ownership`, `overrides`, `decisions` / `statuses`, `toggleGroup`, navigation (`openReview`, `openScore`, back).
- Pass into `GroupsStep`: `board`, `statuses`, `analysisReady`, optional quiet analysis status, `onToggleGroup(point)`, `onBack`, `onSeeScore`, `backLabel`.
- On review: do **not** mount `BoardEditor`. Remove Ambiguity slider and the long purple-ring explanation from the page entirely (they currently also appear on Score via `markingGroups`; Score keeps `BoardEditor` only).
- `ambiguityStrictness` still feeds `classifyChains(..., thresholdsForStrictness(...))` via `readAmbiguityStrictness()` on mount; remove UI that calls `writeAmbiguityStrictness`.
- `showBottomBar`: false for `step === 'review'` (Groups embeds its own bar). Other steps unchanged.
- Group choices (`overrides`) persist across Back/forward and Score as today.

### `GroupsStep.svelte`

Local UI state: `listFilter: 'unsure' | 'all'`, `focusedGroupId: string | null`.

Props (indicative):

| Prop | Notes |
|------|--------|
| `board` | Current position |
| `statuses` | Point-key → `GroupMark`; step builds `BoardGroup[]` via `groupsFromStatuses` |
| `analysisReady` | `ownership !== null` |
| `analysisMessage` | Optional; quiet when finished |
| `onToggleGroup` | `(point: Point) => void` — representative point → existing page `toggleGroup` |
| `onBack` / `onSeeScore` | Navigation |
| `backLabel` | e.g. “Back to Stones” |

Layout (column, fill remaining viewport height; no page scroll at 390×844):

1. **Hint** — 14px `--ink-2`, one line: “Tap a group to flip it between alive and dead.”
2. **Board** — square, max ~340px wide. `Board` `mode="groups"` with `groups`, `focusedGroupId`, `onGroupTap`.
3. **Legend** — 12px: faded stone “Counted as dead”; dashed-ring “Needs your call”.
4. **Sheet** — `--surface`, radius `18px 18px 0 0`, 1px `--line-soft` top border, soft upward shadow. Max ~40% viewport height for the list region; overflow scrolls internally.
5. **Sheet footer** — reuse `BottomBar`: Back + primary “See score” (disabled until `analysisReady`).

### Board visuals (existing `Board` rules)

- Dead groups: stone opacity **0.38**.
- Unsure (and not focused): dashed **2px** `--check` ring per stone.
- Focused: solid **3px** `--check` ring + translucent purple halo.
- Tap any stone in a group → flip whole group alive/dead + set `focusedGroupId`. Empty intersections: no-op.

### Sheet rows

- Header: “N groups to check” (15px, weight 800) + radiogroup **Unsure | All groups** (min-height 44).
- One row per visible group (min-height 50): 26px colour swatch; two-line label (“Black · 3 stones” / “Bottom left · guessed dead”, second line 12px `--muted`); radiogroup **Alive | Dead** (min-height 44; selected segment filled `--primary`).
- Focused row: 2px inset outline `--check` + background `#F1ECFA`.
- Row tap (outside Alive/Dead) focuses the group and scrolls the board into view if needed. Alive/Dead flips status via `onToggleGroup`.
- Second-line status text is always `guessed alive` or `guessed dead` from the group’s current `status` after overrides (same as scoring: ambiguous chains use their guess until the user flips).

### Pure helpers

Add small helpers (e.g. in `board-groups.ts` or `groups-step.ts`):

- `groupCentroid(points)` → `{ x, y }` (average, board coords).
- `regionName(centroid, boardSize)` → `"top left"` … `"bottom right"` (nine bins; middle band and centre column use equal thirds of `[0, size-1]`).
- `filterGroups(groups, 'unsure' | 'all')`.

## Error handling / loading

- While analysis runs: keep existing status messaging (visually quiet when finished). Primary disabled until ownership is ready.
- Analysis failure: keep page-level error message; primary stays disabled without ownership (user can Back to Stones).

## Tests

**Unit:** region bins (nine cells + “centre” spelling); Unsure/All filter; optional label helpers.

**Component / page:**

- Board tap and row Alive/Dead stay in sync.
- Unsure hides sure groups; All lists every group; header `N` matches visible list.
- Focus: board tap and row tap highlight the same group (rings + row tint).
- No Ambiguity slider; classification still uses stored/default strictness.
- Overrides persist when navigating away from Groups and back.
- Back + See score work; AppShell bottom bar absent on review.
- Replace assertions on `BoardEditor` “Row N, column M: black, dead” buttons and Ambiguity slider with sheet/Board interactions for the Groups step. Score-step tests that still use `BoardEditor` may remain until Score is rebuilt.

## Out of scope

- Score step mockup (territory wash, rules card, breakdown).
- Re-exposing Ambiguity % UI.
- Changing life/death thresholds or ownership worker behavior.
- Per-stone editing on Groups (use stepper → Stones).
