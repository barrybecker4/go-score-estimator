<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { BoardSize } from '#lib/go/types';
  import BottomBar from './BottomBar.svelte';
  import HeaderMenu from './HeaderMenu.svelte';
  import Stepper from './Stepper.svelte';
  import { previousStep, stepName, type StepId } from './steps';

  let {
    boardSize = null,
    currentStep,
    completedSteps = [],
    onNavigate,
    onBack,
    backStep = null,
    onStartOver,
    onSaveCorners,
    showSaveCorners = false,
    saveCornersDisabled = false,
    confirmReset = false,
    onConfirmReset,
    onCancelReset,
    primaryLabel = null,
    primaryDisabled = false,
    primaryBusy = false,
    onPrimary,
    showPrimaryArrow = true,
    showBottomBar = true,
    children
  }: {
    boardSize?: BoardSize | null;
    currentStep: StepId;
    completedSteps?: readonly StepId[];
    onNavigate: (step: StepId) => void;
    onBack?: () => void;
    backStep?: StepId | null;
    onStartOver: () => void;
    onSaveCorners: () => void;
    showSaveCorners?: boolean;
    saveCornersDisabled?: boolean;
    confirmReset?: boolean;
    onConfirmReset?: () => void;
    onCancelReset?: () => void;
    primaryLabel?: string | null;
    primaryDisabled?: boolean;
    primaryBusy?: boolean;
    onPrimary?: () => void;
    showPrimaryArrow?: boolean;
    showBottomBar?: boolean;
    children: Snippet;
  } = $props();

  const backTarget = $derived(backStep ?? previousStep(currentStep));
  const backLabel = $derived(backTarget ? `Back to ${stepName(backTarget)}` : 'Back');

  function handleBack() {
    if (onBack) {
      onBack();
      return;
    }
    if (backTarget) onNavigate(backTarget);
  }
</script>

<div class="shell">
  <div class="panel">
    <header class="top">
      <h1>Go Score Estimator</h1>
      <div class="top-actions">
        {#if boardSize !== null}
          <span class="size-chip">{boardSize}×{boardSize}</span>
        {/if}
        <HeaderMenu {showSaveCorners} {saveCornersDisabled} {onStartOver} {onSaveCorners} />
      </div>
    </header>

    <div class="stepper-wrap">
      <Stepper current={currentStep} completed={completedSteps} {onNavigate} />
    </div>

    {#if confirmReset}
      <div class="confirm" role="alert">
        <p>Clear the photo, stones, and group choices?</p>
        <div class="confirm-actions">
          <button type="button" onclick={() => onConfirmReset?.()}>Clear position</button>
          <button type="button" onclick={() => onCancelReset?.()}>Cancel</button>
        </div>
      </div>
    {/if}

    <div class="content">
      {@render children()}
    </div>

    {#if showBottomBar && backTarget}
      <div class="bottom">
        <BottomBar
          {backLabel}
          onBack={handleBack}
          {primaryLabel}
          {primaryDisabled}
          {primaryBusy}
          {onPrimary}
          showArrow={showPrimaryArrow}
        />
      </div>
    {/if}
  </div>
</div>

<style>
  .shell {
    width: min(100%, 42rem);
    min-width: 0;
    min-height: 100dvh;
    margin: 0 auto;
  }

  .panel {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
  }

  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    min-height: var(--touch-min);
    padding: 0.75rem 1rem 0.35rem;
  }

  h1 {
    margin: 0;
    font-size: 17px;
    font-weight: 800;
    line-height: 1.2;
  }

  .top-actions {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .size-chip {
    padding: 5px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-chip);
    background: var(--surface);
    color: var(--ink);
    font-size: 13px;
    font-weight: 700;
    line-height: 1.2;
  }

  .stepper-wrap {
    padding: 0.35rem 1rem 0.75rem;
  }

  .content {
    flex: 1 1 auto;
    padding: 0 1rem 1.25rem;
  }

  .bottom {
    position: sticky;
    bottom: 0;
    z-index: 10;
  }

  .confirm {
    margin: 0 1rem 0.75rem;
    padding: 0.85rem 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-card);
    background: var(--surface);
  }

  .confirm p {
    margin: 0;
    color: var(--ink-2);
    line-height: 1.45;
  }

  .confirm-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.75rem;
  }

  .confirm-actions button {
    min-height: var(--touch-min);
    padding: 0 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-button);
    background: var(--surface);
    color: var(--ink);
    font-weight: 700;
    cursor: pointer;
  }

  .confirm-actions button:focus-visible {
    outline: 3px solid var(--handle);
    outline-offset: 2px;
  }

  @media (min-width: 900px) {
    .shell {
      width: min(100%, 64rem);
    }

    .bottom {
      position: static;
    }
  }
</style>
