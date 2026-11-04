<script lang="ts">
  import type { BoardSize, Point, Stone } from '#lib/go/types';
  import type { BoardGroup } from './board-groups';
  import {
    DEFAULT_LOGICAL_SIZE,
    boardMargin,
    cellSize,
    hitRadius,
    hoshiPoints,
    photoOverlayRect,
    pointToPixel,
    stoneRadius
  } from './board-geometry';

  type Mode = 'stones' | 'groups' | 'score';

  type Props = {
    boardSize: BoardSize;
    stones: Stone[][];
    mode: Mode;
    groups?: BoardGroup[];
    focusedGroupId?: string | null;
    lowConfidencePoints?: Point[];
    selectedPoint?: Point | null;
    territory?: { black: Point[]; white: Point[] };
    size?: number;
    photoUrl?: string | null;
    photoOpacity?: number;
    showStones?: boolean;
    onPointTap?: (x: number, y: number) => void;
    onGroupTap?: (id: string) => void;
  };

  let {
    boardSize,
    stones,
    mode,
    groups = [],
    focusedGroupId = null,
    lowConfidencePoints = [],
    selectedPoint = null,
    territory = { black: [], white: [] },
    size = DEFAULT_LOGICAL_SIZE,
    photoUrl = null,
    photoOpacity = 0.5,
    showStones = true,
    onPointTap,
    onGroupTap
  }: Props = $props();

  const key = (x: number, y: number) => `${x},${y}`;

  const s = $derived(size);
  const m = $derived(boardMargin(s));
  const d = $derived(cellSize(s, boardSize));
  const r = $derived(stoneRadius(d));
  const hit = $derived(hitRadius(d, boardSize));
  const hoshi = $derived(hoshiPoints(boardSize));
  const indices = $derived(Array.from({ length: boardSize }, (_, i) => i));
  const lineEnd = $derived(m + (boardSize - 1) * d);
  const territorySide = $derived(0.92 * d);
  const photoRect = $derived(photoOverlayRect(boardSize, s));

  const groupByPoint = $derived.by(() => {
    const map: Record<string, BoardGroup> = {};
    for (const group of groups) {
      for (const p of group.points) map[key(p.x, p.y)] = group;
    }
    return map;
  });

  const placed = $derived.by(() => {
    const out: { x: number; y: number; color: 'black' | 'white' }[] = [];
    for (let y = 0; y < boardSize; y += 1) {
      for (let x = 0; x < boardSize; x += 1) {
        const color = stones[y]?.[x];
        if (color) out.push({ x, y, color });
      }
    }
    return out;
  });

  const showGroupMarks = $derived(mode === 'groups' || mode === 'score');

  function isDead(x: number, y: number): boolean {
    return showGroupMarks && groupByPoint[key(x, y)]?.status === 'dead';
  }

  const rings = $derived.by(() => {
    type Ring = { x: number; y: number; kind: 'uncertain' | 'selected' | 'unsure' | 'focused' };
    const out: Ring[] = [];
    if (mode === 'stones') {
      for (const p of lowConfidencePoints) out.push({ ...p, kind: 'uncertain' });
      if (selectedPoint) out.push({ ...selectedPoint, kind: 'selected' });
    }
    if (mode === 'stones' || mode === 'groups') {
      for (const group of groups) {
        const focused = mode === 'groups' && group.id === focusedGroupId;
        if (!focused && !group.unsure) continue;
        for (const p of group.points) {
          if (stones[p.y]?.[p.x]) out.push({ ...p, kind: focused ? 'focused' : 'unsure' });
        }
      }
    }
    return out;
  });

  function tap(x: number, y: number) {
    onPointTap?.(x, y);
    const group = groupByPoint[key(x, y)];
    if (group) onGroupTap?.(group.id);
  }
</script>

<svg
  class="board"
  viewBox="0 0 {s} {s}"
  role="img"
  aria-label="{boardSize} by {boardSize} Go board, {mode} view"
