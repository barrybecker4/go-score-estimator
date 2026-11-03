<script lang="ts">
  import { tick } from 'svelte';
  import { cycleStone } from '#lib/go/board';
  import type { Board, GroupMark, Point, Stone } from '#lib/go/types';
  import { arrowDelta } from './arrow-delta';
  import { confidenceLabel, intersectionLabel } from './board-label';

  let {
    board,
    uncertain = [],
    confidence = [],
    statuses = {},
    territory = {},
    onchange = () => {},
    onToggleChain
  }: {
    readonly board: Board;
    uncertain?: readonly string[];
    confidence?: readonly (readonly number[])[];
    statuses?: Readonly<Record<string, GroupMark>>;
    territory?: Readonly<Record<string, 'black' | 'white'>>;
    onchange?: (board: Board) => void;
    onToggleChain?: (point: Point) => void;
  } = $props();

  const padding = 5;
  const boardSpan = 90;
  let activeX = $state(0);
  let activeY = $state(0);

  $effect(() => {
    activeX = Math.min(activeX, board.size - 1);
    activeY = Math.min(activeY, board.size - 1);
  });

  const coordinate = (index: number) => padding + (index * boardSpan) / (board.size - 1);
  const uncertainKeys = $derived(new Set(uncertain));
  const showingTerritory = $derived(Object.keys(territory).length > 0);
  const spacing = $derived(boardSpan / (board.size - 1));
  const washSize = $derived(spacing * 0.75);
  const confidenceAt = (x: number, y: number) => confidence[y]?.[x];
  const territoryAt = (x: number, y: number) => territory[`${x},${y}`];
  const isDeadish = (x: number, y: number) => {
    const status = statuses[`${x},${y}`];
    return status === 'dead' || status === 'unsure-dead';
  };
  const labelFor = (x: number, y: number, stone: Stone) =>
    intersectionLabel(x, y, stone, {
      review: uncertainKeys.has(`${x},${y}`),
      status: statuses[`${x},${y}`],
      confidence: confidenceAt(x, y),
      territory: territoryAt(x, y)
    });
  const hoverTitle = (x: number, y: number) => {
    const value = confidenceAt(x, y);
    if (value === undefined) return '';
    return confidenceLabel(value, uncertainKeys.has(`${x},${y}`));
  };

  function activate(point: Point) {
    if (onToggleChain) {
      if (board.intersections[point.y][point.x]) onToggleChain(point);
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
    const boardElement = currentTarget instanceof Element ? currentTarget.closest('svg') : null;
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
  <svg
    class="board"
    viewBox="0 0 100 100"
    role="group"
    aria-label={`${board.size} by ${board.size} editable board`}
  >
    <rect x="0" y="0" width="100" height="100" class="wood" />

    {#each Array.from({ length: board.size }, (_, index) => index) as index (index)}
      <line
        data-line="horizontal"
        x1={padding}
        y1={coordinate(index)}
        x2={padding + boardSpan}
        y2={coordinate(index)}
      />
      <line
        data-line="vertical"
        x1={coordinate(index)}
        y1={padding}
        x2={coordinate(index)}
        y2={padding + boardSpan}
      />
    {/each}

    {#each board.intersections as row, y (y)}
      {#each row as stone, x (x)}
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
          <circle
            class="tap-target"
            cx={coordinate(x)}
            cy={coordinate(y)}
            r={board.size === 9 ? 5.6 : 45 / (board.size - 1)}
          />
          {#if territoryAt(x, y)}
            <rect
              class="territory"
              class:territory-black={territoryAt(x, y) === 'black'}
              class:territory-white={territoryAt(x, y) === 'white'}
              x={coordinate(x) - washSize / 2}
              y={coordinate(y) - washSize / 2}
              width={washSize}
              height={washSize}
              rx={washSize * 0.15}
            />
          {/if}
          {#if stone}
            <circle
              class:black={stone === 'black'}
              class:white={stone === 'white'}
              class:dead={statuses[`${x},${y}`] === 'dead' && !showingTerritory}
              class:guessed-dead={isDeadish(x, y)}
              class:score-dead={showingTerritory && isDeadish(x, y)}
              class="stone"
              cx={coordinate(x)}
              cy={coordinate(y)}
              r={Math.min(4.6, 40 / (board.size - 1))}
            />
          {/if}
          {#if !showingTerritory && (statuses[`${x},${y}`] === 'unsure-alive' || statuses[`${x},${y}`] === 'unsure-dead' || statuses[`${x},${y}`] === 'ambiguous')}
            <circle
              class="unsure-group"
              cx={coordinate(x)}
              cy={coordinate(y)}
              r={Math.min(5.2, 46 / (board.size - 1))}
            />
          {/if}
          {#if uncertainKeys.has(`${x},${y}`)}
            <circle
              class="uncertain"
              cx={coordinate(x)}
              cy={coordinate(y)}
              r={Math.min(5.2, 46 / (board.size - 1))}
            />
          {/if}
        </g>
      {/each}
    {/each}
  </svg>
</div>

<style>
  .board-viewport {
    width: 100%;
    overflow: hidden;
    border-radius: var(--radius-card);
    background: var(--wood);
    box-shadow: 0 0.2rem 0.8rem rgb(49 31 12 / 20%);
  }

  .board {
    display: block;
    width: 100%;
    min-width: 0;
    aspect-ratio: 1;
    touch-action: manipulation;
  }

  .wood {
    fill: var(--wood);
  }

  line {
    stroke: var(--grid);
    stroke-width: 0.35;
  }

  [role='button'] {
    cursor: pointer;
    outline: none;
  }

  [role='button']:focus .tap-target {
    fill: rgb(255 255 255 / 35%);
    stroke: var(--handle);
    stroke-width: 0.8;
  }

  .tap-target {
    fill: transparent;
  }

  .uncertain {
    fill: none;
    pointer-events: none;
    stroke: var(--check);
    stroke-width: 0.7;
  }

  .stone {
    pointer-events: none;
    stroke-width: 0.45;
  }

  .black {
    fill: #151515;
    stroke: #000;
  }

  .white {
    fill: #fafafa;
    stroke: var(--grid);
  }

  .dead {
    stroke: var(--check);
    stroke-width: 0.9;
    stroke-dasharray: 1.1 0.7;
  }

  .guessed-dead,
  .score-dead {
    opacity: 0.55;
  }

  .territory {
    pointer-events: none;
  }

  .territory-black {
    fill: rgb(20 20 20 / 30%);
  }

  .territory-white {
    fill: rgb(255 255 255 / 35%);
  }

  .unsure-group {
    fill: none;
    pointer-events: none;
    stroke: var(--check);
    stroke-width: 0.85;
    stroke-dasharray: 1.5 0.8;
  }
</style>
