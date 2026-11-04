<script lang="ts">
  let {
    backLabel,
    onBack,
    primaryLabel = null,
    primaryDisabled = false,
    primaryBusy = false,
    onPrimary,
    showArrow = true,
    showDownloadIcon = false
  }: {
    backLabel: string;
    onBack: () => void;
    primaryLabel?: string | null;
    primaryDisabled?: boolean;
    primaryBusy?: boolean;
    onPrimary?: () => void;
    showArrow?: boolean;
    showDownloadIcon?: boolean;
  } = $props();

  const shownLabel = $derived(primaryBusy ? 'Reading…' : primaryLabel);
</script>

<div class="bar">
  <button type="button" class="back" aria-label={backLabel} onclick={onBack}>
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
      <path
        d="M13.5 5.5 8 11l5.5 5.5"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </button>

  {#if primaryLabel}
    <button
      type="button"
      class="primary"
      disabled={primaryDisabled || primaryBusy}
      aria-busy={primaryBusy}
      onclick={() => onPrimary?.()}
    >
      <span>{shownLabel}</span>
      {#if showDownloadIcon && !primaryBusy}
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path
            d="M9 3.5v8M5.5 8.5 9 12l3.5-3.5M4 14.5h10"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      {:else if showArrow && !primaryBusy}
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path
            d="M6.5 4.5 12 9l-5.5 4.5"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      {/if}
    </button>
  {/if}
</div>

<style>
  .bar {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 16px 20px;
    border-top: 1px solid var(--line-soft);
    background: var(--surface);
  }

  .back {
    display: grid;
    width: 52px;
    height: 52px;
    flex: 0 0 auto;
    place-items: center;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius-button);
    background: var(--surface);
    color: var(--ink);
    cursor: pointer;
  }

  .primary {
    display: inline-flex;
    flex: 1 1 auto;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    min-width: 0;
    height: 52px;
    padding: 0 1rem;
    border: 0;
    border-radius: var(--radius-button);
    background: var(--primary);
    color: var(--surface);
    font-size: 17px;
    font-weight: 700;
    cursor: pointer;
  }

  .primary:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  .back:focus-visible,
  .primary:focus-visible {
    outline: 3px solid var(--handle);
    outline-offset: 2px;
  }
</style>
