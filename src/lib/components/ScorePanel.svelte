<script lang="ts">
  import { formatPoints, outcomeText, parseDecimal } from '#lib/go/score-text';
  import { toSgf } from '#lib/go/sgf';
  import type { Board, Point, Ruleset, ScoreResult } from '#lib/go/types';

  let {
    board,
    deadPoints = [],
    result = null,
    ruleset = $bindable('japanese' as Ruleset),
    komi = $bindable(6.5),
    capturedBlack = $bindable(0),
    capturedWhite = $bindable(0)
  }: {
    readonly board: Board;
    deadPoints?: readonly Point[];
    result?: ScoreResult | null;
    ruleset?: Ruleset;
    komi?: number;
    capturedBlack?: number;
    capturedWhite?: number;
  } = $props();

  const areaLabel = $derived(ruleset === 'chinese' ? 'Area' : 'Territory');
  const deadBlack = $derived(
    deadPoints.filter((point) => board.intersections[point.y]?.[point.x] === 'black').length
  );
  const deadWhite = $derived(
    deadPoints.filter((point) => board.intersections[point.y]?.[point.x] === 'white').length
  );

  async function saveSgf() {
    const text = toSgf({
      board,
      ruleset,
      komi,
      deadPoints,
      captured: { black: capturedBlack, white: capturedWhite }
    });
    const file = new File([text], 'position.sgf', { type: 'application/x-go-sgf' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Go position' });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'application/x-go-sgf' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'position.sgf';
    link.click();
    URL.revokeObjectURL(url);
  }

  function applyDecimal(value: string, assign: (next: number) => void) {
    const next = parseDecimal(value);
    if (next !== null) assign(next);
  }

  const outcome = $derived(result ? outcomeText(result.winner, result.margin) : '');
</script>

{#if result}
  <section class="score" aria-label="Score">
    <div class="details">
      <fieldset>
        <legend>Rules</legend>
        <label>
          <input
            type="radio"
            name="rules"
            value="chinese"
            checked={ruleset === 'chinese'}
            onchange={() => (ruleset = 'chinese')}
          />
          Chinese area
        </label>
        <label>
          <input
            type="radio"
            name="rules"
            value="japanese"
            checked={ruleset === 'japanese'}
            onchange={() => (ruleset = 'japanese')}
          />
          Japanese territory
        </label>
      </fieldset>

      <label class="field">
        Komi
        <input
          type="number"
          step="0.5"
          value={komi}
          oninput={(event) => applyDecimal(event.currentTarget.value, (next) => (komi = next))}
        />
      </label>

      {#if ruleset === 'japanese'}
        <label class="field">
          Captured black stones
          <input
            type="number"
            min="0"
            step="1"
            value={capturedBlack}
            oninput={(event) =>
              applyDecimal(event.currentTarget.value, (next) => {
                capturedBlack = Math.max(0, Math.trunc(next));
              })}
          />
        </label>
        <label class="field">
          Captured white stones
          <input
            type="number"
            min="0"
            step="1"
            value={capturedWhite}
            oninput={(event) =>
              applyDecimal(event.currentTarget.value, (next) => {
                capturedWhite = Math.max(0, Math.trunc(next));
              })}
          />
        </label>
      {/if}

      <p class="outcome" role="status">
        {outcome}{#if result.estimated}
          <span class="estimate-badge">Estimate</span>
        {/if}
      </p>
      <dl>
        <div>
          <dt>Black</dt>
          <dd>{formatPoints(result.black.total)}</dd>
        </div>
        <div>
          <dt>White</dt>
          <dd>{formatPoints(result.white.total)}</dd>
        </div>
        <div>
          <dt>Stones</dt>
          <dd>{result.black.stones} black, {result.white.stones} white</dd>
        </div>
        <div>
          <dt>{areaLabel}</dt>
          <dd>{result.black.territory} black, {result.white.territory} white</dd>
        </div>
        <div>
          <dt>Dead stones</dt>
          <dd>{deadBlack} black, {deadWhite} white</dd>
        </div>
        <div>
          <dt>Prisoners</dt>
          <dd>{result.black.prisoners} black, {result.white.prisoners} white</dd>
        </div>
        <div>
          <dt>Komi</dt>
          <dd>{formatPoints(result.white.komi)}</dd>
        </div>
        <div>
          <dt>Neutral points</dt>
          <dd>{result.neutral.length}</dd>
        </div>
      </dl>
      <p class="note">
        Groups marked dead are removed before scoring. Unsure groups use the best guess shown on the
        board until you flip them.
        {#if ruleset === 'chinese'}
          Chinese scoring counts living stones plus the empty points they surround.
        {:else}
          Japanese scoring counts territory, not living stones. Add the captured stones from the
          bowls; a photo does not show them.
        {/if}
      </p>
      <button type="button" onclick={saveSgf}>Save SGF</button>
    </div>
  </section>
{/if}

<style>
  .score {
    margin-top: 1rem;
  }

  button,
  input {
    font: inherit;
  }

  button,
  input[type='number'] {
    min-height: var(--touch-min);
    border: 1px solid var(--line);
    border-radius: var(--radius-button);
    background: var(--surface);
    color: var(--ink);
  }

  button {
    padding: 0 1rem;
    font-weight: 700;
    cursor: pointer;
  }

  button:focus-visible,
  input:focus-visible {
    outline: 3px solid var(--handle);
    outline-offset: 2px;
  }

  .details {
    margin-top: 0.75rem;
    padding: 0.9rem;
    border: 1px solid var(--line-soft);
    border-radius: var(--radius-card);
    background: var(--surface);
  }

  fieldset {
    margin: 0 0 0.75rem;
    padding: 0;
    border: 0;
  }

  legend {
    margin-bottom: 0.35rem;
    font-weight: 700;
  }

  fieldset label {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 2.25rem;
  }

  .field {
    display: grid;
    gap: 0.25rem;
    margin-bottom: 0.75rem;
    font-weight: 700;
  }

  input[type='number'] {
    width: 7rem;
    padding: 0 0.5rem;
  }

  .outcome {
    margin: 0.25rem 0 0.75rem;
    font-size: 1.25rem;
    font-weight: 750;
  }

  .estimate-badge {
    margin-left: 0.5rem;
    padding: 0.15rem 0.45rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-chip);
    background: var(--track);
    color: var(--muted);
    font-size: 0.75rem;
    font-weight: 700;
    vertical-align: middle;
  }

  dl {
    display: grid;
    gap: 0.35rem;
    margin: 0;
  }

  dl > div {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
  }

  dt {
    color: var(--muted);
  }

  dd {
    margin: 0;
    font-weight: 700;
  }

  .note {
    margin: 0.75rem 0 0;
    color: var(--muted);
    line-height: 1.45;
  }
</style>
