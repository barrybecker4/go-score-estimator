<script lang="ts">
  import type { Board, GroupMark, Point } from '#lib/go/types';
  import BoardView from './Board.svelte';
  import BottomBar from './BottomBar.svelte';
  import { groupsFromStatuses } from './board-groups';
  import { filterGroups, groupCentroid, regionName } from './groups-step';

  let {
    board,
    statuses = {},
    analysisReady = false,
    analysisMessage = '',
    onToggleGroup,
    onBack,
    onSeeScore,
    backLabel
  }: {
    readonly board: Board;
    statuses?: Readonly<Record<string, GroupMark>>;
    analysisReady?: boolean;
    analysisMessage?: string;
    onToggleGroup: (point: Point) => void;
    onBack: () => void;
    onSeeScore: () => void;
    backLabel: string;
  } = $props();

  let listFilter = $state<'unsure' | 'all'>('unsure');
  let focusedGroupId = $state<string | null>(null);
  let boardWrapEl = $state<HTMLElement | null>(null);

  const groups = $derived(groupsFromStatuses(board, statuses));
  const visible = $derived(filterGroups(groups, listFilter));
  const stones = $derived(board.intersections);

  function colorOf(group: (typeof groups)[number]): 'black' | 'white' {
    const p = group.points[0]!;
    return board.intersections[p.y][p.x] === 'white' ? 'white' : 'black';
  }

  function labelMain(group: (typeof groups)[number]): string {
    const color = colorOf(group);
    const n = group.points.length;
    const name = color === 'black' ? 'Black' : 'White';
    return `${name} · ${n} stone${n === 1 ? '' : 's'}`;
  }

  function labelSub(group: (typeof groups)[number]): string {
    const centroid = groupCentroid(group.points);
    const region = regionName(centroid, board.size);
    const regionLabel = region.charAt(0).toUpperCase() + region.slice(1);
    return `${regionLabel} · guessed ${group.status}`;
  }

  function representative(group: (typeof groups)[number]): Point {
    return group.points[0]!;
  }

  function focusGroup(id: string) {
    focusedGroupId = id;
    boardWrapEl?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }

  function handleGroupTap(id: string) {
    const group = groups.find((g) => g.id === id);
    if (!group) return;
    focusGroup(id);
    onToggleGroup(representative(group));
  }

  function setStatus(group: (typeof groups)[number], next: 'alive' | 'dead') {
    focusGroup(group.id);
    if (group.status === next) return;
    onToggleGroup(representative(group));
  }

  function selectFilter(next: 'unsure' | 'all') {
    listFilter = next;
  }
</script>

