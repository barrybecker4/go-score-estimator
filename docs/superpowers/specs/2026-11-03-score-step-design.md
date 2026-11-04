# Rebuild Score step (step 5)

**Date:** 2026-11-03  
**Status:** Approved  
**Mockup:** Step 5 “Score” (result + bar, attention card, board + legend, rules/steppers, breakdown, Back + Save SGF; wide two-pane)

## Goal

Replace the current Score chrome (`ScorePanel` fieldset/number inputs, Neutral points / Stones lines in Japanese, AppShell-adjacent `BoardEditor` with group toggle) with the mockup layout. All score arithmetic stays in pure `scorePosition`; the UI only displays its result and edits rules/komi/captures.

## Decisions (locked)

| Topic | Choice |
|-------|--------|
| Component split | New `ScoreStep.svelte`; retire `ScorePanel` from the page (delete or fold into ScoreStep) |
| Board on Score | Presentational `Board` `mode="score"` — **display-only** (no alive/dead taps) |
| Life/death edits | “Review groups” → step 4 only |
| Arithmetic | Keep / test `scorePosition` as the single pure scorer |
| Tie wording | `outcomeText` → `"Jigo"` (was “The game is a tie”) |
| Estimate badge | Keep small badge near headline when `result.estimated` |
| Attention threshold | Named constant `NEUTRAL_ATTENTION_THRESHOLD = 20`; show card iff `neutral.length > 20` |
| Bottom bar (phone) | Inside Score step / sticky BottomBar; hide AppShell bar when `step === 'score'` |
| Wide (≥900px) | Two panes; footer Groups + Save SGF in right column; no sticky bar |
| SGF | Keep existing `toSgf` + share/download path |

## Architecture

```
+page.svelte
  scorePosition(...); ruleset, komi, captured*; deadPoints; ownership
  showBottomBar = false on review and score
  └─ ScoreStep.svelte
       result, attention, Board+legend, settings, breakdown, Save SGF / Back
```

### `+page.svelte`

- When `step === 'score'`: mount `ScoreStep` (not `ScorePanel`, not `BoardEditor`).
- Pass `board`, `result` (`scorePosition` output), `deadPoints`, bindable `ruleset` / `komi` / `capturedBlack` / `capturedWhite`, `onReviewGroups`, `onBack`.
- Territory lists for the board come from `result.blackTerritory` / `result.whiteTerritory`; groups for dead opacity from existing `statuses` → `groupsFromStatuses` (or equivalent).
- Hide AppShell `BottomBar` on score (same as review).

### `ScoreStep.svelte`

Props (indicative): board, result, deadPoints, bindable rules/komi/captures, onBack, onReviewGroups, backLabel, onSaveSgf (or save internally via `toSgf`).

**Phone** (16px side padding, 16px gaps, normal scroll + sticky bottom bar):

1. **Result** — h1 32px/800 via `outcomeText`; 14px rules·komi line; proportional bar (34px high, 10px radius, 1px `--line`): Black `#1C1814` left, White `--surface` right, widths ∝ totals; `role="img"` aria-label both scores; Estimate badge if estimated.
2. **Attention** — only if `neutral.length > NEUTRAL_ATTENTION_THRESHOLD`: `--surface`, 1.5px `--check` border; bold “N empty points belong to neither side”; 13px “If the game is finished, a dead group may be marked alive and is blocking territory.”; text button “Review groups” (`--check`, underlined).
3. **Board** — `mode="score"` + legend (12px): black/white territory swatches, faded dead-stone dot.
4. **Settings** — `--surface`, 1px `--line-soft`, radius 16, padding 16; “Rules”; radiogroup Japanese|Chinese; 3 steppers Komi (0.5, default 6.5), Black/White captured (default 0, ≥44px −/value/+); caption: “Add stones captured during play. A photo can't show them.”
5. **Breakdown** — table Black|White, right-aligned numbers. Japanese: Territory; Prisoners (sub “dead + captured”); Komi (Black —); Total 17px/800. Chinese: Stones; Territory; Komi; Total. Below: 13px muted “Dead stones removed before counting: X black, Y white.” No Neutral/Stones rows in Japanese.
6. **BottomBar** — Back to Groups + primary Save SGF (download icon).

**Wide (≥900px):** left Board ≤700px; right flex 1 stacks result → compact attention → settings → breakdown → outline “Groups” + primary Save SGF. No sticky bar.

### Territory marks (Board, already largely present)

Rounded squares 92% of cell, rx 22% of side; black `rgba(28,20,12,0.294)`; white `rgba(255,255,255,0.385)`; no border; under stones.

### Pure helpers

- `scorePosition` — sole scorer (existing).
- `outcomeText` — tie → `"Jigo"`.
- `NEUTRAL_ATTENTION_THRESHOLD = 20` + `shouldShowNeutralAttention(count: number): boolean`.
- Optional: rules subtitle string “Japanese territory · komi 6.5”.

## Error handling

- Score step only mounts when analysis produced a result path as today (`openScore` after groups).
- SGF: keep share-with-abort + download fallback.

## Tests

**Unit:** Japanese case territory 25/8, dead 13 black / 25 white, komi 6.5, captures 0 → Black 50, White 27.5, margin 22.5; Chinese totals for same inputs as applicable; attention threshold; `outcomeText` Jigo / wins-by.

**Component / page:** attention visibility + Review groups; steppers/rules update displayed totals; breakdown JP vs CN; Save SGF; no board toggle; no Ambiguity/Neutral chrome; AppShell bar hidden on score.

## Out of scope

- Changing hybrid territory / ownership algorithms.
- Re-adding Ambiguity slider.
- Group flip on the Score board.
