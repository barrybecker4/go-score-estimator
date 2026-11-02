import { fittedSize, quadrilateral, type Quadrilateral } from './geometry/quad';

export type SavedCornersFile = {
  corners: Quadrilateral;
  width?: number;
  height?: number;
};

export function parseSavedCorners(value: unknown): SavedCornersFile {
  if (!value || typeof value !== 'object' || !('corners' in value)) {
    throw new Error('A corners file needs a corners array of four points.');
  }
  const record = value as { corners: unknown; width?: unknown; height?: unknown };
  if (!Array.isArray(record.corners) || record.corners.length !== 4) {
    throw new Error('A corners file needs four points.');
  }
  const corners = quadrilateral(
    record.corners.map((point, index) => {
      if (!point || typeof point !== 'object') {
        throw new Error(`Corner ${index + 1} is missing.`);
      }
      const { x, y } = point as { x: unknown; y: unknown };
      if (
        typeof x !== 'number' ||
        typeof y !== 'number' ||
        !Number.isFinite(x) ||
        !Number.isFinite(y)
      ) {
        throw new Error(`Corner ${index + 1} needs finite x and y.`);
      }
      return { x, y };
    })
  );
  const width = optionalPositive(record.width);
  const height = optionalPositive(record.height);
  if ((width === undefined) !== (height === undefined)) {
    throw new Error('A corners file that names a size needs both width and height.');
  }
  return width === undefined || height === undefined ? { corners } : { corners, width, height };
}

export function formatSavedCorners(corners: Quadrilateral, width: number, height: number): string {
  const document = {
    width: Math.round(width),
    height: Math.round(height),
    corners: corners.map((corner) => ({
      x: roundHundredth(corner.x),
      y: roundHundredth(corner.y)
    }))
  };
  return `${JSON.stringify(document, null, 2)}\n`;
}

// The app places corners on the fitted preview. Fixture loaders open the full
// photo, so map those points onto the image that will be warped.
export function cornersOnImage(
  saved: SavedCornersFile,
  imageWidth: number,
  imageHeight: number
): Quadrilateral {
  const source =
    saved.width !== undefined && saved.height !== undefined
      ? { width: saved.width, height: saved.height }
      : fittedSize(imageWidth, imageHeight);
  if (source.width === imageWidth && source.height === imageHeight) return saved.corners;
  const scaleX = imageWidth / source.width;
  const scaleY = imageHeight / source.height;
  return quadrilateral(
    saved.corners.map((corner) => ({
      x: corner.x * scaleX,
      y: corner.y * scaleY
    }))
  );
}

export function cornersDownloadName(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? 'board';
  const stem = base.replace(/\.(jpe?g|png|webp|gif|heic)$/i, '');
  return `${stem || 'board'}.corners.json`;
}

function optionalPositive(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error('Corner image size needs a positive number.');
  }
  return value;
}

function roundHundredth(value: number): number {
  return Math.round(value * 100) / 100;
}
