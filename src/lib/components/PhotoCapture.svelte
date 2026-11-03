<script lang="ts">
  import type { BoardSize } from '#lib/go/types';
  import { alignPhoto } from '#lib/vision/board/align';
  import { detectBoardCorners } from '#lib/vision/board/detect';
  import { straightenedSide, type Quadrilateral } from '#lib/vision/geometry/quad';
  import { decodePhoto } from '#lib/vision/image';
  import { loadOpenCv } from '#lib/vision/opencv';
  import { lowConfidenceThreshold, readBoard, type StoneSample } from '#lib/vision/stones/classify';
  import { loadStoneModel, readBoardWithModel } from '#lib/vision/stones/model';
  import { cornersDownloadName, formatSavedCorners } from '#lib/vision/saved-corners';
  import { warpBoard } from '#lib/vision/warp';
  import CornerEditor from './CornerEditor.svelte';

  let {
    boardSize,
    enabled = true,
    view = 'capture',
    resetToken = 0,
    confidenceThreshold = lowConfidenceThreshold,
    onRecognize = () => {},
    onPhotoChange = () => {},
    onCornersChange = () => {}
  }: {
    boardSize: BoardSize;
    enabled?: boolean;
    view?: 'capture' | 'align' | 'preview' | 'closed';
    resetToken?: number;
    confidenceThreshold?: number;
    onRecognize?: (recognition: { samples: StoneSample[][]; size: BoardSize }) => void;
    onPhotoChange?: (loaded: boolean) => void;
    onCornersChange?: () => void;
  } = $props();

  let status = $state<'idle' | 'working' | 'ready' | 'error'>('idle');
  let message = $state('');
  let previewUrl = $state('');
  let corners = $state<Quadrilateral | null>(null);
  let warpedUrl = $state('');
  let reviewCount = $state(0);
  let imageWidth = $state(0);
  let imageHeight = $state(0);
  let imageData: ImageData | null = null;
  let photoFileName = '';
  let appliedReset = 0;

  $effect(() => {
    if (resetToken === appliedReset) return;
    appliedReset = resetToken;
    if (resetToken === 0) return;
    clearPhoto();
  });

  function clearPhoto() {
    imageData = null;
    previewUrl = '';
    corners = null;
    warpedUrl = '';
    reviewCount = 0;
    imageWidth = 0;
    imageHeight = 0;
    photoFileName = '';
    status = 'idle';
    message = '';
    onPhotoChange(false);
  }

  async function choosePhoto(event: Event) {
    const input = event.currentTarget;
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!enabled) return;

    status = 'working';
    message = 'Reading photo…';
    warpedUrl = '';
    reviewCount = 0;
    corners = null;
    photoFileName = file.name;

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
      const aligned = alignPhoto(photo.imageData, detected);
      corners = aligned.corners;
      status = 'ready';
      onPhotoChange(true);
      message = aligned.found
        ? 'Check the outline, then choose Read stones.'
        : 'Drag each circle onto a corner of the wooden board, just outside the last grid line. Then choose Read stones.';
    } catch (error) {
      imageData = null;
      previewUrl = '';
      corners = null;
      status = 'error';
      onPhotoChange(false);
      message =
        error instanceof Error
          ? error.message
          : 'This image could not be opened. Choose a different photo.';
    }
  }

  export async function readStones() {
    if (!imageData || !corners) return;
    const current = corners;
    status = 'working';
    message = 'Reading stones…';

    try {
      const cv = await loadOpenCv();
      const warped = warpBoard(cv, imageData, current, straightenedSide);
      let read: { samples: StoneSample[][]; size: BoardSize };
      try {
        const model = await loadStoneModel();
        read = await readBoardWithModel(warped, boardSize, model);
      } catch {
        read = readBoard(warped, boardSize);
      }
      warpedUrl = imageUrl(warped);
      reviewCount = read.samples
        .flat()
        .filter((sample) => sample.confidence < confidenceThreshold).length;
      onRecognize(read);
      status = 'ready';
      message =
        reviewCount > 0
          ? `Read a ${read.size}×${read.size} board. Orange rings need review.`
          : `Read a ${read.size}×${read.size} board.`;
    } catch (error) {
      status = 'error';
      message = error instanceof Error ? error.message : 'The board could not be read.';
    }
  }

  export function saveCorners() {
    if (!corners) return;
    const filename = cornersDownloadName(photoFileName);
    const blob = new Blob([formatSavedCorners(corners, imageWidth, imageHeight)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
    status = 'ready';
    message = `Downloaded ${filename}. Move it next to that fixture photo.`;
  }

  function updateCorners(next: Quadrilateral) {
    corners = next;
    onCornersChange();
  }

  function imageUrl(image: ImageData): string {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('The board could not be read.');
    context.putImageData(image, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.92);
  }
</script>

{#if view !== 'closed'}
  <section
    class="photo"
    id="board-alignment"
    aria-label={view === 'preview' ? 'Straightened board photo' : 'Photo alignment'}
  >
    {#if view === 'capture'}
      <label class="file" class:disabled={!enabled}>
        Board photo
        <input
          type="file"
          accept="image/*"
          capture="environment"
          disabled={!enabled}
          onchange={choosePhoto}
        />
      </label>
      <p class="help">
        {#if enabled}
          Choose a photo of a finished board, or place the stones yourself. The photo stays on this
          device.
        {:else}
          Choose a board size first. Then take or upload a photo, or place the stones yourself.
        {/if}
      </p>
    {:else if view === 'align'}
      <p class="help">
        Put each circle on a corner of the wooden board, just outside the last grid line. Keep the
        table outside the outline. Then choose Read stones.
      </p>
    {/if}

    {#if message && view !== 'preview'}
      <p
        class="status"
        class:error={status === 'error'}
        role={status === 'error' ? 'alert' : 'status'}
      >
        {message}
      </p>
    {/if}

    {#if view === 'align' && previewUrl && corners}
      <CornerEditor
        imageUrl={previewUrl}
        width={imageWidth}
        height={imageHeight}
        {corners}
        onchange={updateCorners}
      />
    {/if}

    {#if (view === 'align' || view === 'preview') && warpedUrl}
      <figure>
        <img src={warpedUrl} alt="Straightened board" />
        <figcaption>
          {#if view === 'preview'}
            Compare this straightened board with the stones editor below.
          {:else}
            Stones from the photo are on the editor.
          {/if}
          {#if reviewCount > 0}
            Orange rings need review.
          {/if}
        </figcaption>
      </figure>
    {/if}
  </section>
{/if}

<style>
  .photo {
    margin-bottom: 1.25rem;
  }

  .file {
    display: grid;
    gap: 0.35rem;
    font-weight: 700;
  }

  .file.disabled {
    opacity: 0.55;
  }

  input {
    font: inherit;
    min-height: var(--touch-min);
    border: 1px solid var(--line);
    border-radius: var(--radius-button);
    background: var(--surface);
    color: var(--ink);
  }

  input:disabled {
    cursor: not-allowed;
  }

  .help,
  .status,
  figcaption {
    color: var(--muted);
    line-height: 1.45;
  }

  .help,
  .status {
    margin: 0.5rem 0 0;
  }

  .error {
    color: var(--check);
    font-weight: 700;
  }

  figure {
    margin: 1rem 0 0;
  }

  img {
    display: block;
    width: min(100%, 24rem);
    height: auto;
    border-radius: var(--radius-card);
  }

  figcaption {
    margin-top: 0.4rem;
  }

  input:focus-visible {
    outline: 3px solid var(--handle);
    outline-offset: 2px;
  }
</style>
