# Groups Step Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild step 4 Groups to match the mockup (hint, capped Board, legend, Unsure|All sheet with Alive|Dead rows, embedded BottomBar) while keeping life/death analysis and overrides in `+page`.

**Architecture:** Pure helpers for centroid/region/filter; new `GroupsStep.svelte` owns layout and local focus/filter state and renders `Board` + sheet + `BottomBar`. Page wires statuses/toggle, hides AppShell bottom bar on review, removes Ambiguity slider UI (still reads localStorage strictness).

**Tech Stack:** Svelte 5, TypeScript, Vitest + Testing Library.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-11-03-groups-step-design.md`
- Viewport: fill height, no page scroll at 390×844; board max ~340px; sheet list scrolls if > ~40vh
- Ambiguity: `readAmbiguityStrictness()` only — no slider, no `writeAmbiguityStrictness` from UI
- Bottom bar inside sheet; `showBottomBar = false` when `step === 'review'`
- British spelling: `centre`

## File map

| Path | Responsibility |
|------|----------------|
| `src/lib/components/groups-step.ts` | Centroid, region name, filter helpers |
| `src/lib/components/groups-step.test.ts` | Unit tests for helpers |
| `src/lib/components/GroupsStep.svelte` | Groups step UI |
| `src/lib/components/GroupsStep.test.ts` | Filter, focus, toggle sync, primary disabled |
| `src/routes/+page.svelte` | Mount GroupsStep; hide AppShell bar; remove slider/copy |
| `src/routes/page.test.ts` | Update Groups-flow assertions |

---

### Task 1: Region / filter helpers

**Files:**
- Create: `src/lib/components/groups-step.ts`
- Create: `src/lib/components/groups-step.test.ts`

**Interfaces:**
- Produces:
  - `groupCentroid(points: readonly Point[]): { x: number; y: number }`
  - `regionName(centroid: { x: number; y: number }, boardSize: number): string`
  - `filterGroups<T extends { unsure: boolean }>(groups: readonly T[], filter: 'unsure' | 'all'): T[]`

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it } from 'vitest';
import { filterGroups, groupCentroid, regionName } from './groups-step';

describe('groupCentroid', () => {
  it('averages point coordinates', () => {
    expect(groupCentroid([{ x: 0, y: 0 }, { x: 2, y: 4 }])).toEqual({ x: 1, y: 2 });
  });
});

describe('regionName', () => {
  it('bins a 9x9 board into nine named regions with centre spelling', () => {
    expect(regionName({ x: 0, y: 0 }, 9)).toBe('top left');
    expect(regionName({ x: 4, y: 0 }, 9)).toBe('top centre');
    expect(regionName({ x: 8, y: 0 }, 9)).toBe('top right');
    expect(regionName({ x: 0, y: 4 }, 9)).toBe('middle left');
    expect(regionName({ x: 4, y: 4 }, 9)).toBe('middle centre');
    expect(regionName({ x: 8, y: 4 }, 9)).toBe('middle right');
    expect(regionName({ x: 0, y: 8 }, 9)).toBe('bottom left');
    expect(regionName({ x: 4, y: 8 }, 9)).toBe('bottom centre');
    expect(regionName({ x: 8, y: 8 }, 9)).toBe('bottom right');
  });
});

describe('filterGroups', () => {
  const groups = [
    { id: 'a', unsure: true },
    { id: 'b', unsure: false }
  ];

  it('keeps only unsure groups', () => {
    expect(filterGroups(groups, 'unsure').map((g) => g.id)).toEqual(['a']);
  });

  it('keeps all groups', () => {
    expect(filterGroups(groups, 'all').map((g) => g.id)).toEqual(['a', 'b']);
  });
});
```

- [ ] **Step 2: Run — expect FAIL**

Run: `npm run test:unit -- src/lib/components/groups-step.test.ts`

- [ ] **Step 3: Implement**

