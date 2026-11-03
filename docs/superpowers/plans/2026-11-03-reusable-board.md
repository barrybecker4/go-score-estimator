# Reusable Board Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extract a presentational SVG `Board.svelte` (plus pure geometry and groups helpers) so Stones, Groups, and Score share identical board visuals matching the Claude mockups, while `BoardEditor` keeps its public API and a11y behavior.

**Architecture:** Pure `board-geometry.ts` owns logical-size math (`DEFAULT_LOGICAL_SIZE = 1000`). `board-groups.ts` turns a `Board` + point-keyed `statuses` into structured `BoardGroup[]`. `Board.svelte` draws wood/grid/hoshi/territory/stones/rings by `mode`. `BoardEditor` adapts existing props into `Board` props, stacks an a11y overlay SVG (`pointer-events: none`) for per-intersection buttons/keyboard, and routes taps through `onPointTap` / `onGroupTap`.

**Tech Stack:** Svelte 5 runes, TypeScript, Vitest + `@testing-library/svelte` + jsdom, existing `#lib/go/board` (`getChain`, `pointKey`).

## Global Constraints

- Spec: `docs/superpowers/specs/2026-11-03-reusable-board-design.md`
- SVG only; logical `s` default 1000; optional `size` overrides logical size; CSS scales the square
- Do not change `+page.svelte` prop shape or add mockup chrome
- Keep `BoardEditor` public props: `board`, `uncertain`, `confidence`, `statuses`, `territory`, `onchange`, `onToggleChain`
- Score territory uses rounded squares (supersedes soft-wash look from the territory-wash spec)
- Preserve existing `BoardEditor` a11y/behavior tests (update selectors only if class names move into `Board` — prefer keeping `.uncertain` / `.unsure-group` / `[data-line]`)

## File map

| Path | Responsibility |
|------|----------------|
| `src/lib/components/board-geometry.ts` | Margin, cell, point↔pixel, hoshi, radii |
| `src/lib/components/board-geometry.test.ts` | Geometry unit tests |
| `src/lib/components/board-groups.ts` | `BoardGroup` type + `groupsFromStatuses` |
| `src/lib/components/board-groups.test.ts` | Groups clustering tests |
| `src/lib/components/Board.svelte` | Presentational SVG board |
| `src/lib/components/Board.test.ts` | Snapshots for three modes + light interaction |
| `src/lib/components/BoardEditor.svelte` | Adapter + a11y overlay; compose `Board` |
| `src/lib/components/BoardEditor.test.ts` | Adjust only if needed |

---

### Task 1: `board-geometry.ts`

**Files:**
- Create: `src/lib/components/board-geometry.ts`
- Create: `src/lib/components/board-geometry.test.ts`

**Interfaces:**
- Consumes: `BoardSize` from `#lib/go/types`; `Point` from `#lib/go/types`
- Produces:
  - `DEFAULT_LOGICAL_SIZE: 1000`
  - `boardMargin(s: number): number`
  - `cellSize(s: number, n: BoardSize): number`
  - `pointToPixel(x: number, y: number, n: BoardSize, s?: number): { cx: number; cy: number }`
  - `pixelToPoint(px: number, py: number, n: BoardSize, s?: number): Point | null`
  - `hoshiPoints(n: BoardSize): Point[]`
  - `stoneRadius(d: number): number`
  - `hitRadius(d: number, n: BoardSize): number`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/components/board-geometry.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { BoardSize } from '#lib/go/types';
import {
  DEFAULT_LOGICAL_SIZE,
  boardMargin,
  cellSize,
  hitRadius,
  hoshiPoints,
  pixelToPoint,
  pointToPixel,
  stoneRadius
} from './board-geometry';

