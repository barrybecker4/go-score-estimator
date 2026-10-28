<script lang="ts">
  import type { BoardSize } from '#lib/go/types';
  import { lowConfidenceThreshold, readBoard, type StoneSample } from '#lib/vision/classify';
  import { detectBoardCorners } from '#lib/vision/corners';
  import {
    isSelfIntersecting,
    mapFromSquare,
    orderCorners,
    warpSide,
    type Quadrilateral
  } from '#lib/vision/geometry';
  import { gridFrame, gridOutline, locateGrid } from '#lib/vision/grid';
  import { decodePhoto } from '#lib/vision/image';
  import { loadOpenCv } from '#lib/vision/opencv';
  import { warpBoard } from '#lib/vision/warp';
  import CornerEditor from './CornerEditor.svelte';

  let {
    boardSize,
    onRecognize = () => {}
  }: {
    boardSize: BoardSize;
    onRecognize?: (recognition: { samples: StoneSample[][]; size: BoardSize }) => void;
  } = $props();

  let status = $state<'idle' | 'working' | 'ready' | 'error'>('idle');
  let message = $state('');
  let previewUrl = $state('');
  let corners = $state<Quadrilateral | null>(null);
  let warpedUrl = $state('');
  let recognized = $state(false);
  let reviewCount = $state(0);
  let imageWidth = $state(0);
  let imageHeight = $state(0);
  let imageData: ImageData | null = null;

  async function choosePhoto(event: Event) {
    const input = event.currentTarget;
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    status = 'working';
    message = 'Reading photo…';
    warpedUrl = '';
    recognized = false;
    reviewCount = 0;
    corners = null;

    try {
      const photo = await decodePhoto(file);
      imageData = photo.imageData;
      imageWidth = photo.imageData.width;
      imageHeight = photo.imageData.height;
      previewUrl = photo.previewUrl;
      message = 'Loading image tools…';
      const cv = await loadOpenCv();
      message = 'Finding the board…';
      const detected = detectBoardCorners(cv, photo.imageData);
      const framed = gridFrame(photo.imageData);
      corners = framed ?? detected.corners;
      status = 'ready';
      if (detected.confident || framed) {
        message = 'Board outline found.';
        await straighten();
      } else {
        message =
          'Drag each circle onto a corner of the wooden board, just outside the last grid line.';
      }
    } catch (error) {
      imageData = null;
      previewUrl = '';
      corners = null;
      status = 'error';
      message =
        error instanceof Error
          ? error.message
          : 'This image could not be opened. Choose a different photo.';
    }
  }

  async function straighten() {
    if (!imageData || !corners) return;
    const current = corners;
    status = 'working';
    message = 'Straightening the board…';

    try {
      const cv = await loadOpenCv();
      const side = warpSide(19);
      let active = current;
      let warped = warpBoard(cv, imageData, active, side);
      let snapped = snapCorners(warped, active, side);
      if (snapped && !snapWithinReach(snapped, active, imageData.width, imageData.height)) {
        snapped = null;
      }
      if (!snapped) {
        const framed = gridFrame(imageData);
        if (framed && framed !== active) {
          active = framed;
          warped = warpBoard(cv, imageData, active, side);
          snapped = snapCorners(warped, active, side) ?? framed;
        }
      }
      if (snapped) {
        corners = snapped;
        if (snapped !== active) warped = warpBoard(cv, imageData, snapped, side);
      }
      warpedUrl = imageUrl(warped);
      try {
        const read = readBoard(warped, boardSize);
        reviewCount = read.samples
          .flat()
          .filter((sample) => sample.confidence < lowConfidenceThreshold).length;
        onRecognize(read);
        recognized = true;
        status = 'ready';
        message =
          reviewCount > 0
            ? `Read a ${read.size}×${read.size} board. Orange rings need review.`
            : `Read a ${read.size}×${read.size} board.`;
      } catch {
        recognized = false;
        reviewCount = 0;
        status = 'ready';
        message =
          'The board was straightened, but the stones could not be read. Place them on the editor.';
      }
    } catch (error) {
      status = 'error';
      message = error instanceof Error ? error.message : 'The board could not be straightened.';
    }
  }

  function snapWithinReach(
    next: Quadrilateral,
    current: Quadrilateral,
    width: number,
    height: number
  ): boolean {
    const limit = Math.max(width, height) * 0.22;
    return next.every(
      (corner, index) =>
        Math.hypot(corner.x - current[index].x, corner.y - current[index].y) <= limit
    );
  }

  function snapCorners(
    warped: ImageData,
    current: Quadrilateral,
    side: number
  ): Quadrilateral | null {
    const grid = locateGrid(warped);
    if (!grid) return null;
    if (grid.xs.at(-1)! - grid.xs[0] < side * 0.5 || grid.ys.at(-1)! - grid.ys[0] < side * 0.5) {
      return null;
    }
    const outline = orderCorners(
      gridOutline(grid).map((point) => mapFromSquare(current, side, point))
    );
    return isSelfIntersecting(outline) ? null : outline;
  }

  function realign() {
    status = 'ready';
    message =
      'Drag each circle onto a corner of the wooden board, just outside the last grid line. Then choose Re-detect.';
    document
      .getElementById('board-alignment')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function imageUrl(image: ImageData): string {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('The board could not be straightened.');
    context.putImageData(image, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.92);
  }
</script>

<section class="photo" id="board-alignment" aria-label="Photo alignment">
  <label class="file">
    Board photo
    <input type="file" accept="image/*" capture="environment" onchange={choosePhoto} />
  </label>
  <p class="help">
    Put each circle on a corner of the wooden board, just outside the last grid line. Keep the table
    outside the outline. The photo stays on this device.
  </p>

  {#if message}
    <p
      class="status"
      class:error={status === 'error'}
      role={status === 'error' ? 'alert' : 'status'}
    >
      {message}
    </p>
  {/if}

  {#if previewUrl && corners}
    <CornerEditor
      imageUrl={previewUrl}
      width={imageWidth}
      height={imageHeight}
      {corners}
      onchange={(next) => (corners = next)}
    />
    <div class="actions">
      <button class="straighten" type="button" onclick={straighten} disabled={status === 'working'}>
        {warpedUrl ? 'Re-detect' : 'Straighten board'}
      </button>
      <button class="straighten" type="button" onclick={realign} disabled={status === 'working'}>
        Re-align
      </button>
    </div>
  {/if}

  {#if warpedUrl}
    <figure>
      <img src={warpedUrl} alt="Straightened board" />
      <figcaption>
        {#if recognized}
          Stones from the photo are on the editor.
          {#if reviewCount > 0}
            Orange rings need review.
          {/if}
        {:else}
          Straightened preview. The stones could not be read, so place them on the editor.
        {/if}
      </figcaption>
    </figure>
  {/if}
</section>

<style>
  .photo {
    margin-bottom: 1.25rem;
  }

  .file {
    display: grid;
    gap: 0.35rem;
    font-weight: 700;
  }

  input,
  .straighten {
    font: inherit;
  }

  input,
  .straighten {
    min-height: 2.75rem;
    border: 1px solid #8c7656;
    border-radius: 0.5rem;
    background: #fffdf8;
    color: #241c12;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.25rem;
  }

  .straighten {
    margin-top: 0;
    padding: 0 1rem;
    font-weight: 700;
    cursor: pointer;
  }

  .straighten:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .help,
  .status,
  figcaption {
    color: #5f5547;
    line-height: 1.45;
  }

  .help,
  .status {
    margin: 0.5rem 0 0;
  }

  .error {
    color: #8a3b12;
    font-weight: 700;
  }

  figure {
    margin: 1rem 0 0;
  }

  img {
    display: block;
    width: min(100%, 24rem);
    height: auto;
    border-radius: 0.5rem;
  }

  figcaption {
    margin-top: 0.4rem;
  }

  input:focus-visible,
  .straighten:focus-visible {
    outline: 3px solid #1872c9;
    outline-offset: 2px;
  }
</style>
