<script lang="ts">
  import type { Board, GroupMark, Point } from '#lib/go/types';
  import BoardEditor from './BoardEditor.svelte';
  import { parsePointKey } from './board-groups';
  import type { StoneTool } from './stone-tool';

  type BoardViewMode = 'stones' | 'over' | 'photo';

  let {
    board,
    uncertain = [],
    confidence = [],
    statuses = {},
    confidencePercent = 72,
    showThreshold = false,
    photoUrl = '',
    canUndo = false,
    canRedo = false,
    onToolEdit,
    onUndo,
    onRedo,
    onThresholdPercent
  }: {
    readonly board: Board;
    uncertain?: readonly string[];
    confidence?: readonly (readonly number[])[];
    statuses?: Readonly<Record<string, GroupMark>>;
    confidencePercent?: number;
    showThreshold?: boolean;
    photoUrl?: string;
    canUndo?: boolean;
    canRedo?: boolean;
    onToolEdit: (board: Board) => void;
    onUndo: () => void;
    onRedo: () => void;
    onThresholdPercent?: (percent: number) => void;
  } = $props();

  let tool = $state<StoneTool>('black');
  let view = $state<BoardViewMode>('stones');
  let advancedOpen = $state(false);
  let checkIndex = $state(0);

  const checkPoints = $derived.by(() => {
    const points: Point[] = [];
    for (const key of uncertain) {
      const point = parsePointKey(key);
      if (point) points.push(point);
    }
    points.sort((a, b) => a.y - b.y || a.x - b.x);
    return points;
  });

  const checkCount = $derived(checkPoints.length);

  $effect(() => {
    if (checkCount === 0) {
      checkIndex = 0;
      return;
    }
    if (checkIndex >= checkCount) checkIndex = checkCount - 1;
  });

  $effect(() => {
    if (!photoUrl && view !== 'stones') view = 'stones';
  });

  const selectedPoint = $derived(checkCount > 0 ? checkPoints[checkIndex]! : null);
  const photoOpacity = $derived(view === 'photo' ? 1 : 0.5);
  const showStones = $derived(view !== 'photo');
  const boardPhotoUrl = $derived(view === 'stones' ? null : photoUrl || null);

  function selectTool(next: StoneTool) {
    tool = next;
  }

  function selectView(next: BoardViewMode) {
    if (next !== 'stones' && !photoUrl) return;
    view = next;
  }

  function previousCheck() {
    if (checkCount === 0) return;
    checkIndex = (checkIndex - 1 + checkCount) % checkCount;
  }

  function nextCheck() {
    if (checkCount === 0) return;
    checkIndex = (checkIndex + 1) % checkCount;
  }
</script>

