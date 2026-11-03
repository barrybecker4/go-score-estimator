# Rebuild Align step (step 2)

**Date:** 2026-11-03  
**Status:** Approved  
**Mockup:** Step 2 “Align” (instruction + Auto-detect, photo with handles + loupe, Back + Read stones)

## Goal

Replace the current Align chrome (large solid-blue handles, duplicated help/status copy, non-working Re-align if present, Edit stones / Save corners in the step body) with the mockup layout and behaviors. Corner detection and stone reading stay in `PhotoCapture`; corners remain owned there so Back/forward keeps them.

## Decisions (locked)

| Topic | Choice |
|-------|--------|
| Corner ownership | Keep in `PhotoCapture` (mounted across steps) — not lifted to `+page` |
| Component split | Upgrade `CornerEditor` for stage/handles/loupe; Align chrome (instruction + Auto-detect) in `PhotoCapture` align view |
| Auto-detect | Re-run existing `detectBoardCorners` → `alignPhoto` on the current image; reset the four handles |
| Save corners | Header menu only (Prompt 1); wire to existing `saveCorners` — remove from Align body if still present |
| Read stones busy | Inline on BottomBar primary (`alignBusy`), not a blocking modal |
| Handle labels | “Top left corner”, “Top right corner”, “Bottom right corner”, “Bottom left corner” |

## Architecture

```
+page.svelte
  ├─ BottomBar: Back + "Read stones" / "Re-read stones"
  │    alignBusy → disable + inline busy (no modal)
  │    onPrimary → photoCapture.readStones()
  └─ PhotoCapture (corners live here; survives Back/forward)
       ├─ Align chrome: instruction row + Auto-detect
       ├─ CornerEditor: photo, quad outline, handles, loupe
       └─ Existing: detect/align, readStones, saveCorners (header menu only)
```

### `+page.svelte`

- Keep `alignBusy` around `photoCapture.readStones()`.
- Pass busy into BottomBar/AppShell so the primary shows an inline busy state (`aria-busy`, disabled via existing `isReadStonesDisabled`).
- `onSaveCorners` → `photoCapture.saveCorners()` when `showDevTools` (unchanged wiring from Prompt 1).
- `onCornersChange` continues to drop completed correct/review/score when stones were already read.

### `PhotoCapture.svelte` (align view)

- Single instruction row (14px, `--ink-2`): “Drag each handle onto a corner of the wooden board, just outside the last line.” with a 44px-high outline **Auto-detect** at the right.
- Remove: duplicated “Check the outline, then choose Read stones” / old drag help; any Edit stones, Save corners, or Re-align controls in the step body; warped preview figure on Align if it still appears there (warped preview remains for Stones/preview view as today).
- Auto-detect: while a photo/`imageData` is present, re-run detect → `alignPhoto`, set `corners` to the result, call `onCornersChange` as for a manual edit when later steps need invalidation.
- Keep corners in local state; do not clear them when navigating away from Align (`view` changes only).
- Expose `saveCorners` for the header menu only.

### `CornerEditor.svelte`

Presentational stage over the fitted photo:

| Element | Spec |
|---------|------|
| Photo | Fit content width, aspect preserved, radius 12px |
| Outline | 2px `--handle` polygon through the four corners; `pointer-events: none` |
| Handles | `<button>`, 44×44 hit area; visible 20px circle (`--surface` fill, 3px `--handle` border, soft shadow); active/dragged grows to 28px (`--handle` fill, `--surface` border) |
| Pointer | Touch + mouse with pointer capture |
| Keyboard | Arrow = 1px; Shift+Arrow = 10px via existing `arrowDelta` |
| Bounds | Existing `moveCorner` / `clampPoint`; reject self-intersecting moves as today |
| Loupe | Only while dragging: 96px circle, 3px `--surface` border + shadow; photo at 3× centered on active handle; thin `--handle` crosshair. Top-center of stage by default; if active handle is within 140px of that spot, use bottom-center. Hide on pointer up/cancel |

## Error handling

- Auto-detect / OpenCV failures: keep existing error status path; do not clear the photo or leave Align.
- Read stones errors: existing status message path; `alignBusy` cleared in `finally`.
- Invalid corner moves (self-intersecting): keep current rejection behavior (optional status line if already present).

## Tests

1. **Handle clamping** — nudge/drag past image edge clamps via `moveCorner` / `clampPoint`.
2. **Keyboard nudging** — arrow = 1px, Shift+arrow = 10px.
3. **Auto-detect** — resets the four corners to a new detected quad (mock detect/align as needed).
4. **Persist across navigation** — edit corners → leave Align → Back → same corners.
5. Smoke: Align body has Auto-detect + handle aria-labels; no “Check the outline…”, Edit stones, Save corners, or Re-align in the step body.

## Out of scope

- Stones / Groups / Score visual redesigns
- Vision algorithm or model changes
- Lifting corners into `+page.svelte` shared state
- Changing header Save corners gating (`?devtools` / `isDevToolsEnabled`)
