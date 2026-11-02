import { mapFromSquare } from '../geometry/homography';
import { orderCorners, type ImagePoint, type Quadrilateral } from '../geometry/quad';
import { locateGrid } from './locate';
import { gridOutline } from './outline';

const previewWidth = 480;

type RidgePoint = { x: number; y: number };

export function latticeCorners(image: ImageData): Quadrilateral | null {
  const scale = Math.min(1, previewWidth / Math.max(image.width, image.height));
  const preview =
    scale === 1 ? image : scaleImage(image, Math.max(1, Math.round(image.width * scale)));
  const ridges = ridgePixels(preview);
  if (ridges.length < 80) return null;

  const hull = hullQuad(ridges);
  if (!hull) return null;
  let rough: Quadrilateral = padOutline(hull, preview.width, preview.height, 0.16);

  // Refine: warp, fit an axis-aligned lattice, map the outline back.
  for (let round = 0; round < 3; round += 1) {
    const side = 320;
    const current = rough;
    const warped = warpPreview(preview, current, side);
    const grid = locateGrid(warped, undefined, { sharePeriod: true }) ?? locateGrid(warped);
    if (!grid || grid.xs.length < 2 || grid.ys.length < 2) {
      if (round === 0) return null;
      break;
    }
    rough = orderCorners(gridOutline(grid).map((point) => mapFromSquare(current, side, point)));
  }

  if (scale === 1) return rough;
  return orderCorners(
    rough.map((point) => ({
      x: point.x / scale,
      y: point.y / scale
    }))
  );
}

function ridgePixels(image: ImageData): RidgePoint[] {
  const points: RidgePoint[] = [];
  const gap = Math.max(2, Math.round(Math.min(image.width, image.height) / 90));
  const step = Math.max(1, Math.round(Math.min(image.width, image.height) / 240));
  for (let y = gap; y < image.height - gap; y += step) {
    for (let x = gap; x < image.width - gap; x += step) {
      const gx = luma(image, x + 1, y) - luma(image, x - 1, y);
      const gy = luma(image, x, y + 1) - luma(image, x, y - 1);
      const magnitude = Math.hypot(gx, gy);
      if (magnitude < 4) continue;
      const nx = gx / magnitude;
      const ny = gy / magnitude;
      const center = luma(image, x, y);
      const before = luma(image, x - nx * gap, y - ny * gap);
      const after = luma(image, x + nx * gap, y + ny * gap);
      const darker = Math.min(before, after);
      const brighter = Math.max(before, after);
      const contrast = darker - center;
      if (contrast < 8 && !(brighter < 40 && contrast >= 5)) continue;
      if (contrast / Math.max(darker, 1) < 0.12) continue;
      if (center <= 10) continue;
      if (before - center < 5 || after - center < 5) continue;
      points.push({ x, y });
    }
  }
  return points;
}

function hullQuad(points: RidgePoint[]): Quadrilateral | null {
  const hull = convexHull(points);
  if (hull.length < 4) return null;
  // Diagonal extremes of the hull are the grid's outer corners.
  let topLeft = hull[0];
  let topRight = hull[0];
  let bottomRight = hull[0];
  let bottomLeft = hull[0];
  for (const point of hull) {
    if (point.x + point.y < topLeft.x + topLeft.y) topLeft = point;
    if (-point.x + point.y < -topRight.x + topRight.y) topRight = point;
    if (point.x + point.y > bottomRight.x + bottomRight.y) bottomRight = point;
    if (point.x - point.y < bottomLeft.x - bottomLeft.y) bottomLeft = point;
  }
  const corners = [topLeft, topRight, bottomRight, bottomLeft];
  const unique = new Set(corners.map((point) => `${point.x},${point.y}`));
  if (unique.size < 4) return null;
  return orderCorners(corners);
}

function convexHull(points: RidgePoint[]): ImagePoint[] {
  const unique = points
    .slice()
    .sort((left, right) => (left.x === right.x ? left.y - right.y : left.x - right.x));
  if (unique.length < 3) return unique;

  const cross = (origin: ImagePoint, a: ImagePoint, b: ImagePoint) =>
    (a.x - origin.x) * (b.y - origin.y) - (a.y - origin.y) * (b.x - origin.x);

  const lower: ImagePoint[] = [];
  for (const point of unique) {
    while (
      lower.length >= 2 &&
      cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0
    ) {
      lower.pop();
    }
    lower.push(point);
  }
  const upper: ImagePoint[] = [];
  for (let index = unique.length - 1; index >= 0; index -= 1) {
    const point = unique[index];
    while (
      upper.length >= 2 &&
      cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0
    ) {
      upper.pop();
    }
    upper.push(point);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function padOutline(
  corners: Quadrilateral,
  width: number,
  height: number,
  amount: number
): Quadrilateral {
  const center = {
    x: (corners[0].x + corners[1].x + corners[2].x + corners[3].x) / 4,
    y: (corners[0].y + corners[1].y + corners[2].y + corners[3].y) / 4
  };
  return orderCorners(
    corners.map((corner) => ({
      x: Math.max(0, Math.min(width - 1, center.x + (corner.x - center.x) * (1 + amount))),
      y: Math.max(0, Math.min(height - 1, center.y + (corner.y - center.y) * (1 + amount)))
    }))
  );
}

function warpPreview(image: ImageData, corners: Quadrilateral, side: number): ImageData {
  const data = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const source = mapFromSquare(corners, side, { x, y });
      const sx = Math.max(0, Math.min(image.width - 1, Math.round(source.x)));
      const sy = Math.max(0, Math.min(image.height - 1, Math.round(source.y)));
      const from = (sy * image.width + sx) * 4;
      data.set(image.data.subarray(from, from + 4), (y * side + x) * 4);
    }
  }
  if (typeof ImageData !== 'undefined') return new ImageData(data, side, side);
  return { width: side, height: side, data, colorSpace: 'srgb' } as ImageData;
}

function scaleImage(image: ImageData, width: number): ImageData {
  const height = Math.max(1, Math.round((image.height * width) / image.width));
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sourceX = Math.min(image.width - 1, Math.round((x * image.width) / width));
      const sourceY = Math.min(image.height - 1, Math.round((y * image.height) / height));
      const from = (sourceY * image.width + sourceX) * 4;
      data.set(image.data.subarray(from, from + 4), (y * width + x) * 4);
    }
  }
  if (typeof ImageData !== 'undefined') return new ImageData(data, width, height);
  return { width, height, data, colorSpace: 'srgb' } as ImageData;
}

function luma(image: ImageData, x: number, y: number): number {
  const px = Math.max(0, Math.min(image.width - 1, Math.round(x)));
  const py = Math.max(0, Math.min(image.height - 1, Math.round(y)));
  const offset = (py * image.width + px) * 4;
  return (
    image.data[offset] * 0.2126 + image.data[offset + 1] * 0.7152 + image.data[offset + 2] * 0.0722
  );
}
