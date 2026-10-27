<script lang="ts">
  import { cycleStone } from '#lib/go/board';
  import type { Board, Point, Stone } from '#lib/go/types';

  let {
    board = $bindable(),
    onchange = () => {}
  }: { board: Board; onchange?: (board: Board) => void } = $props();

  const padding = 5;
  const boardSpan = 90;

  const coordinate = (index: number) => padding + (index * boardSpan) / (board.size - 1);
  const labelFor = (x: number, y: number, stone: Stone) =>
    `Row ${y + 1}, column ${x + 1}: ${stone ?? 'empty'}`;

  function activate(point: Point) {
    board = cycleStone(board, point);
    onchange(board);
  }

  function handleKeydown(event: KeyboardEvent, point: Point) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      activate(point);
    }
  }
</script>

<div class="board-viewport" aria-label={`${board.size} by ${board.size} Go board`}>
  <svg
    class:size-9={board.size === 9}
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
          tabindex="0"
          aria-label={labelFor(x, y, stone)}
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
