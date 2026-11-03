# Rebuild Photo step (step 1)

**Date:** 2026-11-03  
**Status:** Approved  
**Mockup:** Step 1 “Photo” (title, size cards, Take photo / Choose from library, hand-place link)

## Goal

Replace the current Photo step chrome (native file input, segment size control, disabled “Place stones”, any Start over on this step) with the mockup layout and behaviors. Photo processing stays local and unchanged; selecting a file still advances to Align.

## Decisions (locked)

| Topic | Choice |
|-------|--------|
| Component split | New `CaptureStep.svelte` for step-1 UI; `PhotoCapture` keeps vision only |
| Default size | Fresh load: **19×19** preselected (no persisted preference today) |
| Start over + size | Restore **last selected** size (do not clear to `null`) |
| Size change with photo | **Clear** photo and recognition; user must take/choose again |
| Hand place | “Place stones by hand instead” → Stones with empty board of chosen size |
| Photo buttons when size null | Disabled: reduced opacity + `aria-disabled` (non-activating) |
| Start over UI | Header menu only (already); remove from this step if present |
| Content padding | Capture step: `24px 16px 16px`, `28px` gap between sections |

## Architecture

```
+page.svelte                 (chosenSize, hasPhoto, navigation, reset)
  ├─ CaptureStep.svelte      (Photo-step layout + file-button UX)
  └─ PhotoCapture.svelte     (decode / detect / align / read; no capture chrome)
```

### `+page.svelte` ownership

- `chosenSize: BoardSize` — initialize to `19`; initial `board = createBoard(19)`. On Start over keep last selected (do not set `null`); reset board to empty `createBoard(chosenSize)`.
- Normal app flow never leaves `chosenSize` null. `CaptureStep` still accepts `BoardSize | null` so the disabled-button gate (and its test) can be exercised with `null`.
- Start over **confirm** must not treat size alone as dirty (size is always set). Confirm when there is meaningful progress: photo loaded, edit history, or group ownership (same spirit as today without the old `chosenSize !== null` signal).
- `selectSize(size)` — update board via existing `selectBoardSize`; clear history/manual/confidence/groups as today; **also** clear photo through `PhotoCapture` (reset token or `clearPhoto`) so Take/Library return.
- Size radiogroup only rendered inside `CaptureStep` (Photo step only) → size change allowed only here.
- File success → existing `photoChanged` → mark capture complete → `step = 'align'`.
- Hand place → `markCompleted('capture')` → `step = 'correct'` with empty board of `chosenSize`.
- Remove old capture-intro markup (lede/fieldset/Place stones) in favor of `CaptureStep`.

### `CaptureStep.svelte`

Presentational + local file-input triggers. Props (indicative):

| Prop | Notes |
|------|--------|
| `boardSize` | `BoardSize \| null` — `null` disables photo buttons |
| `hasPhoto` | When true, show thumbnail + “Replace photo” instead of Take/Library |
| `previewUrl` | Small thumbnail when `hasPhoto` |
| `onSelectSize` | `(size: BoardSize) => void` |
| `onFile` | `(file: File) => void` — page/PhotoCapture processes |
| `onPlaceByHand` | `() => void` |

Layout (section gap 28px):

1. **Title block** — “Score a finished game” (30px, weight 800, letter-spacing `-0.02em`); one line below at 15px `--ink-2`: “Photograph the board and Go Score reads the stones. Japanese scoring is the default.”
2. **Board size** — label 14px / 700; radiogroup of three equal cards, 3-column grid, 10px gap: 9×9 “Small”, 13×13 “Medium”, 19×19 “Full board”. No images/icons. Each card is a button, min-height 72px, padding 12px, radius 14px, 1.5px `--line` border on `--surface`. Size text 20px / 800; descriptor 12px `--muted`. Selected: fill `--primary`, text `--surface`, descriptor `#EADBC3` (no border change).
3. **Board photo** — label 14px / 700; two full-width 56px buttons, 10px gap: primary “Take photo” (camera icon), outline “Choose from library” (image icon, 1.5px `--primary` border and text). Hidden `<input type="file" accept="image/*">`: Take sets `capture="environment"`, Library does not. Caption 13px `--muted`: “Shoot straight down with all four corners in frame. The photo stays on this device.”
4. **Hand place** — centered text button at bottom of content, min-height 48px, 15px / 700, `--primary`, underlined: “Place stones by hand instead”.

When `hasPhoto`: replace the two buttons with a small thumbnail row and “Replace photo” (triggers file chooser again; same processing). Stepper Continue for completed steps remains via existing AppShell/Stepper (not a new bottom bar on capture).

Disabled photo actions (when `boardSize === null`): opacity reduced + `aria-disabled="true"`; clicks/keyboard must not open the file picker. Prefer not relying on color alone.

### `PhotoCapture.svelte`

- Remove capture-view native `<label>` / visible file input and its help copy.
- Keep align/preview/status/CornerEditor behavior.
- Accept files via exported method or callback from `CaptureStep`/`page` (`openFile` / shared `choosePhoto` logic).
- Expose `clearPhoto` (or continue `resetToken`) and a preview URL for the Replace thumbnail.
- Processing pipeline unchanged: decode → OpenCV → detect → align → `onPhotoChange(true)` → Align step.

## Error handling

- Invalid / non-image files: keep existing error alert path from `PhotoCapture` (“Choose an image file.” / decode errors). Stay on Photo; hand-place still available when size is set.
- Busy/working status messages remain for align/read; not shown as the old capture file chrome.

## Tests

Update helpers/assertions that target “Place stones” or the native “Board photo” input to the new control names.

Add / revise:

1. **Gated photo buttons** — with `boardSize === null` (CaptureStep or page harness), Take / Library are `aria-disabled` and do not activate; with a size, enabled.
2. **Size only on Photo** — after hand-place (or leaving Photo), no “Board size” radiogroup; size may still appear as header chip.
3. **Manual placement** — select size (or use default 19), hand-place → Stones empty board of that size; capture completed for stepper.
4. **Start over keeps size** — pick e.g. 9×9, start over → 9×9 still selected, photo buttons enabled.
5. **Size change clears photo** — when a photo is present, changing size restores Take/Library (no thumbnail).

Playwright `score-flow` (and any other e2e using Place stones) updated to “Place stones by hand instead”.

## Out of scope

- Align / Stones / Groups / Score visual redesigns
- Vision algorithm or model changes
- Persisting size to `localStorage` beyond in-session last selection
- Moving Start over out of HeaderMenu
