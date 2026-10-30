import { describe, expect, it } from 'vitest';
import { ridgeScores, smooth, thinPeaks } from './ridges';

function grayImage(width: number, height: number, value: number): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    data[index * 4] = value;
    data[index * 4 + 1] = value;
    data[index * 4 + 2] = value;
    data[index * 4 + 3] = 255;
  }
  return { width, height, data, colorSpace: 'srgb' } as ImageData;
}

function paintColumn(image: ImageData, x: number, value: number) {
  for (let y = 0; y < image.height; y += 1) {
    const offset = (y * image.width + x) * 4;
    image.data[offset] = value;
    image.data[offset + 1] = value;
    image.data[offset + 2] = value;
  }
}

function paintRow(image: ImageData, y: number, value: number) {
  for (let x = 0; x < image.width; x += 1) {
    const offset = (y * image.width + x) * 4;
    image.data[offset] = value;
    image.data[offset + 1] = value;
    image.data[offset + 2] = value;
  }
}

describe('ridgeScores', () => {
  it('scores a vertical line on x and a horizontal line on y', () => {
    const verticalImage = grayImage(40, 24, 140);
    paintColumn(verticalImage, 18, 40);
    const horizontalImage = grayImage(40, 24, 140);
    paintRow(horizontalImage, 9, 40);

    const vertical = ridgeScores(verticalImage, 'x');
    const horizontal = ridgeScores(horizontalImage, 'y');

    expect(vertical[18]).toBe(verticalImage.height);
    expect(vertical[10]).toBe(0);
    expect(horizontal[9]).toBe(horizontalImage.width);
    expect(horizontal[4]).toBe(0);
  });

  it('ignores a line that is only ten levels darker than the wood', () => {
    const image = grayImage(40, 16, 100);
    paintColumn(image, 12, 90);

    expect(ridgeScores(image, 'x')[12]).toBe(0);
  });

  it('scores a line on a dark board when the absolute gap is under ten', () => {
    const image = grayImage(40, 16, 28);
    paintColumn(image, 12, 20);

    expect(ridgeScores(image, 'x')[12]).toBe(image.height);
  });

  it('ignores a near-black stripe', () => {
    const image = grayImage(40, 16, 140);
    paintColumn(image, 12, 0);

    expect(ridgeScores(image, 'x')[12]).toBe(0);
    paintColumn(image, 12, 13);
    expect(ridgeScores(image, 'x')[12]).toBe(image.height);
  });

  it('counts a line only inside the search region', () => {
    const image = grayImage(30, 20, 150);
    paintColumn(image, 8, 30);
    const outside = { left: 0, top: 0, right: 4, bottom: 19 };
    const inside = { left: 6, top: 0, right: 12, bottom: 19 };

    expect(ridgeScores(image, 'x', outside)[8]).toBe(0);
    expect(ridgeScores(image, 'x', inside)[8]).toBe(image.height);
  });
});

describe('thinPeaks', () => {
  it('keeps a spike and removes a flat raised band', () => {
    const scores = new Float64Array(80).fill(2);
    scores[40] = 30;

    const thinned = thinPeaks(scores);

    expect(thinned[40]).toBeGreaterThan(20);
    expect(thinned[10]).toBe(0);
    expect(thinned).toHaveLength(scores.length);
  });

  it('leaves a one-sample profile unchanged when it is already non-negative', () => {
    expect(Array.from(thinPeaks(new Float64Array([6])))).toEqual([6]);
  });
});

describe('smooth', () => {
  it('keeps a symmetric spike at the same index', () => {
    const smoothed = smooth(new Float64Array([0, 0, 8, 0, 0]));

    expect(Array.from(smoothed)).toEqual([0, 2, 4, 2, 0]);
  });

  it('smooths a single sample to itself', () => {
    expect(Array.from(smooth(new Float64Array([5])))).toEqual([5]);
    expect(smooth(new Float64Array(0))).toHaveLength(0);
  });
});
