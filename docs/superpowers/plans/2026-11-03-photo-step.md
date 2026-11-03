# Photo Step Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild step 1 Photo to match the mockup (`CaptureStep` + gated file buttons, default 19×19, hand-place link) while keeping local vision processing in `PhotoCapture`.

**Architecture:** New `CaptureStep.svelte` owns Photo chrome and hidden file inputs. `PhotoCapture` drops capture chrome and accepts files via `openFile(file)`. `+page.svelte` owns size (default 19, kept on Start over), wires file → `openFile`, size change → clear photo, hand-place → Stones.

**Tech Stack:** Svelte 5, TypeScript, Vitest + Testing Library, Playwright.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-11-03-photo-step-design.md`
- Tokens from `src/styles/tokens.css` (`--primary`, `--surface`, `--ink-2`, `--muted`, `--line`)
- Disabled controls: reduced opacity + `aria-disabled` (non-activating), not color-only
- No `localStorage` for size; in-session last selection only
- Do not redesign Align/Stones/Groups/Score

## File map

| Path | Responsibility |
|------|----------------|
| `src/lib/components/CaptureStep.svelte` | Photo-step UI |
| `src/lib/components/CaptureStep.test.ts` | Size gate, hand-place, replace row |
| `src/lib/components/PhotoCapture.svelte` | Vision only; `openFile` / preview |
| `src/routes/+page.svelte` | Wire CaptureStep; size/reset behavior |
| `src/routes/page.test.ts` | Update + new page-level tests |
| `tests/score-flow.spec.ts` | Rename Place stones control |

---

### Task 1: `CaptureStep` UI + unit tests

**Files:**
- Create: `src/lib/components/CaptureStep.svelte`
- Create: `src/lib/components/CaptureStep.test.ts`

**Interfaces:**
- Consumes: `BoardSize` from `#lib/go/types`
- Produces props:
  - `boardSize: BoardSize | null`
  - `hasPhoto?: boolean` (default false)
  - `previewUrl?: string` (default `''`)
  - `onSelectSize: (size: BoardSize) => void`
  - `onFile: (file: File) => void`
  - `onPlaceByHand: () => void`

- [ ] **Step 1: Write failing tests** in `CaptureStep.test.ts`:

