# Align Step Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild step 2 Align to match the mockup (instruction + Auto-detect, restyled handles, drag loupe, Back + busy Read stones) while keeping corners in `PhotoCapture`.

**Architecture:** Upgrade `CornerEditor` for stage/handles/loupe. Put Align chrome in `PhotoCapture` align view with Auto-detect re-running detect→align. Page/BottomBar show inline busy on Read stones. Corners stay in `PhotoCapture` across navigation.

**Tech Stack:** Svelte 5, TypeScript, Vitest + Testing Library.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-11-03-align-step-design.md`
- Tokens: `--handle`, `--surface`, `--ink-2`, `--primary`
- Handle hit 44×44; visible 20px (active 28px); loupe 96px / 3× / 140px flip
- No vision algorithm changes; no lifting corners to `+page`

## File map

| Path | Responsibility |
|------|----------------|
| `src/lib/components/loupe-placement.ts` | Top vs bottom loupe choice |
| `src/lib/components/loupe-placement.test.ts` | 140px threshold tests |
| `src/lib/components/CornerEditor.svelte` | Photo stage, handles, loupe |
| `src/lib/components/CornerEditor.test.ts` | Clamp, keyboard, loupe visibility |
| `src/lib/components/PhotoCapture.svelte` | Align chrome + Auto-detect |
| `src/lib/components/PhotoCapture.test.ts` | Auto-detect resets corners |
| `src/lib/components/BottomBar.svelte` | Inline primary busy |
| `src/lib/components/AppShell.svelte` | Pass `primaryBusy` |
| `src/routes/+page.svelte` | Wire busy; persist smoke via existing PhotoCapture |
| `src/routes/page.test.ts` | Persist corners across Back; Align chrome smoke |

---

### Task 1: Loupe placement helper

**Files:**
- Create: `src/lib/components/loupe-placement.ts`
- Create: `src/lib/components/loupe-placement.test.ts`

**Interfaces:**
- Produces: `loupeEdge(handle: {x,y}, stage: {width,height}, loupeSize = 96, clearance = 140): 'top' | 'bottom'`

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it } from 'vitest';
import { loupeEdge } from './loupe-placement';

describe('loupeEdge', () => {
  const stage = { width: 400, height: 500 };

  it('uses top-center when the handle is far from that spot', () => {
    expect(loupeEdge({ x: 200, y: 400 }, stage)).toBe('top');
  });

  it('moves to bottom-center when the handle is within 140px of the top loupe spot', () => {
    // top spot center ≈ (200, 48) for 96px loupe
    expect(loupeEdge({ x: 200, y: 80 }, stage)).toBe('bottom');
  });
});
```

- [ ] **Step 2: Run — expect FAIL** (module missing)

Run: `npm run test:unit -- src/lib/components/loupe-placement.test.ts`

- [ ] **Step 3: Implement**

```ts
export function loupeEdge(
  handle: { x: number; y: number },
  stage: { width: number; height: number },
  loupeSize = 96,
  clearance = 140
): 'top' | 'bottom' {
  const topSpot = { x: stage.width / 2, y: loupeSize / 2 };
  const dx = handle.x - topSpot.x;
  const dy = handle.y - topSpot.y;
  return Math.hypot(dx, dy) <= clearance ? 'bottom' : 'top';
}
```

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit** `feat: add loupe edge placement helper`

---

### Task 2: CornerEditor handles + loupe + keyboard/clamp tests

**Files:**
- Modify: `src/lib/components/CornerEditor.svelte`
- Create: `src/lib/components/CornerEditor.test.ts`

**Interfaces:**
- Consumes: `moveCorner`, `arrowDelta`, `loupeEdge`
- Props unchanged: `imageUrl`, `width`, `height`, `corners`, `onchange`
- Labels: “Top left corner”, etc. (no hyphens)

- [ ] **Step 1: Write failing tests** for keyboard nudge, clamp at edge, active loupe while pointer down

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Restyle handles (20/28px), loupe while dragging, pointer capture kept**

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit** `feat: restyle Align handles and add drag loupe`

---

### Task 3: PhotoCapture Align chrome + Auto-detect

**Files:**
- Modify: `src/lib/components/PhotoCapture.svelte`
- Create: `src/lib/components/PhotoCapture.test.ts`

**Interfaces:**
- Add `autoDetectCorners()` (internal; button calls it)
- Align view: instruction row + Auto-detect; remove duplicate help/status lines on align; no warped figure on align view

- [ ] **Step 1: Failing test** — Auto-detect resets corners (mock opencv/detect/align)

- [ ] **Step 2–4: Implement + pass**

- [ ] **Step 5: Commit** `feat: add Auto-detect on Align step`

---

### Task 4: BottomBar busy + page persist/smoke tests

**Files:**
- Modify: `BottomBar.svelte`, `AppShell.svelte`, `+page.svelte`
- Modify: `src/routes/page.test.ts`

- [ ] **Step 1: Tests** — primary `aria-busy` when reading; corners persist after navigate away and Back; Align shows Auto-detect, not “Check the outline”

- [ ] **Step 2–4: Wire `primaryBusy={alignBusy}`; pass tests**

- [ ] **Step 5: Commit** `feat: Align busy Read stones and corner persistence tests`