```ts
import type { Point } from '#lib/go/types';

export function groupCentroid(points: readonly Point[]): { x: number; y: number } {
  const n = points.length || 1;
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / n, y: sy / n };
}

function band(value: number, size: number): 0 | 1 | 2 {
  const max = size - 1;
  const t1 = max / 3;
  const t2 = (2 * max) / 3;
  if (value < t1) return 0;
  if (value < t2) return 1;
  return 2;
}

export function regionName(centroid: { x: number; y: number }, boardSize: number): string {
  const rows = ['top', 'middle', 'bottom'] as const;
  const cols = ['left', 'centre', 'right'] as const;
  return `${rows[band(centroid.y, boardSize)]} ${cols[band(centroid.x, boardSize)]}`;
}

export function filterGroups<T extends { unsure: boolean }>(
  groups: readonly T[],
  filter: 'unsure' | 'all'
): T[] {
  return filter === 'all' ? [...groups] : groups.filter((g) => g.unsure);
}
```

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit** `feat: add Groups step region and filter helpers`

---

### Task 2: GroupsStep component

**Files:**
- Create: `src/lib/components/GroupsStep.svelte`
- Create: `src/lib/components/GroupsStep.test.ts`

**Interfaces:**
- Consumes: `Board`, `BottomBar`, `groupsFromStatuses`, helpers from Task 1
- Props:
  - `board: Board`
  - `statuses: Readonly<Record<string, GroupMark>>`
  - `analysisReady: boolean`
  - `analysisMessage?: string`
  - `onToggleGroup: (point: Point) => void`
  - `onBack: () => void`
  - `onSeeScore: () => void`
  - `backLabel: string`

- [ ] **Step 1: Write failing component tests** covering:
  - Hint text present; no Ambiguity slider
  - Default Unsure filter: header “N groups to check” matches unsure count; All shows every group
  - Alive|Dead radiogroup calls `onToggleGroup` with a point from the group
  - Board group tap (via `data-hit`) focuses row + calls toggle
  - Focused row gets selected styling; See score disabled when `!analysisReady`
  - BottomBar Back / See score wired

- [ ] **Step 2: Run — expect FAIL** (component missing)

- [ ] **Step 3: Implement GroupsStep** per spec layout (hint, board max 340px, legend, sheet, embedded BottomBar). Local state: `listFilter`, `focusedGroupId`. Build groups via `groupsFromStatuses(board, statuses)`. Colour from first stone on board. Row label: `"Black · 3 stones"` / `"bottom left · guessed dead"`.

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit** `feat: add GroupsStep sheet UI`

---

### Task 3: Wire page + update page tests

**Files:**
- Modify: `src/routes/+page.svelte`
- Modify: `src/routes/page.test.ts`

**Interfaces:**
- When `step === 'review'`: render `GroupsStep`; `showBottomBar = false`; no `BoardEditor`, no Ambiguity slider, no long purple explanation
- Score still uses `BoardEditor` with `onToggleChain`
- Keep `readAmbiguityStrictness`; remove slider/`setAmbiguityStrictness` UI path

- [ ] **Step 1: Update page tests** to use Groups sheet / board hits instead of BoardEditor labels on review; remove Ambiguity slider tests; keep Score BoardEditor assertions where Score still mounts editor; persist overrides via Groups controls

- [ ] **Step 2: Run — expect FAIL** against old page UI

- [ ] **Step 3: Wire `+page.svelte`**

- [ ] **Step 4: Run full unit suite — expect PASS**

Run: `npm run test:unit`

- [ ] **Step 5: Commit** `feat: rebuild Groups step with sheet and Board`

---

## Spec coverage checklist

- [x] Hint one-liner
- [x] Board groups mode visuals (existing Board)
- [x] Legend
- [x] Sheet Unsure|All + Alive|Dead + focus tint
- [x] Bottom bar inside sheet / hide AppShell bar
- [x] Ambiguity internal via localStorage read
- [x] Persist overrides
- [x] Tests: sync, filter, focus
