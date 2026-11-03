<script lang="ts">
  import { onMount } from 'svelte';
  import AppShell from '#lib/components/AppShell.svelte';
  import BoardEditor from '#lib/components/BoardEditor.svelte';
  import CaptureStep from '#lib/components/CaptureStep.svelte';
  import InstallBanner from '#lib/components/InstallBanner.svelte';
  import PhotoCapture from '#lib/components/PhotoCapture.svelte';
  import ScorePanel from '#lib/components/ScorePanel.svelte';
  import { isReadStonesDisabled } from '#lib/components/align-action';
  import { isDevToolsEnabled, previousStep, type StepId } from '#lib/components/steps';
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

  type EditorSnapshot = {
    board: Board;
    manual: string[];
    confidence: number[][];
  };

  type PhotoCaptureApi = {
    openFile: (file: File) => Promise<void>;
    clearPhoto: () => void;
    readStones: () => Promise<void>;
    saveCorners: () => void;
  };

  let chosenSize = $state<BoardSize>(19);
  let board = $state(createBoard(19));
  let history = $state<EditorSnapshot[]>([]);
  let manual = $state<string[]>([]);
  let confidence = $state<number[][]>([]);
  let confidenceThreshold = $state(readConfidenceThreshold());
  let ambiguityStrictness = $state(readAmbiguityStrictness());
  let step = $state<StepId>('capture');
  let completedSteps = $state<StepId[]>([]);
  let hasPhoto = $state(false);
  let photoPreviewUrl = $state('');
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
  let photoCapture = $state<PhotoCaptureApi | null>(null);
  let showDevTools = $state(false);
  let alignBusy = $state(false);

  onMount(() => {
    confidenceThreshold = readConfidenceThreshold();
    ambiguityStrictness = readAmbiguityStrictness();
    showDevTools = isDevToolsEnabled(window.location.search);
  });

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

  const showBottomBar = $derived(step !== 'capture');
  const backStep = $derived.by((): StepId | null => {
    if (step === 'correct' && !hasPhoto) return 'capture';
    return previousStep(step);
  });
  const primaryLabel = $derived.by(() => {
    if (step === 'align') return confidence.length > 0 ? 'Re-read stones' : 'Read stones';
    if (step === 'correct') return 'Review groups';
    if (step === 'review') return 'See score';
    return null;
  });
  const primaryDisabled = $derived(
    step === 'align' ? isReadStonesDisabled({ busy: alignBusy, photoReady: hasPhoto }) : false
  );

  function markCompleted(...ids: StepId[]) {
    completedSteps = [...new Set([...completedSteps, ...ids])];
  }

  function dropCompleted(...ids: StepId[]) {
    const remove = new Set(ids);
    completedSteps = completedSteps.filter((id) => !remove.has(id));
  }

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
    dropCompleted('review', 'score');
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
    markCompleted('capture', 'align');
    dropCompleted('correct', 'review', 'score');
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

  function photoChanged(loaded: boolean, previewUrl = '') {
    hasPhoto = loaded;
    photoPreviewUrl = loaded ? previewUrl : '';
    if (loaded && step === 'capture') {
      markCompleted('capture');
      step = 'align';
    }
  }

  function handleCaptureFile(file: File) {
    void photoCapture?.openFile(file);
  }

  function cornersEdited() {
    if (confidence.length === 0 && ownership === null) return;
    dropCompleted('correct', 'review', 'score');
  }

  async function runReadStones() {
    if (!photoCapture) return;
    alignBusy = true;
    try {
      await photoCapture.readStones();
    } finally {
      alignBusy = false;
    }
  }

  function openReview() {
    markCompleted('correct');
    step = 'review';
    if (ownership === null) void reviewGroups();
  }

  function openScore() {
    markCompleted('review', 'score');
    step = 'score';
  }

  function goBack() {
    if (backStep) step = backStep;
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
    board = createBoard(chosenSize);
    history = [];
    manual = [];
    confidence = [];
    completedSteps = [];
    clearGroups();
    hasPhoto = false;
    photoPreviewUrl = '';
    step = 'capture';
    ruleset = 'japanese';
    komi = 6.5;
    capturedBlack = 0;
    capturedWhite = 0;
    resetToken += 1;
  }

  function selectSize(size: BoardSize) {
    if (chosenSize === size) return;
    const hadPhoto = hasPhoto;
    chosenSize = size;
    board = selectBoardSize(board, size);
    history = [];
    manual = [];
    confidence = [];
    clearGroups();
    dropCompleted('align', 'correct', 'review', 'score');
    if (hadPhoto) dropCompleted('capture');
    resetToken += 1;
    hasPhoto = false;
    photoPreviewUrl = '';
  }

  function placeStones() {
    markCompleted('capture');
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
    dropCompleted('review', 'score');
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

  function handlePrimary() {
    if (step === 'align') void runReadStones();
    else if (step === 'correct') openReview();
    else if (step === 'review') openScore();
  }

  function handleSaveCorners() {
    photoCapture?.saveCorners();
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

<AppShell
  boardSize={chosenSize}
  currentStep={step}
  {completedSteps}
  onNavigate={(next) => {
    if (next === step) return;
    if (!completedSteps.includes(next)) return;
    step = next;
    confirmReset = false;
  }}
  onBack={goBack}
  {backStep}
  onStartOver={requestReset}
  onSaveCorners={handleSaveCorners}
  showSaveCorners={showDevTools}
  {confirmReset}
  onConfirmReset={applyReset}
  onCancelReset={() => (confirmReset = false)}
  {primaryLabel}
  {primaryDisabled}
  primaryBusy={alignBusy}
  onPrimary={handlePrimary}
  {showBottomBar}
>
  {#if step === 'capture'}
    <CaptureStep
      boardSize={chosenSize}
      {hasPhoto}
      previewUrl={photoPreviewUrl}
      onSelectSize={selectSize}
      onFile={handleCaptureFile}
      onPlaceByHand={placeStones}
    />
  {/if}

  <PhotoCapture
    bind:this={photoCapture}
    boardSize={chosenSize}
    enabled={true}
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
    onCornersChange={cornersEdited}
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
      Groups counted as dead look faded.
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

  {#if showBoard && step === 'correct' && uncertain.length > 0}
    <p class="review-note">
      Orange rings are intersections the reader was unsure about. Tap one to set black, white, or
      empty. Hover a stone to see how confident the read was.
    </p>
  {/if}

  {#if step === 'correct'}
    <div class="stone-actions">
      <button type="button" onclick={undo} disabled={history.length === 0}>Undo</button>
    </div>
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
</AppShell>

<style>
  .review-note {
    margin: 0.65rem 0 0;
    color: var(--muted);
    line-height: 1.5;
  }

  .stone-actions button {
    min-width: 3.25rem;
    min-height: var(--touch-min);
    padding: 0 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-button);
    background: var(--surface);
    color: var(--ink);
    font-weight: 700;
    cursor: pointer;
  }

  .stone-actions button:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  .stone-actions button:focus-visible {
    outline: 3px solid var(--handle);
    outline-offset: 2px;
  }

  .threshold {
    display: grid;
    gap: 0.35rem;
    max-width: 34rem;
    margin: 0.65rem 0 0;
  }

  .threshold label {
    color: var(--muted);
    font-size: 0.9rem;
    font-weight: 650;
    line-height: 1.4;
  }

  .threshold input[type='range'] {
    width: 100%;
    margin: 0;
    accent-color: var(--primary);
  }

  .stone-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin: 0.75rem 0;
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
</style>