>
  <defs>
    <radialGradient id="board-stone-black" cx="35%" cy="30%" r="75%">
      <stop offset="0%" stop-color="var(--stone-black-hi)" />
      <stop offset="100%" stop-color="var(--stone-black-lo)" />
    </radialGradient>
    <radialGradient id="board-stone-white" cx="35%" cy="30%" r="75%">
      <stop offset="0%" stop-color="var(--stone-white)" />
      <stop offset="100%" stop-color="var(--stone-white-lo)" />
    </radialGradient>
    <filter id="board-stone-shadow" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow
        dx="0"
        dy="1.5"
        stdDeviation="1.5"
        flood-color="var(--shadow-flood)"
        flood-opacity="0.35"
      />
    </filter>
    <filter id="board-wood-shadow" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow
        dx="0"
        dy="2"
        stdDeviation="2"
        flood-color="var(--shadow-flood)"
        flood-opacity="0.3"
      />
    </filter>
    <filter id="board-halo-blur" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="3" />
    </filter>
  </defs>

  <rect class="wood" x="0" y="0" width={s} height={s} rx="6" filter="url(#board-wood-shadow)" />

  {#if photoUrl}
    <!--
      Vision samples n equal cells across the warped image. Size the photo so
      those cell centers land on pointToPixel intersections (half-cell inset).
    -->
    <image
      class="board-photo"
      href={photoUrl}
      x={photoRect.x}
      y={photoRect.y}
      width={photoRect.width}
      height={photoRect.height}
      opacity={photoOpacity}
      preserveAspectRatio="xMidYMid meet"
    />
  {/if}

  {#each indices as i (i)}
    <line class="grid" data-line="horizontal" x1={m} x2={lineEnd} y1={m + i * d} y2={m + i * d} />
    <line class="grid" data-line="vertical" x1={m + i * d} x2={m + i * d} y1={m} y2={lineEnd} />
  {/each}

  {#each hoshi as p (key(p.x, p.y))}
    {@const c = pointToPixel(p.x, p.y, boardSize, s)}
    <circle class="hoshi" cx={c.cx} cy={c.cy} r="5" />
  {/each}

  {#if mode === 'score'}
    {#each territory.black as p (key(p.x, p.y))}
      {@const c = pointToPixel(p.x, p.y, boardSize, s)}
      <rect
        class="territory territory-black"
        x={c.cx - territorySide / 2}
        y={c.cy - territorySide / 2}
        width={territorySide}
        height={territorySide}
        rx={0.22 * territorySide}
      />
    {/each}
    {#each territory.white as p (key(p.x, p.y))}
      {@const c = pointToPixel(p.x, p.y, boardSize, s)}
      <rect
        class="territory territory-white"
        x={c.cx - territorySide / 2}
        y={c.cy - territorySide / 2}
        width={territorySide}
        height={territorySide}
        rx={0.22 * territorySide}
      />
    {/each}
  {/if}

  {#if showStones}
    {#each placed as p (key(p.x, p.y))}
      {@const c = pointToPixel(p.x, p.y, boardSize, s)}
      <g class="stone-group" class:dead={isDead(p.x, p.y)} opacity={isDead(p.x, p.y) ? 0.38 : 1}>
        <circle
          class="stone {p.color}"
          cx={c.cx}
          cy={c.cy}
          {r}
          fill="url(#board-stone-{p.color})"
          filter="url(#board-stone-shadow)"
        />
        {#if p.color === 'white'}
          <circle class="stone-ring" cx={c.cx} cy={c.cy} r={r - 1} />
        {/if}
      </g>
    {/each}
  {/if}

  {#each rings as ring (`${ring.kind}:${key(ring.x, ring.y)}`)}
    {@const c = pointToPixel(ring.x, ring.y, boardSize, s)}
    {#if ring.kind === 'selected' || ring.kind === 'focused'}
      <circle
        class="halo"
        cx={c.cx}
        cy={c.cy}
        r={r + 4}
        fill="var(--check-halo)"
        filter="url(#board-halo-blur)"
      />
      <circle
        class="ring {ring.kind === 'selected' ? 'selected' : 'focused'}"
        cx={c.cx}
        cy={c.cy}
        r={r + 4}
        stroke-width="3"
      />
    {:else if ring.kind === 'uncertain'}
      <circle class="ring uncertain" cx={c.cx} cy={c.cy} r={r + 3} stroke-width="2" />
    {:else}
      <circle
        class="ring unsure-group"
        cx={c.cx}
        cy={c.cy}
        r={r + 3}
        stroke-width="2"
        stroke-dasharray="6 4"
      />
    {/if}
  {/each}

  {#each indices as y (y)}
    {#each indices as x (x)}
      {@const c = pointToPixel(x, y, boardSize, s)}
      <circle
        class="hit"
        data-hit={key(x, y)}
        cx={c.cx}
        cy={c.cy}
        r={hit}
        fill="transparent"
        role="presentation"
        onclick={() => tap(x, y)}
      />
    {/each}
  {/each}
</svg>

<style>
  .board {
    width: 100%;
    aspect-ratio: 1;
    display: block;
  }

  .wood {
    fill: var(--wood);
  }

  .grid {
    stroke: var(--grid);
    stroke-width: 1;
  }

  .hoshi {
    fill: var(--grid);
  }

  .territory-black {
    fill: var(--territory-black);
  }

  .territory-white {
    fill: var(--territory-white);
  }

  .stone-ring {
    fill: none;
    stroke: var(--stone-ring);
    stroke-width: 1;
    pointer-events: none;
  }

  .ring {
    fill: none;
    stroke: var(--check);
    pointer-events: none;
  }

  .halo {
    pointer-events: none;
  }

  .hit {
    cursor: pointer;
  }
</style>
