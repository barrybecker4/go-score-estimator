<script lang="ts">
  let {
    showSaveCorners = false,
    saveCornersDisabled = false,
    onStartOver,
    onSaveCorners
  }: {
    showSaveCorners?: boolean;
    saveCornersDisabled?: boolean;
    onStartOver: () => void;
    onSaveCorners: () => void;
  } = $props();

  let open = $state(false);

  function toggle() {
    open = !open;
  }

  function close() {
    open = false;
  }

  function startOver() {
    close();
    onStartOver();
  }

  function saveCorners() {
    if (saveCornersDisabled) return;
    close();
    onSaveCorners();
  }
</script>

<div class="menu">
  <button
    type="button"
    class="more"
    aria-label="More options"
    aria-haspopup="menu"
    aria-expanded={open}
    onclick={toggle}
  >
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="4" r="1.6" fill="currentColor" />
      <circle cx="10" cy="10" r="1.6" fill="currentColor" />
      <circle cx="10" cy="16" r="1.6" fill="currentColor" />
    </svg>
  </button>

  {#if open}
    <div class="backdrop" role="presentation" onclick={close}></div>
    <div class="panel" role="menu" aria-label="More options">
      <button type="button" role="menuitem" onclick={startOver}>Start over</button>
      {#if showSaveCorners}
        <button type="button" role="menuitem" disabled={saveCornersDisabled} onclick={saveCorners}>
          Save corners
        </button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .menu {
    position: relative;
  }

  .more {
    display: grid;
    width: var(--touch-min);
    height: var(--touch-min);
    place-items: center;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius-button);
    background: var(--surface);
    color: var(--ink);
    cursor: pointer;
  }

  .more:focus-visible,
  .panel button:focus-visible {
    outline: 3px solid var(--handle);
    outline-offset: 2px;
  }

  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 20;
  }

  .panel {
    position: absolute;
    top: calc(100% + 4px);
    right: 0;
    z-index: 21;
    display: grid;
    min-width: 10rem;
    padding: 0.35rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-card);
    background: var(--surface);
    box-shadow: 0 8px 24px color-mix(in srgb, var(--ink) 12%, transparent);
  }

  .panel button {
    min-height: var(--touch-min);
    padding: 0 0.85rem;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: var(--ink);
    font-size: 0.95rem;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }

  .panel button:hover:not(:disabled) {
    background: var(--track);
  }

  .panel button:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }
</style>