<section class="stones" aria-label="Stone reading">
  <div class="tool-row">
    <div class="tool-track" role="radiogroup" aria-label="Stone tool">
      <button
        type="button"
        class="tool-seg"
        class:selected={tool === 'black'}
        role="radio"
        aria-checked={tool === 'black'}
        aria-label="Black"
        onclick={() => selectTool('black')}
      >
        <span class="stone-dot black" aria-hidden="true"></span>
      </button>
      <button
        type="button"
        class="tool-seg"
        class:selected={tool === 'white'}
        role="radio"
        aria-checked={tool === 'white'}
        aria-label="White"
        onclick={() => selectTool('white')}
      >
        <span class="stone-dot white" aria-hidden="true"></span>
      </button>
      <button
        type="button"
        class="tool-seg"
        class:selected={tool === 'erase'}
        role="radio"
        aria-checked={tool === 'erase'}
        aria-label="Erase"
        onclick={() => selectTool('erase')}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path
            d="M5 5l8 8M13 5l-8 8"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          />
        </svg>
      </button>
    </div>

    <button
      type="button"
      class="icon-btn tall"
      aria-label="Undo"
      disabled={!canUndo}
      onclick={() => onUndo()}
    >
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <path
          d="M7 6H4.5A6.5 6.5 0 1 1 4.6 14"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
        />
        <path
          d="M7.5 3.5 5 6l2.5 2.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>
    <button
      type="button"
      class="icon-btn tall"
      aria-label="Redo"
      disabled={!canRedo}
      onclick={() => onRedo()}
    >
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <path
          d="M13 6h2.5A6.5 6.5 0 1 0 15.4 14"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
        />
        <path
          d="M12.5 3.5 15 6l-2.5 2.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>
  </div>

  {#if checkCount > 0}
    <div class="status-row">
      <div class="status-label">
        <span class="check-ring" aria-hidden="true"></span>
        <span>{checkCount} {checkCount === 1 ? 'point' : 'points'} to check</span>
      </div>
      <div class="status-nav">
        <button
          type="button"
          class="icon-btn"
          aria-label="Previous point to check"
          onclick={previousCheck}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path
              d="M4.5 11.5 9 7l4.5 4.5"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
        <button
          type="button"
          class="icon-btn"
          aria-label="Next point to check"
          onclick={nextCheck}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path
              d="M4.5 6.5 9 11l4.5-4.5"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
      </div>
    </div>
  {/if}

  <div class="board-wrap">
    <BoardEditor
      {board}
      {uncertain}
      {confidence}
      {statuses}
      {tool}
      selectedPoint={selectedPoint}
      photoUrl={boardPhotoUrl}
      {photoOpacity}
      {showStones}
      onchange={onToolEdit}
    />
  </div>

  <div class="view-track" role="radiogroup" aria-label="Board view">
    <button
      type="button"
      class="view-seg"
      class:selected={view === 'stones'}
      role="radio"
      aria-checked={view === 'stones'}
      onclick={() => selectView('stones')}
    >
      Stones only
    </button>
    <button
      type="button"
      class="view-seg"
      class:selected={view === 'over'}
      role="radio"
      aria-checked={view === 'over'}
      aria-disabled={!photoUrl ? 'true' : undefined}
      disabled={!photoUrl}
      onclick={() => selectView('over')}
    >
      Over photo
    </button>
    <button
      type="button"
      class="view-seg"
      class:selected={view === 'photo'}
      role="radio"
      aria-checked={view === 'photo'}
      aria-disabled={!photoUrl ? 'true' : undefined}
      disabled={!photoUrl}
      onclick={() => selectView('photo')}
    >
      Photo only
    </button>
  </div>

  {#if showThreshold}
    <div class="advanced">
      <button
        type="button"
        class="advanced-toggle"
        aria-expanded={advancedOpen}
        onclick={() => (advancedOpen = !advancedOpen)}
      >
        <span>Advanced · flag reads below {confidencePercent}% confidence</span>
        <svg
          class="chevron"
          class:open={advancedOpen}
          width="18"
          height="18"
          viewBox="0 0 18 18"
          aria-hidden="true"
        >
          <path
            d="M4.5 6.5 9 11l4.5-4.5"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </button>
      {#if advancedOpen}
        <div class="threshold">
          <label for="confidence-threshold">Mark for review below {confidencePercent}%</label>
          <input
            id="confidence-threshold"
            type="range"
            min="0"
            max="100"
            step="1"
            value={confidencePercent}
            oninput={(event) => onThresholdPercent?.(Number(event.currentTarget.value))}
          />
        </div>
      {/if}
    </div>
  {/if}
</section>

<style>
  .stones {
    display: grid;
    gap: 10px;
  }

  .tool-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 48px 48px;
    gap: 10px;
    align-items: stretch;
  }

  .tool-track,
  .view-track {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    min-height: 48px;
    padding: 4px;
    border: 1px solid var(--line);
    border-radius: var(--radius-track);
    background: var(--track);
  }

  .tool-seg,
  .view-seg {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 40px;
    border: 0;
    border-radius: var(--radius-segment);
    background: transparent;
    color: var(--ink);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
  }

  .tool-seg.selected,
  .view-seg.selected {
    background: var(--surface);
    box-shadow: 0 1px 2px color-mix(in srgb, var(--ink) 12%, transparent);
  }

  .view-seg:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  .stone-dot {
    width: 18px;
    height: 18px;
    border-radius: 50%;
  }

  .stone-dot.black {
    background: var(--stone-black);
  }

  .stone-dot.white {
    background: var(--stone-white);
    border: 1px solid var(--stone-ring);
  }

  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 1.5px solid var(--line);
    border-radius: 12px;
    background: var(--surface);
    color: var(--ink);
    cursor: pointer;
  }

  .icon-btn.tall {
    width: 48px;
    height: 54px;
  }

  .icon-btn:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  .icon-btn:focus-visible,
  .tool-seg:focus-visible,
  .view-seg:focus-visible,
  .advanced-toggle:focus-visible {
    outline: 3px solid var(--handle);
    outline-offset: 2px;
  }

  .status-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 44px;
  }

  .status-label {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--ink);
    font-size: 14px;
    font-weight: 700;
  }

  .check-ring {
    width: 14px;
    height: 14px;
    border: 2px solid var(--check);
    border-radius: 50%;
  }

  .status-nav {
    display: flex;
    gap: 8px;
  }

  .board-wrap {
    width: 100%;
    min-width: 0;
  }

  .advanced {
    border-top: 1px solid var(--line-soft);
  }

  .advanced-toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--ink-2);
    font-size: 14px;
    font-weight: 650;
    text-align: left;
    cursor: pointer;
  }

  .chevron {
    flex: 0 0 auto;
    transition: transform 0.15s ease;
  }

  .chevron.open {
    transform: rotate(180deg);
  }

  .threshold {
    display: grid;
    gap: 0.35rem;
    padding-bottom: 0.35rem;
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
</style>
