<script lang="ts">
  import { tick } from 'svelte';
  import { cycleStone } from '#lib/go/board';
  import type { Board, GroupMark, Point, Stone } from '#lib/go/types';
  import BoardView from './Board.svelte';
  import { DEFAULT_LOGICAL_SIZE, cellSize, hitRadius, pointToPixel } from './board-geometry';
  import { groupsFromStatuses, parsePointKey } from './board-groups';
  import { arrowDelta } from './arrow-delta';
  import { confidenceLabel, intersectionLabel } from './board-label';
  import { applyStoneTool, type StoneTool } from './stone-tool';

  let {
    board,
    uncertain = [],
    confidence = [],
    statuses = {},
    tool = undefined,
    selectedPoint: selectedPointProp = undefined,
    photoUrl = null,
    photoOpacity = 0.5,
    showStones = true,
    onchange = () => {}
  }: {
    readonly board: Board;
    uncertain?: readonly string[];
    confidence?: readonly (readonly number[])[];
    statuses?: Readonly<Record<string, GroupMark>>;
    tool?: StoneTool;
    selectedPoint?: Point | null;
    photoUrl?: string | null;
    photoOpacity?: number;
    showStones?: boolean;
    onchange?: (board: Board) => void;
  } = $props();

  const s = DEFAULT_LOGICAL_SIZE;
  let activeX = $state(0);
  let activeY = $state(0);

  $effect(() => {
    activeX = Math.min(activeX, board.size - 1);
    activeY = Math.min(activeY, board.size - 1);
  });

  const uncertainKeys = $derived(new Set(uncertain));
  const groups = $derived(groupsFromStatuses(board, statuses));
  const lowConfidencePoints = $derived(
    uncertain.flatMap((key) => {
      const point = parsePointKey(key);
      return point ? [point] : [];
    })
  );
  const selectedPoint = $derived.by(() => {
    if (selectedPointProp !== undefined) return selectedPointProp;
    return { x: activeX, y: activeY };
  });
  const hitR = $derived(hitRadius(cellSize(s, board.size), board.size));
  const confidenceAt = (x: number, y: number) => confidence[y]?.[x];
  const labelFor = (x: number, y: number, stone: Stone) =>
    intersectionLabel(x, y, stone, {
      review: uncertainKeys.has(`${x},${y}`),
      status: statuses[`${x},${y}`],
      confidence: confidenceAt(x, y)
    });
  const hoverTitle = (x: number, y: number) => {
    const value = confidenceAt(x, y);
    if (value === undefined) return '';
    return confidenceLabel(value, uncertainKeys.has(`${x},${y}`));
  };

  function activate(point: Point) {
    if (tool) {
      const next = applyStoneTool(board, point, tool);
      if (next) onchange(next);
      return;
    }
    onchange(cycleStone(board, point));
  }

  function setActivePoint(point: Point) {
    activeX = point.x;
    activeY = point.y;
  }

  async function moveFocus(event: KeyboardEvent, point: Point) {
    const delta = arrowDelta(event.key);
    if (!delta) return false;

    event.preventDefault();
    const currentTarget = event.currentTarget;
    const boardElement =
      currentTarget instanceof Element ? currentTarget.closest('svg.board-a11y') : null;
    const next = {
      x: Math.max(0, Math.min(board.size - 1, point.x + delta.x)),
      y: Math.max(0, Math.min(board.size - 1, point.y + delta.y))
    };
    setActivePoint(next);
    await tick();
    boardElement?.querySelector<SVGGElement>(`[data-x="${next.x}"][data-y="${next.y}"]`)?.focus();
    return true;
  }

  async function handleKeydown(event: KeyboardEvent, point: Point) {
    if (await moveFocus(event, point)) return;

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      activate(point);
    }
  }
</script>

<div class="board-viewport" role="region" aria-label={`${board.size} by ${board.size} Go board`}>
  <BoardView
    boardSize={board.size}
    stones={board.intersections}
    mode="stones"
    {groups}
    {lowConfidencePoints}
    {selectedPoint}
    size={s}
    {photoUrl}
    {photoOpacity}
    {showStones}
  />

  <svg class="board-a11y" viewBox="0 0 {s} {s}" role="group" aria-label="{board.size} by {board.size} editable board">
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

<style>
  .board-viewport {
    position: relative;
    width: 100%;
    overflow: hidden;
    border-radius: var(--radius-card);
    box-shadow: 0 0.2rem 0.8rem color-mix(in srgb, var(--ink) 20%, transparent);
  }

  .board-viewport :global(svg.board) {
    display: block;
    width: 100%;
    min-width: 0;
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
    fill: var(--focus-wash);
    stroke: var(--handle);
    stroke-width: 6;
  }
</style>