<section class="groups" aria-label="Group review">
  <p class="hint">Tap a group to flip it between alive and dead.</p>

  {#if analysisMessage && analysisMessage !== 'Group reading finished.'}
    <p class="status" role="status" aria-busy={analysisMessage.startsWith('Checking')}>
      {analysisMessage}
    </p>
  {/if}

  <div class="board-wrap" bind:this={boardWrapEl}>
    <BoardView
      boardSize={board.size}
      {stones}
      mode="groups"
      {groups}
      focusedGroupId={focusedGroupId}
      onGroupTap={handleGroupTap}
    />
  </div>

  <div class="legend" aria-hidden="true">
    <span class="legend-item">
      <span class="legend-dead"></span>
      Counted as dead
    </span>
    <span class="legend-item">
      <span class="legend-unsure"></span>
      Needs your call
    </span>
  </div>

  <div class="sheet">
    <div class="sheet-header">
      <h2 class="sheet-title">{visible.length} groups to check</h2>
      <div class="filter-track" role="radiogroup" aria-label="Group list filter">
        <button
          type="button"
          class="filter-seg"
          class:selected={listFilter === 'unsure'}
          role="radio"
          aria-checked={listFilter === 'unsure'}
          onclick={() => selectFilter('unsure')}
        >
          Unsure
        </button>
        <button
          type="button"
          class="filter-seg"
          class:selected={listFilter === 'all'}
          role="radio"
          aria-checked={listFilter === 'all'}
          onclick={() => selectFilter('all')}
        >
          All groups
        </button>
      </div>
    </div>

    <ul class="sheet-list">
      {#each visible as group (group.id)}
        <li>
          <div
            class="group-row"
            class:focused={group.id === focusedGroupId}
            role="button"
            tabindex="0"
            aria-label={labelMain(group)}
            onclick={() => focusGroup(group.id)}
            onkeydown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                focusGroup(group.id);
              }
            }}
          >
            <span class="swatch {colorOf(group)}" aria-hidden="true"></span>
            <div class="row-text">
              <span class="row-main">{labelMain(group)}</span>
              <span class="row-sub">{labelSub(group)}</span>
            </div>
            <div
              class="status-track"
              role="radiogroup"
              aria-label="Life status for {labelMain(group)}"
              onclick={(event) => event.stopPropagation()}
              onkeydown={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                class="status-seg"
                class:selected={group.status === 'alive'}
                role="radio"
                aria-checked={group.status === 'alive'}
                onclick={() => setStatus(group, 'alive')}
              >
                Alive
              </button>
              <button
                type="button"
                class="status-seg"
                class:selected={group.status === 'dead'}
                role="radio"
                aria-checked={group.status === 'dead'}
                onclick={() => setStatus(group, 'dead')}
              >
                Dead
              </button>
            </div>
          </div>
        </li>
      {/each}
    </ul>

    <BottomBar
      {backLabel}
      {onBack}
      primaryLabel="See score"
      primaryDisabled={!analysisReady}
      onPrimary={onSeeScore}
    />
  </div>
</section>

<style>
  .groups {
    display: flex;
    flex-direction: column;
    gap: 10px;
    height: calc(100dvh - 7.25rem);
    min-height: 0;
    margin: 0 -1rem -1.25rem;
    padding: 0 1rem;
  }

  .hint {
    margin: 0;
    color: var(--ink-2);
    font-size: 14px;
    line-height: 1.35;
  }

  .status {
    margin: 0;
    color: var(--muted);
    font-size: 13px;
    line-height: 1.4;
  }

  .board-wrap {
    flex: 0 0 auto;
    width: min(100%, 340px);
    max-width: 340px;
    margin: 0 auto;
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    justify-content: center;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.3;
  }

  .legend-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .legend-dead {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--stone-black);
    opacity: 0.38;
  }

  .legend-unsure {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    border: 2px dashed var(--check);
    background: transparent;
  }

  .sheet {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
    max-height: 40dvh;
    margin: 0 -1rem;
    border-top: 1px solid var(--line-soft);
    border-radius: 18px 18px 0 0;
    background: var(--surface);
    box-shadow: 0 -8px 24px color-mix(in srgb, var(--ink) 8%, transparent);
  }

  .sheet-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px 16px 8px;
  }

  .sheet-title {
    margin: 0;
    font-size: 15px;
    font-weight: 800;
    line-height: 1.25;
  }

  .filter-track,
  .status-track {
    display: grid;
    grid-template-columns: 1fr 1fr;
    min-height: var(--touch-min);
    padding: 3px;
    border: 1px solid var(--line);
    border-radius: var(--radius-track);
    background: var(--track);
  }

  .filter-track {
    min-width: 11.5rem;
  }

  .filter-seg,
  .status-seg {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: calc(var(--touch-min) - 6px);
    padding: 0 10px;
    border: 0;
    border-radius: var(--radius-segment);
    background: transparent;
    color: var(--ink);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
  }

  .filter-seg.selected {
    background: var(--surface);
    box-shadow: 0 1px 2px color-mix(in srgb, var(--ink) 12%, transparent);
  }

  .status-seg.selected {
    background: var(--primary);
    color: var(--surface);
  }

  .sheet-list {
    flex: 1 1 auto;
    min-height: 0;
    margin: 0;
    padding: 0 10px 8px;
    overflow: auto;
    list-style: none;
  }

  .group-row {
    display: grid;
    grid-template-columns: 26px minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
    min-height: 50px;
    padding: 6px 8px;
    border-radius: 12px;
    cursor: pointer;
  }

  .group-row.focused {
    background: var(--check-wash);
    box-shadow: inset 0 0 0 2px var(--check);
  }

  .swatch {
    width: 26px;
    height: 26px;
    border-radius: 50%;
  }

  .swatch.black {
    background: var(--stone-black);
  }

  .swatch.white {
    background: var(--stone-white);
    border: 1px solid var(--stone-ring);
  }

  .row-text {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .row-main {
    font-size: 14px;
    font-weight: 700;
    line-height: 1.25;
  }

  .row-sub {
    color: var(--muted);
    font-size: 12px;
    line-height: 1.3;
  }

  .status-track {
    min-width: 8.75rem;
  }

  .filter-seg:focus-visible,
  .status-seg:focus-visible,
  .group-row:focus-visible {
    outline: 3px solid var(--handle);
    outline-offset: 2px;
  }
</style>
