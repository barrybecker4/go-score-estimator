<script lang="ts">
  import { tick } from 'svelte';
  import { cycleStone } from '#lib/go/board';
  import type { Board, Point, Stone } from '#lib/go/types';

  let { board, onchange = () => {} }: { readonly board: Board; onchange?: (board: Board) => void } =
    $props();

  const padding = 5;
  const boardSpan = 90;
  let activeX = $state(0);
  let activeY = $state(0);

  $effect(() => {
    activeX = Math.min(activeX, board.size - 1);
    activeY = Math.min(activeY, board.size - 1);
  });

  const coordinate = (index: number) => padding + (index * boardSpan) / (board.size - 1);
  const labelFor = (x: number, y: number, stone: Stone) =>
    `Row ${y + 1}, column ${x + 1}: ${stone ?? 'empty'}`;

  function activate(point: Point) {
    onchange(cycleStone(board, point));
  }

  function setActivePoint(point: Point) {
    activeX = point.x;
    activeY = point.y;
  }

  async function moveFocus(event: KeyboardEvent, point: Point) {
    const movement: Partial<Record<string, Point>> = {
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 }
    };
    const delta = movement[event.key];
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

<!-- svelte-ignore a11y_no_noninteractive_tabindex (a scrollable region must be keyboard reachable) -->
<div
  class="board-viewport"
  role="region"
  tabindex="0"
  aria-label={`Scrollable ${board.size} by ${board.size} Go board`}
>
  <svg
    class:size-9={board.size === 9}
    class:size-13={board.size === 13}
    class:size-19={board.size === 19}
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
          <circle
            class="tap-target"
            cx={coordinate(x)}
            cy={coordinate(y)}
            r={board.size === 9 ? 5.6 : 45 / (board.size - 1)}
          />
          {#if stone}
            <circle
              class:black={stone === 'black'}
              class:white={stone === 'white'}
              class="stone"
              cx={coordinate(x)}
              cy={coordinate(y)}
              r={Math.min(4.6, 40 / (board.size - 1))}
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
    overflow-x: auto;
    overscroll-behavior-inline: contain;
    border-radius: 0.5rem;
    background: #d8a653;
    box-shadow: 0 0.2rem 0.8rem rgb(49 31 12 / 20%);
  }

  .board {
    display: block;
    width: 100%;
    min-width: 0;
    aspect-ratio: 1;
    touch-action: manipulation;
  }

  .board.size-9 {
    min-width: 420px;
  }

  .board.size-13 {
    min-width: 580px;
  }

  .board.size-19 {
    min-width: 760px;
  }

  .wood {
    fill: #d8a653;
  }

  line {
    stroke: #382a17;
    stroke-width: 0.35;
  }

  [role='button'] {
    cursor: pointer;
    outline: none;
  }

  [role='button']:focus .tap-target {
    fill: rgb(255 255 255 / 35%);
    stroke: #005fcc;
    stroke-width: 0.8;
  }

  .tap-target {
    fill: transparent;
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
    stroke: #555;
  }
</style>