```ts
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CaptureStep from './CaptureStep.svelte';

afterEach(cleanup);

describe('CaptureStep', () => {
  it('disables photo buttons until a size is picked', async () => {
    const onFile = vi.fn();
    render(CaptureStep, {
      props: {
        boardSize: null,
        onSelectSize: vi.fn(),
        onFile,
        onPlaceByHand: vi.fn()
      }
    });
    const take = screen.getByRole('button', { name: 'Take photo' });
    expect(take).toHaveAttribute('aria-disabled', 'true');
    await fireEvent.click(take);
    expect(onFile).not.toHaveBeenCalled();
  });

  it('enables photo buttons when size is set', () => {
    render(CaptureStep, {
      props: {
        boardSize: 19,
        onSelectSize: vi.fn(),
        onFile: vi.fn(),
        onPlaceByHand: vi.fn()
      }
    });
    expect(screen.getByRole('button', { name: 'Take photo' })).not.toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('calls onPlaceByHand for manual placement', async () => {
    const onPlaceByHand = vi.fn();
    render(CaptureStep, {
      props: {
        boardSize: 13,
        onSelectSize: vi.fn(),
        onFile: vi.fn(),
        onPlaceByHand
      }
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Place stones by hand instead' }));
    expect(onPlaceByHand).toHaveBeenCalledOnce();
  });

  it('shows replace photo when hasPhoto', () => {
    render(CaptureStep, {
      props: {
        boardSize: 19,
        hasPhoto: true,
        previewUrl: 'data:image/jpeg;base64,xx',
        onSelectSize: vi.fn(),
        onFile: vi.fn(),
        onPlaceByHand: vi.fn()
      }
    });
    expect(screen.getByRole('button', { name: 'Replace photo' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Take photo' })).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run tests — expect FAIL** (module missing)

Run: `npm run test:unit -- src/lib/components/CaptureStep.test.ts`

- [ ] **Step 3: Implement `CaptureStep.svelte`** per spec (title, size cards Small/Medium/Full board, Take/Library or Replace, caption, hand-place). Hidden file inputs: take has `capture="environment"`, library does not. Padding `24px 16px 16px` on root; `gap: 28px` between sections. Inline SVG icons (camera / image), matching BottomBar style.

- [ ] **Step 4: Run tests — expect PASS**

- [ ] **Step 5: Commit** `feat: add CaptureStep for photo mockup`

---

### Task 2: `PhotoCapture` accepts files without capture chrome

**Files:**
- Modify: `src/lib/components/PhotoCapture.svelte`

**Interfaces:**
- Produces:
  - `export async function openFile(file: File): Promise<void>` — same pipeline as former `choosePhoto`
  - `export function clearPhoto(): void` (or keep `resetToken` effect; prefer also exporting `clearPhoto` for size-change)
  - `onPhotoChange?: (loaded: boolean, previewUrl?: string) => void` — pass `previewUrl` when loaded, `''` when cleared

- [ ] **Step 1: Remove** capture-view `<label class="file">` / visible input / capture help. When `view === 'capture'`, still show status/error messages if any; otherwise empty.
- [ ] **Step 2: Extract** file handling into `openFile(file)`; call from former input path if any tests still use DOM input (they should move to CaptureStep).
- [ ] **Step 3: Unit smoke** — existing page tests that change file input will be updated in Task 3; run `npm run test:unit -- src/lib/components/` if any PhotoCapture-specific tests exist (none today).
- [ ] **Step 4: Commit** `refactor: PhotoCapture openFile without native capture chrome`

---

### Task 3: Wire `+page.svelte` + page/e2e tests

**Files:**
- Modify: `src/routes/+page.svelte`
- Modify: `src/routes/page.test.ts`
- Modify: `tests/score-flow.spec.ts`
- Modify: `tests/editor.spec.ts` if it uses Place stones / Board photo

**Page behavior:**
- `chosenSize = $state<BoardSize>(19)`; `board = createBoard(19)`
- `photoPreviewUrl = $state('')`; update from `onPhotoChange`
- `requestReset`: confirm if `hasPhoto || history.length > 0 || ownership !== null` (not size alone)
- `applyReset`: keep `chosenSize`; `board = createBoard(chosenSize)`; clear photo via `resetToken`
- `selectSize`: existing clears + `resetToken += 1`; if had photo, `dropCompleted('capture','align','correct','review','score')` else `dropCompleted('align','correct','review','score')`
- Render `<CaptureStep>` when `step === 'capture'`; `onFile={(f) => photoCapture?.openFile(f)}`
- Remove old capture-intro fieldset / Place stones

**Tests to update/add in `page.test.ts`:**
- Helpers: `Place stones by hand instead`; size radios include descriptors — prefer `getByRole('radio', { name: /9×9/ })`
- Gated buttons: render `CaptureStep` covered in Task 1; page test: default 19 enables Take photo
- Size only on Photo: after hand-place, no radiogroup
- Manual path: hand-place → empty board; default or chosen size
- Start over keeps size (pick 9×9, clear, still 9×9 selected)
- Size change clears photo UI (mock hasPhoto path: set photo via stub or skip OpenCV — use CaptureStep hasPhoto prop at unit level already; page-level: after failed non-image, still on photo with Take buttons; for clear-on-size, call selectSize after manually setting hasPhoto if needed via navigating — simplest: unit test CaptureStep + assert `selectSize` increments resetToken by checking Take/Library return after size change when preview was shown — may require exposing state. Prefer: in page test, mock PhotoCapture openFile to set hasPhoto through onPhotoChange. Or test selectSize side effect by rendering page, choosing size, and verifying radiogroup still works; dedicated test: render CaptureStep hasPhoto then page selectSize clears — page test with vi.mock on PhotoCapture is heavy. Spec test 5: implement by exporting clear via resetToken: render page → (simulate) — use `photoChanged` indirectly. Practical approach: after `chooseSize('9×9')`, fire `onPhotoChange` isn't accessible. Mock `#lib/components/PhotoCapture.svelte` in that one test OR accept CaptureStep unit coverage for replace UI + page test that changing size after hand-place keeps radiogroup only on photo. Add page test: start with default, click 13×13, Start over → 13 still checked.

- [ ] **Step 1: Update failing page/e2e tests** to new copy; add keep-size / manual / size-lock tests
- [ ] **Step 2: Run** `npm run test:unit -- src/routes/page.test.ts src/lib/components/CaptureStep.test.ts` — FAIL on old selectors
- [ ] **Step 3: Wire page + PhotoCapture**
- [ ] **Step 4: PASS unit tests; run `npm run test:e2e -- tests/score-flow.spec.ts` if browser available
- [ ] **Step 5: Commit** `feat: rebuild photo step with CaptureStep`

---

### Task 4: Spec/plan docs commit (if not already)

- [ ] Commit `docs/superpowers/specs/2026-11-03-photo-step-design.md` and this plan if untracked
