<script lang="ts">
  import { moveCorner, type ImagePoint, type Quadrilateral } from '#lib/vision/geometry/quad';
  import { arrowDelta } from './arrow-delta';
  import { loupeEdge } from './loupe-placement';

  let {
    imageUrl,
    width,
    height,
    corners,
    onchange
  }: {
    imageUrl: string;
    width: number;
    height: number;
    corners: Quadrilateral;
    onchange: (corners: Quadrilateral) => void;
  } = $props();

  const labels = [
    'Top left corner',
    'Top right corner',
    'Bottom right corner',
    'Bottom left corner'
  ];
  const loupeSize = 96;
  const zoom = 3;

  let stage = $state<HTMLDivElement | null>(null);
  let dragging = $state<number | null>(null);
  let rejected = $state(false);
  let stageSize = $state({ width: 0, height: 0 });

  const polygon = $derived(corners.map((corner) => `${corner.x},${corner.y}`).join(' '));
  const activeCorner = $derived(dragging === null ? null : corners[dragging]);
  const loupeSide = $derived.by(() => {
    if (dragging === null || !activeCorner || stageSize.width === 0) return 'top';
    const handle = {
      x: (activeCorner.x / width) * stageSize.width,
      y: (activeCorner.y / height) * stageSize.height
    };
    return loupeEdge(handle, stageSize, loupeSize);
  });
  const loupeStyle = $derived.by(() => {
    if (!activeCorner || stageSize.width === 0) return '';
    const bgW = stageSize.width * zoom;
    const bgH = stageSize.height * zoom;
    const x = (activeCorner.x / width) * bgW;
    const y = (activeCorner.y / height) * bgH;
    return [
      `background-image: url(${JSON.stringify(imageUrl)})`,
      `background-size: ${bgW}px ${bgH}px`,
      `background-position: ${loupeSize / 2 - x}px ${loupeSize / 2 - y}px`
    ].join('; ');
  });

  function measureStage() {
    const bounds = stage?.getBoundingClientRect();
    if (!bounds) return;
    stageSize = { width: bounds.width, height: bounds.height };
  }

  function pointFromPointer(event: PointerEvent): ImagePoint {
    const bounds = stage?.getBoundingClientRect();
    if (!bounds || bounds.width === 0 || bounds.height === 0) return { x: 0, y: 0 };
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * width,
      y: ((event.clientY - bounds.top) / bounds.height) * height
    };
  }

  function updateCorner(index: number, point: ImagePoint) {
    const next = moveCorner(corners, index, point, width, height);
    rejected = next === corners;
    if (rejected) return;
    const before = corners[index];
    const after = next[index];
    if (before.x === after.x && before.y === after.y) return;
    onchange(next);
  }

  function startDrag(event: PointerEvent, index: number) {
    const handle = event.currentTarget;
    if (!(handle instanceof HTMLButtonElement)) return;
    measureStage();
    dragging = index;
    handle.setPointerCapture?.(event.pointerId);
    rejected = false;
  }

  function drag(event: PointerEvent, index: number) {
    if (dragging !== index) return;
    updateCorner(index, pointFromPointer(event));
  }

  function stopDrag() {
    dragging = null;
  }

  function nudge(event: KeyboardEvent, index: number) {
    const delta = arrowDelta(event.key);
    if (!delta) return;

    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    const corner = corners[index];
    updateCorner(index, { x: corner.x + delta.x * step, y: corner.y + delta.y * step });
  }
</script>

<div class="alignment">
  <div class="stage" bind:this={stage}>
    <img src={imageUrl} alt="Selected Go board" onload={measureStage} />
    <svg viewBox="0 0 {width} {height}" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={polygon} />
    </svg>
    {#each corners as corner, index (labels[index])}
      <button
        class="handle"
        class:active={dragging === index}
        type="button"
        style:left="{(corner.x / width) * 100}%"
        style:top="{(corner.y / height) * 100}%"
        aria-label={labels[index]}
        onpointerdown={(event) => startDrag(event, index)}
        onpointermove={(event) => drag(event, index)}
        onpointerup={stopDrag}
        onpointercancel={stopDrag}
        onkeydown={(event) => nudge(event, index)}
      ></button>
    {/each}
    {#if dragging !== null && activeCorner}
      <div
        class="loupe"
        class:bottom={loupeSide === 'bottom'}
        style={loupeStyle}
        aria-hidden="true"
      >
        <span class="crosshair"></span>
      </div>
    {/if}
  </div>
  {#if rejected}
    <p class="rejection" role="status">That corner move would twist the outline.</p>
  {/if}
</div>

<style>
  .alignment {
    margin: 0;
  }

  .stage {
    position: relative;
    width: 100%;
  }

  img {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 12px;
  }

  svg {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  polygon {
    fill: none;
    stroke: var(--handle);
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }

  .handle {
    position: absolute;
    width: 44px;
    height: 44px;
    transform: translate(-50%, -50%);
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    cursor: grab;
    touch-action: none;
  }

  .handle::after {
    content: '';
    position: absolute;
    top: 50%;
    left: 50%;
    width: 20px;
    height: 20px;
    transform: translate(-50%, -50%);
    border: 3px solid var(--handle);
    border-radius: 50%;
    background: var(--surface);
    box-shadow: 0 1px 4px color-mix(in srgb, var(--ink) 28%, transparent);
  }

  .handle.active::after {
    width: 28px;
    height: 28px;
    border-color: var(--surface);
    background: var(--handle);
  }

  .handle:focus-visible {
    outline: 3px solid var(--handle);
    outline-offset: 2px;
  }

  .loupe {
    position: absolute;
    top: 8px;
    left: 50%;
    z-index: 2;
    width: 96px;
    height: 96px;
    transform: translateX(-50%);
    border: 3px solid var(--surface);
    border-radius: 50%;
    box-shadow: 0 4px 16px color-mix(in srgb, var(--ink) 35%, transparent);
    background-repeat: no-repeat;
    pointer-events: none;
    overflow: hidden;
  }

  .loupe.bottom {
    top: auto;
    bottom: 8px;
  }

  .crosshair {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .crosshair::before,
  .crosshair::after {
    content: '';
    position: absolute;
    background: var(--handle);
    opacity: 0.85;
  }

  .crosshair::before {
    top: 50%;
    left: 18%;
    right: 18%;
    height: 1px;
    transform: translateY(-50%);
  }

  .crosshair::after {
    left: 50%;
    top: 18%;
    bottom: 18%;
    width: 1px;
    transform: translateX(-50%);
  }

  .rejection {
    margin: 0.5rem 0 0;
    color: var(--check);
    font-size: 0.875rem;
  }
</style>
