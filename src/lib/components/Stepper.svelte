<script lang="ts">
  import { STEPS, type StepId } from './steps';

  let {
    current,
    completed = [],
    onNavigate
  }: {
    current: StepId;
    completed?: readonly StepId[];
    onNavigate: (step: StepId) => void;
  } = $props();

  const completedSet = $derived(new Set(completed));

  function stateFor(id: StepId): 'done' | 'current' | 'todo' {
    if (id === current) return 'current';
    if (completedSet.has(id)) return 'done';
    return 'todo';
  }

  function activate(id: StepId) {
    if (stateFor(id) !== 'done') return;
    onNavigate(id);
  }
</script>

<nav class="stepper" aria-label="Steps">
  {#each STEPS as step (step.id)}
    {@const state = stateFor(step.id)}
    <button
      type="button"
      class="step"
      class:done={state === 'done'}
      class:current={state === 'current'}
      class:todo={state === 'todo'}
      aria-current={state === 'current' ? 'step' : undefined}
      aria-disabled={state === 'todo' ? 'true' : undefined}
      tabindex={state === 'todo' ? -1 : 0}
      onclick={() => activate(step.id)}
    >
      <span class="bar" aria-hidden="true"></span>
      <span class="label">
        {#if state === 'done'}
          <svg
            class="check"
            data-check
            width="12"
            height="12"
            viewBox="0 0 12 12"
            aria-hidden="true"
          >
            <path
              d="M2.5 6.2 4.8 8.5 9.5 3.5"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          {step.name}
        {:else}
          {step.number}
          {step.name}
        {/if}
      </span>
    </button>
  {/each}
</nav>

<style>
  .stepper {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 6px;
    margin: 0;
  }

  .step {
    display: grid;
    gap: 6px;
    min-width: 0;
    min-height: var(--touch-min);
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }

  .step.todo {
    cursor: default;
  }

  .bar {
    display: block;
    height: 4px;
    border-radius: 999px;
    background: var(--step-todo);
  }

  .done .bar {
    background: var(--step-done);
  }

  .current .bar {
    background: var(--primary);
  }

  .label {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.25rem;
    min-width: 0;
    color: var(--muted);
    font-size: 12px;
    font-weight: 500;
    line-height: 1.2;
    white-space: nowrap;
  }

  .done .label {
    color: var(--ink);
    font-weight: 600;
  }

  .current .label {
    color: var(--ink);
    font-weight: 800;
  }

  .check {
    flex: 0 0 auto;
  }

  .step:focus-visible {
    outline: 3px solid var(--handle);
    outline-offset: 2px;
    border-radius: 8px;
  }
</style>
