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
    onPhotoChange?: (loaded: boolean, previewUrl?: string) => void;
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
  let detectBusy = $state(false);

  $effect(() => {
    if (resetToken === appliedReset) return;
    appliedReset = resetToken;
    if (resetToken === 0) return;
    clearPhoto();
  });

  export function clearPhoto() {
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
    detectBusy = false;
    onPhotoChange(false, '');
  }

  export async function openFile(file: File) {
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
      onPhotoChange(true, previewUrl);
      message = '';
    } catch (error) {
      imageData = null;
      previewUrl = '';
      corners = null;
      status = 'error';
      onPhotoChange(false, '');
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

  async function autoDetect() {
    if (!imageData || detectBusy) return;
    detectBusy = true;
    status = 'working';
    message = 'Finding the board…';
    try {
      const cv = await loadOpenCv();
      const detected = detectBoardCorners(cv, imageData);
      const aligned = alignPhoto(imageData, detected);
      corners = aligned.corners;
      status = 'ready';
      message = '';
      onCornersChange();
    } catch (error) {
      status = 'error';
      message = error instanceof Error ? error.message : 'The board could not be found.';
    } finally {
      detectBusy = false;
    }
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
    {#if view === 'align'}
      <div class="align-row">
        <p class="help">
          Drag each handle onto a corner of the wooden board, just outside the last line.
        </p>
        <button
          type="button"
          class="auto-detect"
          disabled={detectBusy || !corners}
          onclick={() => void autoDetect()}
        >
          Auto-detect
        </button>
      </div>
    {/if}

    {#if message && view !== 'preview' && view !== 'align'}
      <p
        class="status"
        class:error={status === 'error'}
        role={status === 'error' ? 'alert' : 'status'}
      >
        {message}
      </p>
    {/if}

    {#if view === 'align' && status === 'error' && message}
      <p class="status error" role="alert">{message}</p>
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

    {#if view === 'preview' && warpedUrl}
      <figure>
        <img src={warpedUrl} alt="Straightened board" />
        <figcaption>
          Compare this straightened board with the stones editor below.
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

  .align-row {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    margin: 0 0 12px;
  }

  .help {
    flex: 1 1 auto;
    margin: 0;
    color: var(--ink-2);
    font-size: 14px;
    line-height: 1.45;
  }

  .auto-detect {
    flex: 0 0 auto;
    height: 44px;
    padding: 0 14px;
    border: 1.5px solid var(--primary);
    border-radius: var(--radius-button);
    background: var(--surface);
    color: var(--primary);
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
  }

  .auto-detect:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  .auto-detect:focus-visible {
    outline: 3px solid var(--handle);
    outline-offset: 2px;
  }

  .status,
  figcaption {
    color: var(--muted);
    line-height: 1.45;
  }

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
</style>
