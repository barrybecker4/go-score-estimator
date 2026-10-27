<script lang="ts">
  import { moveCorner, type ImagePoint, type Quadrilateral } from '#lib/vision/geometry';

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
    'Top-left corner',
    'Top-right corner',
    'Bottom-right corner',
    'Bottom-left corner'
  ];
  let stage = $state<HTMLDivElement | null>(null);
  let dragging: number | null = null;
  let rejected = $state(false);

  const polygon = $derived(corners.map((corner) => `${corner.x},${corner.y}`).join(' '));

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
    if (!rejected) onchange(next);
  }

  function startDrag(event: PointerEvent, index: number) {
    const handle = event.currentTarget;
    if (!(handle instanceof HTMLButtonElement)) return;
    dragging = index;
    handle.setPointerCapture(event.pointerId);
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
    const movement: Record<string, ImagePoint> = {
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 }
    };
    const delta = movement[event.key];
    if (!delta) return;

    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    const corner = corners[index];
    updateCorner(index, { x: corner.x + delta.x * step, y: corner.y + delta.y * step });
  }
</script>

<div class="alignment">
  <div class="stage" bind:this={stage}>
    <img src={imageUrl} alt="Selected Go board" />
    <svg viewBox="0 0 {width} {height}" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={polygon} />
    </svg>
    {#each corners as corner, index (labels[index])}
      <button
        class="handle"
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
  </div>
  {#if rejected}
    <p class="rejection" role="status">That corner move would twist the outline.</p>
  {/if}
</div>

<style>
  .alignment {
    margin: 0.75rem 0 1rem;
  }

  .stage {
    position: relative;
    width: min(100%, 36rem);
  }

  img,
  svg {
    display: block;
    width: 100%;
  }

  svg {
    position: absolute;
    inset: 0;
    height: 100%;
    pointer-events: none;
  }

  polygon {
    fill: rgb(24 114 201 / 18%);
    stroke: #1872c9;
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }

  .handle {
    position: absolute;
    width: 2.75rem;
    height: 2.75rem;
    transform: translate(-50%, -50%);
    border: 3px solid #fffdf8;
    border-radius: 50%;
    background: #1872c9;
    box-shadow: 0 0 0 1px #241c12;
    touch-action: none;
  }

  .handle:focus-visible {
    outline: 3px solid #1872c9;
    outline-offset: 2px;
  }

  .rejection {
    margin: 0.5rem 0 0;
    color: #8a3b12;
    font-size: 0.875rem;
  }
</style>
