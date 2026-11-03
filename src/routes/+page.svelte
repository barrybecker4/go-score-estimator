<script lang="ts">
  import { onMount } from 'svelte';
  import BoardEditor from '#lib/components/BoardEditor.svelte';
  import InstallBanner from '#lib/components/InstallBanner.svelte';
  import PhotoCapture from '#lib/components/PhotoCapture.svelte';
  import ScorePanel from '#lib/components/ScorePanel.svelte';
  import { assessChains } from '#lib/go/assess';
  import { readAmbiguityStrictness, writeAmbiguityStrictness } from '#lib/go/ambiguity-threshold';
  import { createBoard, selectBoardSize } from '#lib/go/board';
  import {
    chainKey,
    classifyChains,
    deadPoints,
    decisionsWithOverrides,
    scoringStatus,
    thresholdsForStrictness,
    toggledStatus
  } from '#lib/go/life-death';
  import { scorePosition } from '#lib/go/scoring';
  import type { Board, BoardSize, GroupMark, GroupStatus, Point, Ruleset } from '#lib/go/types';
  import {
    readConfidenceThreshold,
    writeConfidenceThreshold
  } from '#lib/vision/confidence-threshold';
  import { readOwnership } from '#lib/workers/ownership-client';
  import { recognitionBoard, uncertainPoints, type StoneSample } from '#lib/vision/stones/classify';

  const boardSizes: BoardSize[] = [9, 13, 19];

  type EditorSnapshot = {
    board: Board;
    manual: string[];
    confidence: number[][];
  };

  let chosenSize = $state<BoardSize | null>(null);
  let board = $state(createBoard(9));
  let history = $state<EditorSnapshot[]>([]);
  let manual = $state<string[]>([]);
  let confidence = $state<number[][]>([]);
  let confidenceThreshold = $state(readConfidenceThreshold());
  let ambiguityStrictness = $state(readAmbiguityStrictness());
  type Step = 'capture' | 'align' | 'correct' | 'review' | 'score';

  onMount(() => {
    confidenceThreshold = readConfidenceThreshold();
    ambiguityStrictness = readAmbiguityStrictness();
  });

  const steps: { id: Step; label: string }[] = [
    { id: 'capture', label: 'Photo' },
    { id: 'align', label: 'Align' },
    { id: 'correct', label: 'Stones' },
    { id: 'review', label: 'Groups' },
    { id: 'score', label: 'Score' }
  ];

  let step = $state<Step>('capture');
  let hasPhoto = $state(false);
  let confirmReset = $state(false);
  let resetToken = $state(0);
  let ownership = $state<number[][] | null>(null);
  let overrides = $state<Record<string, GroupStatus>>({});
  let analysisMessage = $state('');
  let analysisController: AbortController | null = null;
  let ruleset = $state<Ruleset>('japanese');
  let komi = $state(6.5);
  let capturedBlack = $state(0);
  let capturedWhite = $state(0);

  const chains = $derived(
    ownership
      ? classifyChains(board, ownership, thresholdsForStrictness(ambiguityStrictness))
      : null
  );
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
  const markingGroups = $derived(ownership !== null && (step === 'review' || step === 'score'));
  const showBoard = $derived(step === 'correct' || step === 'review' || step === 'score');
  const showSize = $derived(step === 'capture' || step === 'align' || step === 'correct');
  const uncertain = $derived(
    uncertainPoints(confidence, new Set(manual), confidenceThreshold).map(
      (point) => `${point.x},${point.y}`
    )
  );
  const confidencePercent = $derived(Math.round(confidenceThreshold * 100));
  const ambiguityPercent = $derived(Math.round(ambiguityStrictness * 100));
  const showThreshold = $derived(step === 'correct' && confidence.length > 0);
  const showAmbiguity = $derived(markingGroups);
  const scoreResult = $derived(
    step === 'score'
      ? scorePosition(board, {
          ruleset,
          komi,
          deadPoints: [...removedStones],
          captured: { black: capturedBlack, white: capturedWhite },
          ownership
        })
      : null
  );
  const territory = $derived.by(() => {
    if (!scoreResult) return {};
    const marks: Record<string, 'black' | 'white'> = {};
    for (const point of scoreResult.blackTerritory) marks[`${point.x},${point.y}`] = 'black';
    for (const point of scoreResult.whiteTerritory) marks[`${point.x},${point.y}`] = 'white';
    return marks;
  });

  function clearGroups() {
    analysisController?.abort();
    analysisController = null;
    ownership = null;
    overrides = {};
    analysisMessage = '';
  }

  function updateBoard(nextBoard: Board) {
    const edited = changedPoints(board, nextBoard);
    history = [...history, { board, manual, confidence }];
    manual = [...new Set([...manual, ...edited])];
    clearGroups();
    board = nextBoard;
  }

  function applyRecognition(recognition: { samples: StoneSample[][]; size: BoardSize }) {
    const sameSize = recognition.size === board.size;
    const source = sameSize ? board : createBoard(recognition.size);
    const nextManual = sameSize ? manual : [];
    const result = recognitionBoard(
      source,
      recognition.samples,
      new Set(nextManual),
      confidenceThreshold
    );
    history = [...history, { board, manual, confidence }];
    board = result.board;
    manual = nextManual;
    confidence = recognition.samples.map((row) => row.map((sample) => sample.confidence));
    clearGroups();
    step = 'correct';
  }

  function setConfidenceThreshold(percent: number) {
    const next = Math.min(1, Math.max(0, percent / 100));
    confidenceThreshold = next;
    writeConfidenceThreshold(next);
  }

  function setAmbiguityStrictness(percent: number) {
    const next = Math.min(1, Math.max(0, percent / 100));
    ambiguityStrictness = next;
    writeAmbiguityStrictness(next);
  }

  function photoChanged(loaded: boolean) {
    hasPhoto = loaded;
    if (loaded && step === 'capture') step = 'align';
  }

  function openReview() {
    step = 'review';
    if (ownership === null) void reviewGroups();
  }

  function goBack() {
    if (step === 'score') step = 'review';
    else if (step === 'review') step = 'correct';
    else if (step === 'correct') step = hasPhoto ? 'align' : 'capture';
    else if (step === 'align') step = 'capture';
    confirmReset = false;
  }

  function requestReset() {
    if (hasPhoto || history.length > 0 || ownership !== null) {
      confirmReset = true;
      return;
    }
    applyReset();
  }

  function applyReset() {
    confirmReset = false;
    chosenSize = null;
    board = createBoard(9);
    history = [];
    manual = [];
    confidence = [];
    clearGroups();
    hasPhoto = false;
    step = 'capture';
    ruleset = 'japanese';
    komi = 6.5;
    capturedBlack = 0;
    capturedWhite = 0;
    resetToken += 1;
  }

  function selectSize(size: BoardSize) {
    if (chosenSize === size) return;
    chosenSize = size;
    board = selectBoardSize(board, size);
    history = [];
    manual = [];
    confidence = [];
    clearGroups();
  }

  function placeStones() {
    if (chosenSize === null) return;
    step = 'correct';
  }

  function undo() {
    const previous = history.at(-1);
    if (!previous) return;

    board = previous.board;
    manual = previous.manual;
    confidence = previous.confidence;
    history = history.slice(0, -1);
    clearGroups();
  }

  async function reviewGroups() {
    analysisController?.abort();
    const controller = new AbortController();
    analysisController = controller;
    const snapshot = board;
    analysisMessage = 'Checking which groups are alive…';

    try {
      const result = await assessChains(snapshot, readOwnership, { signal: controller.signal });
      if (controller.signal.aborted) return;
      ownership = result.ownership;
      overrides = {};
      analysisMessage = 'Group reading finished.';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      if (controller.signal.aborted) return;
      ownership = null;
      analysisMessage = error instanceof Error ? error.message : 'Group reading did not finish.';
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

<InstallBanner />

<main>
  <header>
    <p class="eyebrow">Photo alignment and scoring</p>
    <h1>Go Score Estimator</h1>
    <p class="instructions">
      Photograph a finished board or place the stones yourself. Move back through the steps without
      losing the photo, corners, stone edits, or group choices. Japanese scoring is the default.
    </p>
  </header>

  <ol class="steps" aria-label="Steps">
    {#each steps as item (item.id)}
      <li aria-current={step === item.id ? 'step' : undefined}>{item.label}</li>
    {/each}
  </ol>

  <section class="controls" aria-label="Board controls">
    {#if showSize}
      <fieldset>
        <legend>Board size</legend>
        <div class="size-options">
          {#each boardSizes as size (size)}
            <label>
              <input
                type="radio"
                name="board-size"
                value={size}
                checked={chosenSize === size}
                onchange={() => selectSize(size)}
              />
              <span>{size}×{size}</span>
            </label>
          {/each}
        </div>
      </fieldset>
    {/if}

    <div class="editor-actions">
      {#if step !== 'capture'}
        <button class="undo" type="button" onclick={goBack}>Back</button>
      {/if}
      {#if step === 'capture'}
        <button
          class="undo"
          type="button"
          onclick={placeStones}
          disabled={chosenSize === null}
        >
          Place stones
        </button>
      {/if}
      {#if step === 'align'}
        <button class="undo" type="button" onclick={() => (step = 'correct')}>Edit stones</button>
      {/if}
      {#if step === 'correct'}
        <button class="undo" type="button" onclick={openReview}>Review groups</button>
        <button class="undo" type="button" onclick={undo} disabled={history.length === 0}>
          Undo
        </button>
      {/if}
      {#if step === 'review'}
        <button class="undo" type="button" onclick={() => (step = 'correct')}>Edit stones</button>
        <button class="undo" type="button" onclick={() => (step = 'score')}>See score</button>
      {/if}
      <button class="undo" type="button" onclick={requestReset}>Start over</button>
    </div>
  </section>

  {#if confirmReset}
    <div class="confirm" role="alert">
      <p>Clear the photo, stones, and group choices?</p>
      <div class="editor-actions">
        <button class="undo" type="button" onclick={applyReset}>Clear position</button>
        <button class="undo" type="button" onclick={() => (confirmReset = false)}>Cancel</button>
      </div>
    </div>
  {/if}

  <PhotoCapture
    boardSize={chosenSize ?? board.size}
    enabled={chosenSize !== null}
    view={step === 'capture'
      ? 'capture'
      : step === 'align'
        ? 'align'
        : step === 'correct' && hasPhoto && confidence.length > 0
          ? 'preview'
          : 'closed'}
    {resetToken}
    {confidenceThreshold}
    onRecognize={applyRecognition}
    onPhotoChange={photoChanged}
  />

  {#if analysisMessage && (step === 'review' || step === 'score')}
    <p
      class="review-note"
      class:quiet={analysisMessage === 'Group reading finished.'}
      role="status"
      aria-busy={analysisMessage.startsWith('Checking')}
    >
      {analysisMessage}
    </p>
  {/if}

  {#if markingGroups}
    <p class="review-note">
      Purple dashed rings are groups the reader was unsure about. The score uses the best guess for
      each one. Use the slider to show fewer or more unsure groups — all the way left accepts every
      best guess. Tap any stone in a purple group to flip the whole group between alive and dead.
      Groups counted as dead look faded. Choose Edit stones when you want to change individual
      stones again.
    </p>
  {/if}

  {#if showAmbiguity}
    <div class="threshold">
      <label for="ambiguity-threshold">
        Ambiguity {ambiguityPercent}%
        {#if unsureCount > 0}
          · {unsureCount} unsure
        {:else}
          · accepting best guesses
        {/if}
      </label>
      <input
        id="ambiguity-threshold"
        type="range"
        min="0"
        max="100"
        step="1"
        value={ambiguityPercent}
        oninput={(event) => setAmbiguityStrictness(Number(event.currentTarget.value))}
      />
    </div>
  {/if}

  {#if showThreshold}
    <div class="threshold">
      <label for="confidence-threshold">
        Mark for review below {confidencePercent}%
        {#if uncertain.length > 0}
          · {uncertain.length} marked
        {/if}
      </label>
      <input
        id="confidence-threshold"
        type="range"
        min="0"
        max="100"
        step="1"
        value={confidencePercent}
        oninput={(event) => setConfidenceThreshold(Number(event.currentTarget.value))}
      />
    </div>
  {/if}

  {#if showBoard && uncertain.length > 0}
    <p class="review-note">
      Orange rings are intersections the reader was unsure about. Tap one to set black, white, or
      empty. Hover a stone to see how confident the read was.
    </p>
  {/if}

  {#if showBoard}
    <BoardEditor
      {board}
      {uncertain}
      {confidence}
      {statuses}
      territory={step === 'score' ? territory : {}}
      onchange={updateBoard}
      onToggleChain={step === 'review' || step === 'score' ? toggleGroup : undefined}
    />
  {/if}

  <ScorePanel
    {board}
    deadPoints={removedStones}
    result={scoreResult}
    bind:ruleset
    bind:komi
    bind:capturedBlack
    bind:capturedWhite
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
  :global(input),
  :global(label) {
    font: inherit;
    touch-action: manipulation;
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
  .review-note,
  .confirm p {
    max-width: 34rem;
    margin: 0.65rem 0 0;
    color: #5f5547;
    line-height: 1.5;
  }

  .threshold {
    display: grid;
    gap: 0.35rem;
    max-width: 34rem;
    margin: 0.65rem 0 0;
  }

  .threshold label {
    color: #5f5547;
    font-size: 0.9rem;
    font-weight: 650;
    line-height: 1.4;
  }

  .threshold input[type='range'] {
    width: 100%;
    margin: 0;
    accent-color: #5a3514;
  }

  .steps {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin: 0 0 1rem;
    padding: 0;
    list-style: none;
  }

  .steps li {
    padding: 0.2rem 0.55rem;
    border-radius: 999px;
    color: #5f5547;
    font-size: 0.8rem;
    font-weight: 700;
  }

  .steps li[aria-current='step'] {
    background: #5a3514;
    color: #fff;
  }

  .confirm {
    margin-bottom: 1rem;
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

  .quiet {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  @media (prefers-reduced-motion: reduce) {
    :global(*) {
      scroll-behavior: auto !important;
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }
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
