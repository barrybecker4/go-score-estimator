<script lang="ts">
  import BoardEditor from '#lib/components/BoardEditor.svelte';
  import PhotoCapture from '#lib/components/PhotoCapture.svelte';
  import ScorePanel from '#lib/components/ScorePanel.svelte';
  import { assessChains } from '#lib/go/assess';
  import { createBoard, selectBoardSize } from '#lib/go/board';
  import {
    chainKey,
    deadPoints,
    decisionsWithOverrides,
    scoringStatus,
    toggledStatus,
    type ChainDecision
  } from '#lib/go/life-death';
  import type { Board, BoardSize, GroupMark, GroupStatus, Point } from '#lib/go/types';
  import { readOwnership } from '#lib/workers/ownership-client';
  import { recognitionBoard, type StoneSample } from '#lib/vision/classify';

  const boardSizes: BoardSize[] = [9, 13, 19];

  type EditorSnapshot = {
    board: Board;
    manual: string[];
    uncertain: string[];
  };

  let board = $state(createBoard(9));
  let history = $state<EditorSnapshot[]>([]);
  let manual = $state<string[]>([]);
  let uncertain = $state<string[]>([]);
  let chains = $state<ChainDecision[] | null>(null);
  let overrides = $state<Record<string, GroupStatus>>({});
  let reviewing = $state(false);
  let analysisMessage = $state('');
  let analysisController: AbortController | null = null;

  const decisions = $derived(chains ? decisionsWithOverrides(chains, overrides) : []);
  const unsureCount = $derived(decisions.filter((chain) => chain.status === 'ambiguous').length);
  const removedStones = $derived(deadPoints(decisions));
  const statuses = $derived.by(() => {
    const marks: Record<string, GroupMark> = {};
    for (const chain of decisions) {
      const mark: GroupMark = chain.status === 'ambiguous' ? `unsure-${chain.guess}` : chain.status;
      for (const point of chain.points) marks[`${point.x},${point.y}`] = mark;
    }
    return marks;
  });

  function clearGroups() {
    analysisController?.abort();
    analysisController = null;
    chains = null;
    overrides = {};
    reviewing = false;
    analysisMessage = '';
  }

  function updateBoard(nextBoard: Board) {
    const edited = changedPoints(board, nextBoard);
    history = [...history, { board, manual, uncertain }];
    manual = [...new Set([...manual, ...edited])];
    uncertain = uncertain.filter((key) => !edited.includes(key));
    clearGroups();
    board = nextBoard;
  }

  function applyRecognition(recognition: { samples: StoneSample[][]; size: BoardSize }) {
    const sameSize = recognition.size === board.size;
    const source = sameSize ? board : createBoard(recognition.size);
    const result = recognitionBoard(
      source,
      recognition.samples,
      sameSize ? new Set(manual) : new Set()
    );
    history = [...history, { board, manual, uncertain }];
    board = result.board;
    manual = sameSize ? manual : [];
    uncertain = result.uncertain.map((point) => `${point.x},${point.y}`);
    clearGroups();
  }

  function selectSize(size: BoardSize) {
    const nextBoard = selectBoardSize(board, size);
    if (nextBoard === board) return;

    board = nextBoard;
    history = [];
    manual = [];
    uncertain = [];
    clearGroups();
  }

  function undo() {
    const previous = history.at(-1);
    if (!previous) return;

    board = previous.board;
    manual = previous.manual;
    uncertain = previous.uncertain;
    history = history.slice(0, -1);
    clearGroups();
  }

  async function reviewGroups() {
    analysisController?.abort();
    const controller = new AbortController();
    analysisController = controller;
    const snapshot = board;
    reviewing = true;
    analysisMessage = 'Checking which groups are alive…';

    try {
      const result = await assessChains(snapshot, readOwnership, { signal: controller.signal });
      if (controller.signal.aborted) return;
      chains = result.chains;
      overrides = {};
      analysisMessage = result.fallback
        ? 'Group reading did not finish, so groups are counted as alive. Tap a group on the board to mark it dead.'
        : '';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      if (controller.signal.aborted) return;
      chains = null;
      analysisMessage =
        'Group reading did not finish, so groups are counted as alive. Tap a group on the board to mark it dead.';
    }
  }

  function toggleGroup(point: Point) {
    const chain = decisions.find((candidate) =>
      candidate.points.some((stone) => stone.x === point.x && stone.y === point.y)
    );
    if (!chain) return;
    const key = chainKey(chain.points);
    overrides = { ...overrides, [key]: toggledStatus(scoringStatus(chain)) };
  }

  function changedPoints(before: Board, after: Board): string[] {
    const keys: string[] = [];
    for (let y = 0; y < before.size; y += 1) {
      for (let x = 0; x < before.size; x += 1) {
        if (before.intersections[y][x] !== after.intersections[y][x]) keys.push(`${x},${y}`);
      }
    }
    return keys;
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
      Choose a board photo and straighten it. The size is read from the grid lines. Orange rings
      mark uncertain intersections, not stones. Tap a point to correct it. Review groups marks the
      obvious dead stones and makes a best guess for the rest, then show the score.
    </p>
  </header>

  <PhotoCapture boardSize={board.size} onRecognize={applyRecognition} />
  <ScorePanel {board} deadPoints={removedStones} />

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

    <div class="editor-actions">
      <button class="undo" type="button" onclick={reviewGroups}>Review groups</button>
      {#if reviewing}
        <button class="undo" type="button" onclick={() => (reviewing = false)}>Edit stones</button>
      {/if}
      <button class="undo" type="button" onclick={undo} disabled={history.length === 0}>
        Undo
      </button>
    </div>
  </section>

  {#if analysisMessage}
    <p class="review-note" role="status">{analysisMessage}</p>
  {/if}

  {#if reviewing && chains && unsureCount > 0}
    <p class="review-note">
      Purple dashed rings are groups the reader was unsure about. The score uses the best guess for
      each one. Tap any stone in a purple group to flip the whole group between alive and dead.
      Groups counted as dead look faded. Choose Edit stones when you want to change individual
      stones again.
    </p>
  {/if}

  {#if uncertain.length > 0}
    <p class="review-note">
      Orange rings are intersections the reader was unsure about. Tap one to set black, white, or
      empty.
    </p>
  {/if}

  <BoardEditor
    {board}
    {uncertain}
    {statuses}
    onchange={updateBoard}
    onToggleChain={reviewing && chains ? toggleGroup : undefined}
  />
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

  .instructions,
  .review-note {
    max-width: 34rem;
    margin: 0.65rem 0 0;
    color: #5f5547;
    line-height: 1.5;
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    justify-content: space-between;
    gap: 0.75rem;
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

  .editor-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    width: 100%;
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
