<script lang="ts">
  import { toSgf } from '#lib/go/sgf';
  import { scorePosition } from '#lib/go/scoring';
  import type { Board, Point, Ruleset } from '#lib/go/types';

  let {
    board,
    deadPoints = [],
    active = false,
    resetToken = 0
  }: {
    readonly board: Board;
    deadPoints?: readonly Point[];
    active?: boolean;
    resetToken?: number;
  } = $props();

  let ruleset = $state<Ruleset>('japanese');
  let komi = $state(6.5);
  let capturedBlack = $state(0);
  let capturedWhite = $state(0);
  let appliedReset = 0;

  const result = $derived(
    active
      ? scorePosition(board, {
          ruleset,
          komi,
          deadPoints: [...deadPoints],
          captured: { black: capturedBlack, white: capturedWhite }
        })
      : null
  );
  const areaLabel = $derived(ruleset === 'chinese' ? 'Area' : 'Territory');
  const deadBlack = $derived(
    deadPoints.filter((point) => board.intersections[point.y]?.[point.x] === 'black').length
  );
  const deadWhite = $derived(
    deadPoints.filter((point) => board.intersections[point.y]?.[point.x] === 'white').length
  );

  $effect(() => {
    if (resetToken === appliedReset) return;
    appliedReset = resetToken;
    if (resetToken === 0) return;
    ruleset = 'japanese';
    komi = 6.5;
    capturedBlack = 0;
    capturedWhite = 0;
  });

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

  function setNumber(value: string, fallback = 0): number {
    const next = Number(value);
    return Number.isFinite(next) ? next : fallback;
  }

  function formatPoints(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
  }

  const outcome = $derived.by(() => {
    if (!result) return '';
    if (result.winner === 'tie') return 'The game is a tie';
    const winner = result.winner === 'black' ? 'Black' : 'White';
    return `${winner} wins by ${formatPoints(result.margin)}`;
  });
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
          oninput={(event) => (komi = setNumber(event.currentTarget.value, 0))}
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
              (capturedBlack = Math.max(0, Math.trunc(setNumber(event.currentTarget.value))))}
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
              (capturedWhite = Math.max(0, Math.trunc(setNumber(event.currentTarget.value))))}
          />
        </label>
      {/if}

      <p class="outcome">{outcome}</p>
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
    min-height: 2.75rem;
    border: 1px solid #8c7656;
    border-radius: 0.5rem;
    background: #fffdf8;
    color: #241c12;
  }

  button {
    padding: 0 1rem;
    font-weight: 700;
    cursor: pointer;
  }

  button:focus-visible,
  input:focus-visible {
    outline: 3px solid #1872c9;
    outline-offset: 2px;
  }

  .details {
    margin-top: 0.75rem;
    padding: 0.9rem;
    border: 1px solid #d8c7aa;
    border-radius: 0.75rem;
    background: #fffdf8;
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
    color: #5f5547;
  }

  dd {
    margin: 0;
    font-weight: 700;
  }

  .note {
    margin: 0.75rem 0 0;
    color: #5f5547;
    line-height: 1.45;
  }
</style>
