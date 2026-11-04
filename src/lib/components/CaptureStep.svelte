<script lang="ts">
  import type { BoardSize } from '#lib/go/types';

  let {
    boardSize,
    hasPhoto = false,
    previewUrl = '',
    onSelectSize,
    onFile,
    onPlaceByHand
  }: {
    boardSize: BoardSize | null;
    hasPhoto?: boolean;
    previewUrl?: string;
    onSelectSize: (size: BoardSize) => void;
    onFile: (file: File) => void;
    onPlaceByHand: () => void;
  } = $props();

  const sizes: { size: BoardSize; label: string }[] = [
    { size: 9, label: 'Small' },
    { size: 13, label: 'Medium' },
    { size: 19, label: 'Full board' }
  ];

  const photoEnabled = $derived(boardSize !== null);

  let takeInput: HTMLInputElement | undefined = $state();
  let libraryInput: HTMLInputElement | undefined = $state();
  let replaceInput: HTMLInputElement | undefined = $state();

  function pickFile(event: Event) {
    const input = event.currentTarget;
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !photoEnabled) return;
    onFile(file);
  }

  function openTake() {
    if (!photoEnabled) return;
    takeInput?.click();
  }

  function openLibrary() {
    if (!photoEnabled) return;
    libraryInput?.click();
  }

  function openReplace() {
    if (!photoEnabled) return;
    replaceInput?.click();
  }
</script>

<section class="capture" aria-label="Board photo setup">
  <div class="title-block">
    <h2>Score a finished game</h2>
    <p>
      Photograph the board and Go Score reads the stones. Japanese scoring is the default.
    </p>
  </div>

  <div class="section">
    <p class="label" id="board-size-label">Board size</p>
    <div class="size-grid" role="radiogroup" aria-labelledby="board-size-label">
      {#each sizes as option (option.size)}
        <button
          type="button"
          class="size-card"
          class:selected={boardSize === option.size}
          role="radio"
          aria-checked={boardSize === option.size}
          aria-label={`${option.size}×${option.size} ${option.label}`}
          onclick={() => onSelectSize(option.size)}
        >
          <span class="size-text">{option.size}×{option.size}</span>
          <span class="size-desc">{option.label}</span>
        </button>
      {/each}
    </div>
  </div>

  <div class="section">
    <p class="label" id="board-photo-label">Board photo</p>

    {#if hasPhoto}
      <div class="replace-row">
        {#if previewUrl}
          <img class="thumb" src={previewUrl} alt="" />
        {/if}
        <button type="button" class="replace" onclick={openReplace}>Replace photo</button>
      </div>
      <input
        bind:this={replaceInput}
        class="file-hidden"
        type="file"
        accept="image/*"
        onchange={pickFile}
      />
    {:else}
      <div class="photo-actions">
        <button
          type="button"
          class="photo-btn primary"
          aria-disabled={!photoEnabled ? 'true' : undefined}
          onclick={openTake}
        >
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
            <path
              d="M4.5 7.5h2.1l1.2-2h6.4l1.2 2H17.5A1.5 1.5 0 0 1 19 9v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 3 17V9a1.5 1.5 0 0 1 1.5-1.5Z"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linejoin="round"
            />
            <circle cx="11" cy="13" r="3.2" fill="none" stroke="currentColor" stroke-width="1.6" />
          </svg>
          Take photo
        </button>
        <button
          type="button"
          class="photo-btn outline"
          aria-disabled={!photoEnabled ? 'true' : undefined}
          onclick={openLibrary}
        >
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
            <rect
              x="3.5"
              y="4.5"
              width="15"
              height="13"
              rx="2"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
            />
            <circle cx="8" cy="9" r="1.4" fill="currentColor" />
            <path
              d="m5.5 15.5 3.2-3.2 2.3 2.3 3-3.5 3.5 4.4"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          Choose from library
        </button>
      </div>
      <input
        bind:this={takeInput}
        class="file-hidden"
        type="file"
        accept="image/*"
        capture="environment"
        onchange={pickFile}
      />
      <input
        bind:this={libraryInput}
        class="file-hidden"
        type="file"
        accept="image/*"
        onchange={pickFile}
      />
    {/if}

    <p class="caption">
      Shoot straight down with all four corners in frame. The photo stays on this device.
    </p>
  </div>

  <div class="hand-wrap">
    <button
      type="button"
      class="hand"
      aria-disabled={!photoEnabled ? 'true' : undefined}
      onclick={() => {
        if (!photoEnabled) return;
        onPlaceByHand();
      }}
    >
      Place stones by hand instead
    </button>
  </div>
</section>

<style>
  .capture {
    display: flex;
    flex-direction: column;
    gap: 28px;
    padding: 24px 0 16px;
  }

  .title-block {
    display: grid;
    gap: 0.45rem;
  }

  h2 {
    margin: 0;
    color: var(--ink);
    font-size: 30px;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.15;
  }

  .title-block p {
    margin: 0;
    color: var(--ink-2);
    font-size: 15px;
    line-height: 1.45;
  }

  .section {
    display: grid;
    gap: 10px;
  }

  .label {
    margin: 0;
    color: var(--ink);
    font-size: 14px;
    font-weight: 700;
  }

  .size-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }

  .size-card {
    display: grid;
    gap: 0.15rem;
    min-height: 72px;
    padding: 12px;
    border: 1.5px solid var(--line);
    border-radius: 14px;
    background: var(--surface);
    color: var(--ink);
    text-align: left;
    cursor: pointer;
  }

  .size-card.selected {
    background: var(--primary);
    color: var(--surface);
  }

  .size-text {
    font-size: 20px;
    font-weight: 800;
    line-height: 1.2;
  }

  .size-desc {
    color: var(--muted);
    font-size: 12px;
    font-weight: 500;
    line-height: 1.3;
  }

  .size-card.selected .size-desc {
    color: var(--on-primary-muted);
  }

  .photo-actions {
    display: grid;
    gap: 10px;
  }

  .photo-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.55rem;
    width: 100%;
    min-height: 56px;
    padding: 0 1rem;
    border-radius: 14px;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
  }

  .photo-btn.primary {
    border: 0;
    background: var(--primary);
    color: var(--surface);
  }

  .photo-btn.outline {
    border: 1.5px solid var(--primary);
    background: transparent;
    color: var(--primary);
  }

  .photo-btn[aria-disabled='true'] {
    cursor: not-allowed;
    opacity: 0.45;
  }

  .replace-row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .thumb {
    width: 56px;
    height: 56px;
    object-fit: cover;
    border: 1.5px solid var(--line);
    border-radius: 10px;
    background: var(--surface);
  }

  .replace {
    min-height: var(--touch-min);
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--primary);
    font-size: 15px;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }

  .caption {
    margin: 0;
    color: var(--muted);
    font-size: 13px;
    line-height: 1.4;
  }

  .hand-wrap {
    display: flex;
    justify-content: center;
    margin-top: auto;
  }

  .hand {
    min-height: 48px;
    padding: 0 0.5rem;
    border: 0;
    background: transparent;
    color: var(--primary);
    font-size: 15px;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }

  .hand[aria-disabled='true'] {
    cursor: not-allowed;
    opacity: 0.45;
  }

  .file-hidden {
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

  .size-card:focus-visible,
  .photo-btn:focus-visible,
  .replace:focus-visible,
  .hand:focus-visible {
    outline: 3px solid var(--handle);
    outline-offset: 2px;
  }
</style>
