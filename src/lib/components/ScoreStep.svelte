<script lang="ts">
  import { onMount } from 'svelte';
  import { formatPoints, outcomeText, parseNonNegativeInt, rulesKomiLine } from '#lib/go/score-text';
  import { shouldShowNeutralAttention } from '#lib/go/neutral-attention';
  import { toSgf } from '#lib/go/sgf';
  import type { Board, GroupMark, Point, Ruleset, ScoreResult } from '#lib/go/types';
  import BoardView from './Board.svelte';
  import BottomBar from './BottomBar.svelte';
  import { groupsFromStatuses } from './board-groups';

  let {
    board,
    result,
    statuses = {},
    deadPoints = [],
    ruleset = $bindable('japanese' as Ruleset),
    komi = $bindable(6.5),
    capturedBlack = $bindable(0),
    capturedWhite = $bindable(0),
    onBack,
    onReviewGroups,
    backLabel
  }: {
    readonly board: Board;
    readonly result: ScoreResult;
    statuses?: Readonly<Record<string, GroupMark>>;
    deadPoints?: readonly Point[];
    ruleset?: Ruleset;
    komi?: number;
    capturedBlack?: number;
    capturedWhite?: number;
    onBack: () => void;
    onReviewGroups: () => void;
    backLabel: string;
  } = $props();

  const groups = $derived(groupsFromStatuses(board, statuses));
  const stones = $derived(board.intersections);
  const territory = $derived({
    black: result.blackTerritory,
    white: result.whiteTerritory
  });
  const showAttention = $derived(shouldShowNeutralAttention(result.neutral.length));
  const headline = $derived(outcomeText(result.winner, result.margin));
  const rulesLine = $derived(rulesKomiLine(ruleset, komi));
  const deadBlack = $derived(
    deadPoints.filter((point) => board.intersections[point.y]?.[point.x] === 'black').length
  );
  const deadWhite = $derived(
    deadPoints.filter((point) => board.intersections[point.y]?.[point.x] === 'white').length
  );
  const blackShare = $derived.by(() => {
    const total = result.black.total + result.white.total;
    if (total <= 0) return 50;
    return (result.black.total / total) * 100;
  });

  let wide = $state(false);
  let blackCapturedDraft = $state(String(capturedBlack));
  let whiteCapturedDraft = $state(String(capturedWhite));

  onMount(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 900px)');
    const sync = () => {
      wide = mq.matches;
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  });

  function bumpCaptured(side: 'black' | 'white', delta: number) {
    if (side === 'black') {
      capturedBlack = Math.max(0, capturedBlack + delta);
      blackCapturedDraft = String(capturedBlack);
    } else {
      capturedWhite = Math.max(0, capturedWhite + delta);
      whiteCapturedDraft = String(capturedWhite);
    }
  }

  function onCapturedInput(side: 'black' | 'white', value: string) {
    if (side === 'black') blackCapturedDraft = value;
    else whiteCapturedDraft = value;
    const next = parseNonNegativeInt(value);
    if (next === null) return;
    if (side === 'black') capturedBlack = next;
    else capturedWhite = next;
  }

  function onCapturedBlur(side: 'black' | 'white') {
    if (side === 'black') blackCapturedDraft = String(capturedBlack);
    else whiteCapturedDraft = String(capturedWhite);
  }

  async function saveSgf() {
    const text = toSgf({
      board,
      ruleset,
      komi,
      deadPoints: [...deadPoints],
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
</script>

<section class="score" aria-label="Score">
  <div class="layout">
    <div class="board-pane">
      <div class="board-wrap">
        <BoardView
          boardSize={board.size}
          {stones}
          mode="score"
          {groups}
          {territory}
        />
      </div>
      <div class="legend" aria-hidden="true">
        <span class="legend-item">
          <span class="legend-terr black"></span>
          Black territory
        </span>
        <span class="legend-item">
          <span class="legend-terr white"></span>
          White territory
        </span>
        <span class="legend-item">
          <span class="legend-dead"></span>
          Dead stones
        </span>
      </div>
    </div>

    <div class="side">
      <div class="result">
        <div class="headline-row">
          <h1>{headline}</h1>
          {#if result.estimated}
            <span class="estimate">Estimate</span>
          {/if}
        </div>
        <p class="rules-line">{rulesLine}</p>
        <div
          class="bar"
          role="img"
          aria-label="Black {formatPoints(result.black.total)}, White {formatPoints(
            result.white.total
          )}"
        >
          <div class="bar-black" style="width: {blackShare}%">
            <span>Black {formatPoints(result.black.total)}</span>
          </div>
          <div class="bar-white" style="width: {100 - blackShare}%">
            <span>White {formatPoints(result.white.total)}</span>
          </div>
        </div>
      </div>

      {#if showAttention}
        <div class="attention" role="status">
          <div class="attention-copy">
            <svg class="info" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <circle cx="9" cy="9" r="7.25" fill="none" stroke="currentColor" stroke-width="1.5" />
              <path
                d="M9 8v4.5M9 5.75h.01"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
              />
            </svg>
            <div>
              <p class="attention-title">
                {result.neutral.length} empty points belong to neither side
              </p>
              <p class="attention-body">
                If the game is finished, a dead group may be marked alive and is blocking territory.
              </p>
            </div>
          </div>
          <button type="button" class="review-link" onclick={onReviewGroups}>Review groups</button>
        </div>
      {/if}

      <div class="card settings">
        <h2>Rules</h2>
        <div class="rules-track" role="radiogroup" aria-label="Rules">
          <button
            type="button"
            class="rules-seg"
            class:selected={ruleset === 'japanese'}
            role="radio"
            aria-checked={ruleset === 'japanese'}
            onclick={() => (ruleset = 'japanese')}
          >
            Japanese territory
          </button>
          <button
            type="button"
            class="rules-seg"
            class:selected={ruleset === 'chinese'}
            role="radio"
            aria-checked={ruleset === 'chinese'}
            onclick={() => (ruleset = 'chinese')}
          >
            Chinese area
          </button>
        </div>

        <div class="komi-field">
          <label class="stepper-label" for="komi">Komi</label>
          <select id="komi" class="komi-select" bind:value={komi}>
            <option value={0.5}>0.5 (handicap game)</option>
            <option value={6.5}>6.5 (even game)</option>
            <option value={7.5}>7.5 (even AGA game)</option>
          </select>
        </div>

        <div class="steppers">
          <div class="stepper">
            <label class="stepper-label" for="black-captured">Black stones captured</label>
            <div class="stepper-control">
              <button
                type="button"
                aria-label="Decrease black captured"
                onclick={() => bumpCaptured('black', -1)}>−</button
              >
              <input
                id="black-captured"
                class="stepper-value"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                aria-label="Black captured"
                value={blackCapturedDraft}
                oninput={(event) => onCapturedInput('black', event.currentTarget.value)}
                onblur={() => onCapturedBlur('black')}
              />
              <button
                type="button"
                aria-label="Increase black captured"
                onclick={() => bumpCaptured('black', 1)}>+</button
              >
            </div>
          </div>
          <div class="stepper">
            <label class="stepper-label" for="white-captured">White stones captured</label>
            <div class="stepper-control">
              <button
                type="button"
                aria-label="Decrease white captured"
                onclick={() => bumpCaptured('white', -1)}>−</button
              >
              <input
                id="white-captured"
                class="stepper-value"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                aria-label="White captured"
                value={whiteCapturedDraft}
                oninput={(event) => onCapturedInput('white', event.currentTarget.value)}
                onblur={() => onCapturedBlur('white')}
              />
              <button
                type="button"
                aria-label="Increase white captured"
                onclick={() => bumpCaptured('white', 1)}>+</button
              >
            </div>
          </div>
        </div>
        <p class="caption">Add stones captured during play. A photo can't show them.</p>
      </div>

      <div class="card breakdown">
        <table>
          <thead>
            <tr>
              <th></th>
              <th>Black</th>
              <th>White</th>
            </tr>
          </thead>
          <tbody>
            {#if ruleset === 'japanese'}
              <tr>
                <th scope="row">Territory</th>
                <td>{result.black.territory}</td>
                <td>{result.white.territory}</td>
              </tr>
              <tr>
                <th scope="row">
                  Prisoners
                  <span class="sub">dead + captured</span>
                </th>
                <td>{result.black.prisoners}</td>
                <td>{result.white.prisoners}</td>
              </tr>
              <tr>
                <th scope="row">Komi</th>
                <td>—</td>
                <td>{formatPoints(result.white.komi)}</td>
              </tr>
            {:else}
              <tr>
                <th scope="row">Stones</th>
                <td>{result.black.stones}</td>
                <td>{result.white.stones}</td>
              </tr>
              <tr>
                <th scope="row">Territory</th>
                <td>{result.black.territory}</td>
                <td>{result.white.territory}</td>
              </tr>
              <tr>
                <th scope="row">Komi</th>
                <td>—</td>
                <td>{formatPoints(result.white.komi)}</td>
              </tr>
            {/if}
            <tr class="total">
              <th scope="row">Total</th>
              <td>{formatPoints(result.black.total)}</td>
              <td>{formatPoints(result.white.total)}</td>
            </tr>
          </tbody>
        </table>
        <p class="dead-note">
          Dead stones removed before counting: {deadBlack} black, {deadWhite} white.
        </p>
      </div>

      {#if wide}
        <div class="wide-actions">
          <button type="button" class="groups-btn" onclick={onBack}>Groups</button>
          <button type="button" class="save-btn" onclick={saveSgf}>
            <span>Save SGF</span>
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
          </button>
        </div>
      {/if}
    </div>
  </div>

  {#if !wide}
    <div class="phone-bar">
      <BottomBar
        {backLabel}
        {onBack}
        primaryLabel="Save SGF"
        showArrow={false}
        showDownloadIcon={true}
        onPrimary={saveSgf}
      />
    </div>
  {/if}
</section>

<style>
  .score {
    display: flex;
    flex-direction: column;
    gap: 16px;
    margin: 0 -1rem -1.25rem;
    padding: 0 16px 0;
    min-width: 0;
  }

  .layout {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .board-wrap {
    width: min(100%, 340px);
    margin: 0 auto;
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    justify-content: center;
    margin-top: 10px;
    color: var(--muted);
    font-size: 12px;
  }

  .legend-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .legend-terr {
    width: 12px;
    height: 12px;
    border-radius: 3px;
  }

  .legend-terr.black {
    background: var(--territory-black);
  }

  .legend-terr.white {
    background: var(--territory-white);
    box-shadow: inset 0 0 0 1px var(--inset-line);
  }

  .legend-dead {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--stone-black);
    opacity: 0.38;
  }

  .side {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-width: 0;
  }

  .headline-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  h1 {
    margin: 0;
    font-size: 32px;
    font-weight: 800;
    line-height: 1.15;
    letter-spacing: -0.02em;
  }

  .estimate {
    padding: 4px 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-chip);
    background: var(--track);
    color: var(--muted);
    font-size: 12px;
    font-weight: 700;
  }

  .rules-line {
    margin: 6px 0 12px;
    color: var(--muted);
    font-size: 14px;
  }

  .bar {
    display: flex;
    overflow: hidden;
    height: 34px;
    border: 1px solid var(--line);
    border-radius: 10px;
  }

  .bar-black,
  .bar-white {
    display: flex;
    align-items: center;
    min-width: 0;
    padding: 0 10px;
    font-size: 13px;
    font-weight: 700;
  }

  .bar-black {
    background: var(--score-bar-black);
    color: var(--on-black);
  }

  .bar-white {
    background: var(--surface);
    color: var(--ink);
  }

  .bar span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .attention {
    display: grid;
    gap: 10px;
    padding: 14px;
    border: 1.5px solid var(--check);
    border-radius: 14px;
    background: var(--surface);
  }

  .attention-copy {
    display: grid;
    grid-template-columns: 18px 1fr;
    gap: 10px;
    align-items: start;
  }

  .info {
    color: var(--check);
    margin-top: 2px;
  }

  .attention-title {
    margin: 0;
    font-size: 14px;
    font-weight: 800;
    line-height: 1.35;
  }

  .attention-body {
    margin: 4px 0 0;
    color: var(--ink-2);
    font-size: 13px;
    line-height: 1.4;
  }

  .review-link {
    justify-self: start;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--check);
    font-size: 14px;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }

  .card {
    padding: 16px;
    border: 1px solid var(--line-soft);
    border-radius: 16px;
    background: var(--surface);
  }

  .settings h2 {
    margin: 0 0 10px;
    font-size: 15px;
    font-weight: 800;
  }

  .rules-track {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0;
    min-height: var(--touch-min);
    padding: 3px;
    border: 1px solid var(--line);
    border-radius: var(--radius-track);
    background: var(--track);
  }

  .rules-seg {
    border: 0;
    border-radius: var(--radius-segment);
    background: transparent;
    color: var(--ink);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
  }

  .rules-seg.selected {
    background: var(--surface);
    box-shadow: 0 1px 2px color-mix(in srgb, var(--ink) 12%, transparent);
  }

  .komi-field {
    margin-top: 14px;
  }

  .komi-select {
    display: block;
    width: 100%;
    height: 44px;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--bg);
    color: var(--ink);
    font-size: 16px;
    font-weight: 800;
    font-family: inherit;
    cursor: pointer;
  }

  .steppers {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-top: 14px;
  }

  .stepper-label {
    display: block;
    margin-bottom: 6px;
    color: var(--muted);
    font-size: 12px;
    font-weight: 700;
  }

  .stepper-control {
    display: grid;
    grid-template-columns: 44px 1fr 44px;
    align-items: center;
    border: 1px solid var(--line);
    border-radius: 12px;
    overflow: hidden;
    background: var(--bg);
  }

  .stepper-control button {
    height: 44px;
    border: 0;
    background: transparent;
    color: var(--ink);
    font-size: 18px;
    font-weight: 700;
    cursor: pointer;
  }

  .stepper-value {
    width: 100%;
    min-width: 0;
    border: 0;
    background: transparent;
    color: var(--ink);
    text-align: center;
    font-size: 16px;
    font-weight: 800;
    font-family: inherit;
  }

  input.stepper-value {
    height: 44px;
    padding: 0;
    border-radius: 0;
    -moz-appearance: textfield;
    appearance: textfield;
  }

  input.stepper-value:focus {
    outline: none;
    background: color-mix(in srgb, var(--check) 8%, transparent);
  }

  .caption {
    margin: 12px 0 0;
    color: var(--muted);
    font-size: 13px;
    line-height: 1.4;
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th,
  td {
    padding: 8px 0;
    border-bottom: 1px solid var(--line-soft);
    text-align: right;
    font-size: 14px;
  }

  th[scope='row'] {
    text-align: left;
    font-weight: 650;
    color: var(--ink-2);
  }

  thead th {
    color: var(--muted);
    font-size: 12px;
    font-weight: 700;
  }

  .sub {
    display: block;
    color: var(--muted);
    font-size: 12px;
    font-weight: 500;
  }

  .total th,
  .total td {
    border-bottom: 0;
    padding-top: 12px;
    font-size: 17px;
    font-weight: 800;
    color: var(--ink);
  }

  .dead-note {
    margin: 12px 0 0;
    color: var(--muted);
    font-size: 13px;
    line-height: 1.4;
  }

  .wide-actions {
    display: flex;
    gap: 12px;
    align-items: center;
  }

  .phone-bar {
    position: sticky;
    bottom: 0;
    z-index: 5;
    margin: 0 -16px;
  }

  .groups-btn,
  .save-btn {
    min-height: 52px;
    border-radius: var(--radius-button);
    font-weight: 700;
    cursor: pointer;
  }

  .groups-btn {
    padding: 0 1.1rem;
    border: 1.5px solid var(--line);
    background: var(--surface);
    color: var(--ink);
  }

  .save-btn {
    display: inline-flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    border: 0;
    background: var(--primary);
    color: var(--surface);
    font-size: 17px;
  }

  .review-link:focus-visible,
  .rules-seg:focus-visible,
  .komi-select:focus-visible,
  .stepper-control button:focus-visible,
  .groups-btn:focus-visible,
  .save-btn:focus-visible {
    outline: 3px solid var(--handle);
    outline-offset: 2px;
  }

  @media (min-width: 900px) {
    .score {
      margin: 0;
      padding: 0;
    }

    .layout {
      flex-direction: row;
      align-items: flex-start;
      gap: 32px;
    }

    .board-pane {
      flex: 0 1 auto;
    }

    .board-wrap {
      width: min(100%, 700px);
      margin: 0;
    }

    .side {
      flex: 1 1 0;
    }

    .attention {
      grid-template-columns: 1fr auto;
      align-items: center;
    }

    .attention-body {
      display: none;
    }

  }
</style>
