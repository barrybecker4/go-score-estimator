<script lang="ts">
  import type { BoardSize } from '#lib/go/types';
  import { detectBoardCorners } from '#lib/vision/corners';
  import { warpSide, type Quadrilateral } from '#lib/vision/geometry';
  import { decodePhoto } from '#lib/vision/image';
  import { loadOpenCv } from '#lib/vision/opencv';
  import { warpBoard } from '#lib/vision/warp';
  import CornerEditor from './CornerEditor.svelte';

  let { boardSize }: { boardSize: BoardSize } = $props();

  let status = $state<'idle' | 'working' | 'ready' | 'error'>('idle');
  let message = $state('');
  let previewUrl = $state('');
  let corners = $state<Quadrilateral | null>(null);
  let confident = $state(false);
  let warpedUrl = $state('');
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
      corners = detected.corners;
      confident = detected.confident;
      status = 'ready';
      message = detected.confident
        ? 'Board outline found. Drag a corner if it needs correction.'
        : 'The board outline was uncertain. Drag the corners onto the board.';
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
      const side = warpSide(boardSize);
      const warped = warpBoard(cv, imageData, current, side);
      warpedUrl = imageUrl(warped);
      status = 'ready';
      message = confident
        ? 'Board outline found. Drag a corner if it needs correction.'
        : 'The board outline was uncertain. Drag the corners onto the board.';
    } catch (error) {
      status = 'error';
      message = error instanceof Error ? error.message : 'The board could not be straightened.';
    }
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

<section class="photo" aria-label="Photo alignment">
  <label class="file">
    Board photo
    <input type="file" accept="image/*" capture="environment" onchange={choosePhoto} />
  </label>
  <p class="help">Use the camera or choose a photo. The outline stays on this device.</p>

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
    <button class="straighten" type="button" onclick={straighten} disabled={status === 'working'}>
      Straighten board
    </button>
  {/if}

  {#if warpedUrl}
    <figure>
      <img src={warpedUrl} alt="Straightened board" />
      <figcaption>
        Straightened for a {boardSize}×{boardSize} board. Place the stones on the editor below to score
        the game.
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

  .straighten {
    margin-top: 0.25rem;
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