describe('board geometry', () => {
  it('uses 5% margin and derived cell size', () => {
    const s = 1000;
    expect(boardMargin(s)).toBe(50);
    expect(cellSize(s, 9)).toBe((1000 - 100) / 8);
    expect(cellSize(s, 19)).toBe((1000 - 100) / 18);
  });

  it('defaults logical size to 1000', () => {
    expect(DEFAULT_LOGICAL_SIZE).toBe(1000);
    expect(pointToPixel(0, 0, 9)).toEqual(pointToPixel(0, 0, 9, 1000));
  });

  it.each([9, 13, 19] as BoardSize[])('round-trips corners and center on %s', (n) => {
    const s = 1000;
    const points = [
      { x: 0, y: 0 },
      { x: n - 1, y: 0 },
      { x: 0, y: n - 1 },
      { x: n - 1, y: n - 1 },
      { x: Math.floor(n / 2), y: Math.floor(n / 2) }
    ];
    for (const point of points) {
      const { cx, cy } = pointToPixel(point.x, point.y, n, s);
      expect(pixelToPoint(cx, cy, n, s)).toEqual(point);
    }
  });

  it('returns null for pixelToPoint outside the wood rect', () => {
    expect(pixelToPoint(-1, 500, 9, 1000)).toBeNull();
    expect(pixelToPoint(500, 1001, 9, 1000)).toBeNull();
  });

  it('lists standard hoshi for 9, 13, and 19', () => {
    expect(hoshiPoints(9)).toEqual([
      { x: 2, y: 2 },
      { x: 6, y: 2 },
      { x: 4, y: 4 },
      { x: 2, y: 6 },
      { x: 6, y: 6 }
    ]);
    expect(hoshiPoints(13)).toEqual([
      { x: 3, y: 3 },
      { x: 9, y: 3 },
      { x: 6, y: 6 },
      { x: 3, y: 9 },
      { x: 9, y: 9 }
    ]);
    expect(hoshiPoints(19)).toEqual([
      { x: 3, y: 3 },
      { x: 9, y: 3 },
      { x: 15, y: 3 },
      { x: 3, y: 9 },
      { x: 9, y: 9 },
      { x: 15, y: 9 },
      { x: 3, y: 15 },
      { x: 9, y: 15 },
      { x: 15, y: 15 }
    ]);
  });

  it('sizes stone and hit radii from the cell', () => {
    const d = 100;
    expect(stoneRadius(d)).toBe(47);
    expect(hitRadius(d, 9)).toBe(55);
    expect(hitRadius(d, 19)).toBe(50);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test:unit -- src/lib/components/board-geometry.test.ts`

Expected: FAIL (module not found / exports missing).

- [ ] **Step 3: Implement `board-geometry.ts`**

Create `src/lib/components/board-geometry.ts`:

```ts
import type { BoardSize, Point } from '#lib/go/types';

export const DEFAULT_LOGICAL_SIZE = 1000;

export function boardMargin(s: number): number {
  return 0.05 * s;
}

export function cellSize(s: number, n: BoardSize): number {
  return (s - 2 * boardMargin(s)) / (n - 1);
}

export function pointToPixel(
  x: number,
  y: number,
  n: BoardSize,
  s: number = DEFAULT_LOGICAL_SIZE
): { cx: number; cy: number } {
  const m = boardMargin(s);
  const d = cellSize(s, n);
  return { cx: m + x * d, cy: m + y * d };
}

export function pixelToPoint(
  px: number,
  py: number,
  n: BoardSize,
  s: number = DEFAULT_LOGICAL_SIZE
): Point | null {
  if (px < 0 || py < 0 || px > s || py > s) return null;
  const m = boardMargin(s);
  const d = cellSize(s, n);
  const x = Math.round((px - m) / d);
  const y = Math.round((py - m) / d);
  if (x < 0 || y < 0 || x >= n || y >= n) return null;
  return { x, y };
}

export function hoshiPoints(n: BoardSize): Point[] {
  if (n === 9) {
    return [
      { x: 2, y: 2 },
      { x: 6, y: 2 },
      { x: 4, y: 4 },
      { x: 2, y: 6 },
      { x: 6, y: 6 }
    ];
  }
  if (n === 13) {
    return [
      { x: 3, y: 3 },
      { x: 9, y: 3 },
      { x: 6, y: 6 },
      { x: 3, y: 9 },
      { x: 9, y: 9 }
    ];
  }
  const stars = [3, 9, 15];
  const points: Point[] = [];
  for (const y of stars) for (const x of stars) points.push({ x, y });
  return points;
}

export function stoneRadius(d: number): number {
  return 0.47 * d;
}

export function hitRadius(d: number, n: BoardSize): number {
  return n === 9 ? d * 0.55 : d * 0.5;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm run test:unit -- src/lib/components/board-geometry.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/components/board-geometry.ts src/lib/components/board-geometry.test.ts
git commit -m "$(cat <<'EOF'
Add board geometry helpers for logical SVG coordinates.

EOF
)"
```

---

### Task 2: `board-groups.ts`

**Files:**
- Create: `src/lib/components/board-groups.ts`
- Create: `src/lib/components/board-groups.test.ts`

**Interfaces:**
- Consumes: `Board`, `GroupMark`, `Point` from `#lib/go/types`; `getChain`, `pointKey` from `#lib/go/board`
- Produces:
  - `export type BoardGroup = { id: string; points: Point[]; status: 'alive' | 'dead'; unsure: boolean }`
  - `groupsFromStatuses(board: Board, statuses: Readonly<Record<string, GroupMark>>): BoardGroup[]`
  - `parsePointKey(key: string): Point | null`
  - `territoryLists(territory: Readonly<Record<string, 'black' | 'white'>>): { black: Point[]; white: Point[] }`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/components/board-groups.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createBoard, updateStone } from '#lib/go/board';
import { groupsFromStatuses, parsePointKey, territoryLists } from './board-groups';

describe('groupsFromStatuses', () => {
  it('builds one group per orthogonal chain with stable id', () => {
    let board = createBoard(9);
    board = updateStone(board, { x: 0, y: 0 }, 'black');
    board = updateStone(board, { x: 1, y: 0 }, 'black');
    board = updateStone(board, { x: 3, y: 0 }, 'white');

    const groups = groupsFromStatuses(board, {
      '0,0': 'alive',
      '1,0': 'alive',
      '3,0': 'dead'
    });

    expect(groups).toHaveLength(2);
    expect(groups.find((g) => g.id === '0,0')).toMatchObject({
      status: 'alive',
      unsure: false,
      points: [
        { x: 0, y: 0 },
        { x: 1, y: 0 }
      ]
    });
    expect(groups.find((g) => g.id === '3,0')).toMatchObject({
      status: 'dead',
      unsure: false,
      points: [{ x: 3, y: 0 }]
    });
  });

  it('maps unsure and ambiguous marks', () => {
    let board = createBoard(9);
    board = updateStone(board, { x: 0, y: 0 }, 'black');
    board = updateStone(board, { x: 2, y: 0 }, 'white');
    board = updateStone(board, { x: 4, y: 0 }, 'black');

    const groups = groupsFromStatuses(board, {
      '0,0': 'unsure-dead',
      '2,0': 'unsure-alive',
      '4,0': 'ambiguous'
    });

    expect(groups.find((g) => g.id === '0,0')).toMatchObject({ status: 'dead', unsure: true });
    expect(groups.find((g) => g.id === '2,0')).toMatchObject({ status: 'alive', unsure: true });
    expect(groups.find((g) => g.id === '4,0')).toMatchObject({ status: 'alive', unsure: true });
  });

  it('treats unmarked chains as alive and sure', () => {
    const board = updateStone(createBoard(9), { x: 1, y: 1 }, 'white');
    expect(groupsFromStatuses(board, {})).toEqual([
      { id: '1,1', points: [{ x: 1, y: 1 }], status: 'alive', unsure: false }
    ]);
  });
});

describe('helpers', () => {
  it('parses point keys and splits territory lists', () => {
    expect(parsePointKey('3,4')).toEqual({ x: 3, y: 4 });
    expect(parsePointKey('bad')).toBeNull();
    expect(territoryLists({ '0,0': 'black', '1,2': 'white', '2,2': 'black' })).toEqual({
      black: [
        { x: 0, y: 0 },
        { x: 2, y: 2 }
      ],
      white: [{ x: 1, y: 2 }]
    });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test:unit -- src/lib/components/board-groups.test.ts`

Expected: FAIL (module not found).

- [ ] **Step 3: Implement `board-groups.ts`**

Create `src/lib/components/board-groups.ts`:

```ts
import { getChain, pointKey } from '#lib/go/board';
import type { Board, GroupMark, Point } from '#lib/go/types';

export type BoardGroup = {
  id: string;
  points: Point[];
  status: 'alive' | 'dead';
  unsure: boolean;
};

export function parsePointKey(key: string): Point | null {
  const match = /^(\d+),(\d+)$/.exec(key);
  if (!match) return null;
  return { x: Number(match[1]), y: Number(match[2]) };
}

export function territoryLists(
  territory: Readonly<Record<string, 'black' | 'white'>>
): { black: Point[]; white: Point[] } {
  const black: Point[] = [];
  const white: Point[] = [];
  for (const [key, owner] of Object.entries(territory)) {
    const point = parsePointKey(key);
    if (!point) continue;
    if (owner === 'black') black.push(point);
    else white.push(point);
  }
  black.sort((a, b) => a.y - b.y || a.x - b.x);
  white.sort((a, b) => a.y - b.y || a.x - b.x);
  return { black, white };
}

export function groupsFromStatuses(
  board: Board,
  statuses: Readonly<Record<string, GroupMark>>
): BoardGroup[] {
  const seen = new Set<string>();
  const groups: BoardGroup[] = [];

  for (let y = 0; y < board.size; y += 1) {
    for (let x = 0; x < board.size; x += 1) {
      if (board.intersections[y][x] === null) continue;
      const startKey = pointKey({ x, y });
      if (seen.has(startKey)) continue;

      const points = getChain(board, { x, y });
      for (const point of points) seen.add(pointKey(point));

      let dead = false;
      let unsure = false;
      for (const point of points) {
        const mark = statuses[pointKey(point)];
        if (mark === 'dead' || mark === 'unsure-dead') dead = true;
        if (mark === 'unsure-alive' || mark === 'unsure-dead' || mark === 'ambiguous') {
          unsure = true;
        }
      }

      const id = points.map(pointKey).sort()[0]!;
      groups.push({ id, points, status: dead ? 'dead' : 'alive', unsure });
    }
  }

  return groups;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm run test:unit -- src/lib/components/board-groups.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/components/board-groups.ts src/lib/components/board-groups.test.ts
git commit -m "$(cat <<'EOF'
Add BoardGroup clustering from point-keyed statuses.

EOF
)"
```

---

### Task 3: `Board.svelte` + mode snapshots

**Files:**
- Create: `src/lib/components/Board.svelte`
- Create: `src/lib/components/Board.test.ts`
- Create: `src/lib/components/__snapshots__/Board.test.ts.snap` (via vitest)

**Interfaces:**
- Consumes: geometry helpers; `BoardGroup` from `./board-groups`; `Point`, `BoardSize`, `Stone` from `#lib/go/types`
- Produces: presentational `Board.svelte` with props from the spec (`boardSize`, `stones`, `mode`, `groups`, `focusedGroupId`, `lowConfidencePoints`, `selectedPoint`, `territory`, `size`, `onPointTap`, `onGroupTap`)

- [ ] **Step 1: Write failing snapshot / structural tests**

Create `src/lib/components/Board.test.ts`:

```ts
import { cleanup, fireEvent, render } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Board from './Board.svelte';
import type { BoardGroup } from './board-groups';

afterEach(cleanup);

const stones = Array.from({ length: 9 }, () => Array<null | 'black' | 'white'>(9).fill(null));
stones[2][2] = 'black';
stones[2][3] = 'black';
stones[3][2] = 'white';
stones[5][5] = 'white';
stones[5][6] = 'white';
stones[6][5] = 'white';

const deadGroup: BoardGroup = {
  id: '5,5',
  points: [
    { x: 5, y: 5 },
    { x: 6, y: 5 },
    { x: 5, y: 6 }
  ],
  status: 'dead',
  unsure: false
};

const unsureGroup: BoardGroup = {
  id: '2,2',
  points: [
    { x: 2, y: 2 },
    { x: 3, y: 2 }
  ],
  status: 'alive',
  unsure: true
};

const focusedGroup: BoardGroup = {
  id: '3,2',
  points: [{ x: 3, y: 2 }],
  status: 'alive',
  unsure: false
};

function svgHtml(container: HTMLElement): string {
  const svg = container.querySelector('svg.board');
  if (!svg) throw new Error('missing board svg');
  return svg.outerHTML;
}

describe('Board', () => {
  it('snapshots stones mode', () => {
    const { container } = render(Board, {
      boardSize: 9,
      stones,
      mode: 'stones',
      size: 1000,
      lowConfidencePoints: [{ x: 2, y: 2 }],
      selectedPoint: { x: 3, y: 2 }
    });
    expect(svgHtml(container)).toMatchSnapshot();
  });

  it('snapshots groups mode', () => {
    const { container } = render(Board, {
      boardSize: 9,
      stones,
      mode: 'groups',
      size: 1000,
      groups: [deadGroup, unsureGroup, focusedGroup],
      focusedGroupId: '3,2'
    });
    expect(svgHtml(container)).toMatchSnapshot();
  });

  it('snapshots score mode', () => {
    const { container } = render(Board, {
      boardSize: 9,
      stones,
      mode: 'score',
      size: 1000,
      groups: [deadGroup],
      territory: {
        black: [
          { x: 0, y: 0 },
          { x: 1, y: 0 }
        ],
        white: [{ x: 8, y: 8 }]
      }
    });
    expect(svgHtml(container)).toMatchSnapshot();
  });

  it('fires point and group taps', async () => {
    const onPointTap = vi.fn();
    const onGroupTap = vi.fn();
    const { container } = render(Board, {
      boardSize: 9,
      stones,
      mode: 'groups',
      size: 1000,
      groups: [unsureGroup],
      onPointTap,
      onGroupTap
    });
    const hit = container.querySelector('[data-hit="2,2"]');
    if (!hit) throw new Error('missing hit target');
    await fireEvent.click(hit);
    expect(onPointTap).toHaveBeenCalledWith(2, 2);
    expect(onGroupTap).toHaveBeenCalledWith('2,2');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test:unit -- src/lib/components/Board.test.ts`

Expected: FAIL (cannot resolve `Board.svelte`).

- [ ] **Step 3: Implement `Board.svelte`**

Create `src/lib/components/Board.svelte` that:

1. Accepts the props listed in the Interfaces block (defaults: `groups = []`, `focusedGroupId = null`, `lowConfidencePoints = []`, `selectedPoint = null`, `territory = { black: [], white: [] }`, `size = DEFAULT_LOGICAL_SIZE`, callbacks optional).
2. Derives `s`, `m`, `d`, `r = stoneRadius(d)`, `hoshi`, maps for dead/unsure/focused point keys from `groups`.
3. Renders one `<svg class="board" viewBox="0 0 {s} {s}" role="img" aria-label="{n} by {n} Go board, {mode} view">`.
4. Paint order: wood `rect` (`rx=6`, class `wood`) → grid lines with `data-line="horizontal"|"vertical"` → hoshi circles (`r=5`, class `hoshi`) → score territory rects (`class="territory territory-black|territory-white"`, side `0.92*d`, `rx = 0.22 * side`) → stones (`class="stone black|white"`, dead opacity via `class:dead` or `opacity="0.38"` when point in a dead group for groups/score) → rings:
   - stones: `.uncertain` solid 2 stroke `r+3`; selected solid 3 stroke `r+4` + halo circle fill `rgba(91,63,168,0.25)`
   - groups: `.unsure-group` dashed 2 stroke `r+3`; focused solid 3 + halo
5. SVG `<defs>` for black/white radial gradients and a soft drop shadow filter; white stones get inset ring circle stroke `#b3a995`.
6. Invisible hit circles: `data-hit="{x},{y}"`, `r={hitRadius(d,n)}`, `fill="transparent"`, `onclick` → `onPointTap?.(x,y)` and if a group contains the point `onGroupTap?.(id)`.
7. CSS: `width: 100%; aspect-ratio: 1; display: block;` wood fill `var(--wood)`; grid stroke `var(--grid)` width 1; check rings stroke `var(--check)`; soft board shadow via CSS `filter` or SVG filter on the wood group.

Keep class names `.uncertain`, `.unsure-group`, `.territory-black`, `.territory-white`, `.stone`, `.black`, `.white` so `BoardEditor` tests that query the container still work after composition.

- [ ] **Step 4: Run tests, write snapshots**

Run: `npm run test:unit -- src/lib/components/Board.test.ts -u`

Expected: PASS; snapshot file created. Re-run without `-u` to confirm PASS.

Manually skim the snapshot for: wood rect, 9+9 lines, hoshi, gradients, mode-specific rings/territory/opacity.

- [ ] **Step 5: Commit**

```bash
git add src/lib/components/Board.svelte src/lib/components/Board.test.ts src/lib/components/__snapshots__/Board.test.ts.snap
git commit -m "$(cat <<'EOF'
Add presentational Board.svelte with mode snapshots.

EOF
)"
```

---

### Task 4: Refactor `BoardEditor` onto `Board`

**Files:**
- Modify: `src/lib/components/BoardEditor.svelte`
- Modify: `src/lib/components/BoardEditor.test.ts` (only if selectors break)
- Test: `src/lib/components/BoardEditor.test.ts`

**Interfaces:**
- Consumes: `Board.svelte`; `groupsFromStatuses`, `parsePointKey`, `territoryLists` from `./board-groups`; geometry `DEFAULT_LOGICAL_SIZE`, `pointToPixel`, `hitRadius`, `cellSize`, `boardMargin` for the a11y overlay
- Produces: same public `BoardEditor` props/behavior as today

- [ ] **Step 1: Run existing editor tests (baseline)**

Run: `npm run test:unit -- src/lib/components/BoardEditor.test.ts`

Expected: PASS on current code before edits (establishes baseline).

- [ ] **Step 2: Rewrite `BoardEditor.svelte` to compose `Board`**

Replace the drawing markup in `src/lib/components/BoardEditor.svelte` with this structure (keep script logic for `activate`, keyboard, labels; add derived adapter fields):

```svelte
<script lang="ts">
  import { tick } from 'svelte';
  import { cycleStone } from '#lib/go/board';
  import type { Board, GroupMark, Point, Stone } from '#lib/go/types';
  import BoardView from './Board.svelte';
  import {
    DEFAULT_LOGICAL_SIZE,
    boardMargin,
    cellSize,
    hitRadius,
    pointToPixel
  } from './board-geometry';
  import { groupsFromStatuses, parsePointKey, territoryLists } from './board-groups';
  import { arrowDelta } from './arrow-delta';
  import { confidenceLabel, intersectionLabel } from './board-label';

  // ...existing props...

  const s = DEFAULT_LOGICAL_SIZE;
  const mode = $derived(
    Object.keys(territory).length > 0 ? 'score' : onToggleChain ? 'groups' : 'stones'
  );
  const groups = $derived(groupsFromStatuses(board, statuses));
  const lowConfidencePoints = $derived(
    uncertain.flatMap((key) => {
      const point = parsePointKey(key);
      return point ? [point] : [];
    })
  );
  const selectedPoint = $derived(mode === 'stones' ? { x: activeX, y: activeY } : null);
  const territoryProp = $derived(territoryLists(territory));
  const d = $derived(cellSize(s, board.size));
  const hitR = $derived(hitRadius(d, board.size));

  function handlePointTap(x: number, y: number) {
    activate({ x, y });
  }

  function handleGroupTap(id: string) {
    if (!onToggleChain) return;
    const point = parsePointKey(id);
    if (point) onToggleChain(point);
  }

  // keep moveFocus / handleKeydown / labelFor / hoverTitle / activate as today,
  // but query the a11y overlay svg (class board-a11y) instead of closest('svg') if needed
</script>

<div class="board-viewport" role="region" aria-label={`${board.size} by ${board.size} Go board`}>
  <BoardView
    boardSize={board.size}
    stones={board.intersections}
    {mode}
    {groups}
    focusedGroupId={null}
    {lowConfidencePoints}
    {selectedPoint}
    territory={territoryProp}
    size={s}
    onPointTap={handlePointTap}
    onGroupTap={handleGroupTap}
  />

  <svg class="board-a11y" viewBox="0 0 {s} {s}" aria-hidden="false">
    {#each board.intersections as row, y (y)}
      {#each row as stone, x (x)}
        {@const { cx, cy } = pointToPixel(x, y, board.size, s)}
        <g
          role="button"
          tabindex={activeX === x && activeY === y ? 0 : -1}
          data-x={x}
          data-y={y}
          aria-label={labelFor(x, y, stone)}
          onfocus={() => setActivePoint({ x, y })}
          onclick={() => activate({ x, y })}
          onkeydown={(event) => handleKeydown(event, { x, y })}
        >
          {#if hoverTitle(x, y)}
            <title>{hoverTitle(x, y)}</title>
          {/if}
          <circle class="tap-target" {cx} {cy} r={hitR} />
        </g>
      {/each}
    {/each}
  </svg>
</div>
```

CSS for stacking (replace old board drawing styles that moved into `Board`):

```css
.board-viewport {
  position: relative;
  width: 100%;
  overflow: hidden;
  border-radius: 6px;
}

.board-viewport :global(svg.board) {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  touch-action: manipulation;
}

.board-a11y {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.board-a11y [role='button'] {
  pointer-events: auto;
  cursor: pointer;
  outline: none;
}

.tap-target {
  fill: transparent;
}

.board-a11y [role='button']:focus .tap-target {
  fill: rgb(255 255 255 / 35%);
  stroke: var(--handle);
  stroke-width: 2;
}
```

Because both `Board` hit circles and the a11y overlay buttons can receive clicks, make `Board` hits `pointer-events: none` when used from the editor **or** omit `onPointTap`/`onGroupTap` from `BoardView` and keep activation only on the overlay (simpler, avoids double-fire). Prefer omitting Board callbacks from the editor and keeping overlay `pointer-events: auto` on buttons — Board remains tappable in its own unit tests.

Update `moveFocus` to use `closest('svg.board-a11y')` (or `closest('.board-viewport')`) when finding the next `[data-x][data-y]`.

Remove obsolete stone/grid CSS from `BoardEditor` that now lives in `Board.svelte`.

- [ ] **Step 3: Run `BoardEditor` tests; fix selectors if needed**

Run: `npm run test:unit -- src/lib/components/BoardEditor.test.ts`

Expected: PASS. If `.uncertain` / `.unsure-group` / `[data-line]` counts fail, ensure `Board.svelte` still emits those classes/attributes (do not weaken the tests).

If focus/click tests fail because overlay and Board fight, confirm overlay buttons are the only `pointer-events: auto` hit targets in the editor.

- [ ] **Step 4: Run full related unit suite**

Run: `npm run test:unit -- src/lib/components/board-geometry.test.ts src/lib/components/board-groups.test.ts src/lib/components/Board.test.ts src/lib/components/BoardEditor.test.ts`

Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/components/BoardEditor.svelte src/lib/components/BoardEditor.test.ts
git commit -m "$(cat <<'EOF'
Refactor BoardEditor to compose shared Board.svelte.

EOF
)"
```

---

### Task 5: Spec coverage smoke check

**Files:**
- None expected (verification only)

**Interfaces:**
- Consumes: all artifacts from Tasks 1–4
- Produces: confirmation that geometry, groups, three mode snapshots, and editor a11y still meet the spec

- [ ] **Step 1: Re-read spec checklist against the tree**

Confirm each item exists:

| Spec item | Evidence |
|-----------|----------|
| `board-geometry` formulas + hoshi | Task 1 tests |
| Structured `BoardGroup` | Task 2 |
| `Board` modes + paint order | Task 3 snapshots |
| Editor adapter + unchanged public API | Task 4 |
| No `+page` / chrome changes | `git diff` shows no `+page.svelte` |

- [ ] **Step 2: Run check + unit tests**

Run:

```bash
npm run test:unit -- src/lib/components/board-geometry.test.ts src/lib/components/board-groups.test.ts src/lib/components/Board.test.ts src/lib/components/BoardEditor.test.ts
npm run check
```

Expected: tests PASS; `svelte-check` / `tsc` clean for touched files.

- [ ] **Step 3: Commit only if Step 2 forced tiny fixes**

If fixes were needed:

```bash
git add -u src/lib/components
git commit -m "$(cat <<'EOF'
Fix Board integration after check and editor tests.

EOF
)"
```

Otherwise no commit.

---

## Self-review (plan vs spec)

| Spec requirement | Task |
|------------------|------|
| Geometry helpers + unit tests | Task 1 |
| Structured groups + adapter helpers | Task 2 |
| `Board.svelte` visuals + three mode snapshots + taps | Task 3 |
| `BoardEditor` composition, mode derivation, a11y overlay | Task 4 |
| No page/chrome scope creep; final verification | Task 5 |
| Score rounded squares supersede soft wash | Task 3 score snapshot |
| `focusedGroupId` null in editor; tested on Board | Tasks 3–4 |

No TBD/placeholder steps remain. Types (`BoardGroup`, geometry signatures) are consistent across tasks.
