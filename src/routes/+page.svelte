<script lang="ts">
  import BoardEditor from '#lib/components/BoardEditor.svelte';
  import PhotoCapture from '#lib/components/PhotoCapture.svelte';
  import ScorePanel from '#lib/components/ScorePanel.svelte';
  import { createBoard, selectBoardSize } from '#lib/go/board';
  import type { Board, BoardSize } from '#lib/go/types';

  const boardSizes: BoardSize[] = [9, 13, 19];

  let board = $state(createBoard(9));
  let history = $state<Board[]>([]);

  function updateBoard(nextBoard: Board) {
    history = [...history, board];
    board = nextBoard;
  }

  function selectSize(size: BoardSize) {
    const nextBoard = selectBoardSize(board, size);
    if (nextBoard === board) return;

    board = nextBoard;
    history = [];
  }

  function undo() {
    const previous = history.at(-1);
    if (!previous) return;

    board = previous;
    history = history.slice(0, -1);
  }
</script>

<svelte:head>
  <title>Go Score Estimator</title>
  <meta
    name="description"
    content="Photograph a Go board, correct the position, and show the score."
  />
</svelte:head>

<main>
  <header>
    <p class="eyebrow">Photo alignment and scoring</p>
    <h1>Go Score Estimator</h1>
    <p class="instructions">
      Tap an intersection to cycle through black, white, and empty. Show the score for the position
      in the editor.
    </p>
  </header>

  <PhotoCapture boardSize={board.size} />

  <section class="controls" aria-label="Board controls">
    <fieldset>
      <legend>Board size</legend>
      <div class="size-options">
        {#each boardSizes as size (size)}
          <label>
            <input
              type="radio"
              name="board-size"
              value={size}
              checked={board.size === size}
              onchange={() => selectSize(size)}
            />
            <span>{size}×{size}</span>
          </label>
        {/each}
      </div>
    </fieldset>

    <button class="undo" type="button" onclick={undo} disabled={history.length === 0}>
      Undo
    </button>
  </section>

  <BoardEditor {board} onchange={updateBoard} />
  <ScorePanel {board} />
</main>

<style>
  :global(*) {
    box-sizing: border-box;
  }

  :global(html) {
    background: #f5f0e6;
    color: #241c12;
    font-family:
      Inter,
      ui-sans-serif,
      system-ui,
      -apple-system,
      BlinkMacSystemFont,
      'Segoe UI',
      sans-serif;
  }

  :global(body) {
    min-width: 20rem;
    margin: 0;
  }

  :global(button),
  :global(input) {
    font: inherit;
  }

  main {
    width: min(100%, 42rem);
    min-width: 0;
    min-height: 100dvh;
    margin: 0 auto;
    padding: 1.25rem 1rem 2rem;
  }

  header {
    margin-bottom: 1.25rem;
  }

  .eyebrow {
    margin: 0 0 0.25rem;
    color: #74511f;
    font-size: 0.8rem;
    font-weight: 750;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  h1 {
    margin: 0;
    font-size: clamp(1.75rem, 8vw, 2.5rem);
    line-height: 1.05;
  }

  .instructions {
    max-width: 34rem;
    margin: 0.65rem 0 0;
    color: #5f5547;
    line-height: 1.5;
  }

  .controls {
    display: flex;
    align-items: end;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1rem;
  }

  fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    margin-bottom: 0.35rem;
    font-size: 0.875rem;
    font-weight: 700;
  }

  .size-options {
    display: flex;
    gap: 0.35rem;
  }

  label {
    position: relative;
  }

  label input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }

  label span,
  .undo {
    display: grid;
    min-width: 3.25rem;
    min-height: 2.75rem;
    place-items: center;
    border: 1px solid #8c7656;
    border-radius: 0.5rem;
    background: #fffdf8;
    color: #241c12;
    font-weight: 700;
  }

  label input:checked + span {
    border-color: #5a3514;
    background: #5a3514;
    color: #fff;
  }

  label input:focus-visible + span,
  .undo:focus-visible {
    outline: 3px solid #1872c9;
    outline-offset: 2px;
  }

  .undo {
    padding: 0 1rem;
    cursor: pointer;
  }

  .undo:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  @media (max-width: 24rem) {
    .controls {
      align-items: stretch;
      flex-direction: column;
    }

    .undo {
      align-self: start;
    }
  }
</style>
