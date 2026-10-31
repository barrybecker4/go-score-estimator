import type { Stone } from '#lib/go/types';
import { median } from './lightness';
import { deltaLPercentile } from './normalize';

export type ClusterPoint = {
  deltaL: number;
  deltaChroma: number;
};

export type ClusterLabel = {
  stone: Stone;
  confidence: number;
};

// A color difference should outweigh a small lightness gap, so a pale stone
// does not join the wood just because a bright stone sits farther up the L* axis.
const chromaScale = 2;
// A stone seed that lands on the wood is a missing color, not a third cluster.
const emptyClusterDistance = 10;
// Paper is already light, so a white stone may sit only this far above it in L*.
// Numbered diagram stones often clear the ink and land only a few L* above wood,
// but they still leave the wood in chroma.
const paleStoneLightness = 8;
const paleStoneChroma = 12;
const iterations = 16;

type Centroid = ClusterPoint;

export function clusterStones(points: readonly ClusterPoint[]): ClusterLabel[] {
  if (points.length === 0) return [];
  let centroids = seeds(points);
  let membership = assign(points, centroids);
  for (let step = 0; step < iterations; step += 1) {
    centroids = centroids.map((centroid, index) => meanOf(points, membership, index) ?? centroid);
    const next = assign(points, centroids);
    const settled = next.every((value, index) => value === membership[index]);
    membership = next;
    if (settled) break;
  }
  const groups = collapse(centroids, membership);
  return points.map((point) => ({
    stone: groups.stoneFor(point),
    confidence: confidence(point, groups.centroids)
  }));
}

function seeds(points: readonly ClusterPoint[]): Centroid[] {
  const levels = points.map((point) => point.deltaL);
  const blackL = deltaLPercentile(levels, 0);
  const whiteL = deltaLPercentile(levels, 1);
  return [
    { deltaL: 0, deltaChroma: 0 },
    { deltaL: blackL, deltaChroma: chromaAt(points, (point) => point.deltaL <= blackL) },
    { deltaL: whiteL, deltaChroma: chromaAt(points, (point) => point.deltaL >= whiteL) }
  ];
}

function chromaAt(
  points: readonly ClusterPoint[],
  choose: (point: ClusterPoint) => boolean
): number {
  const chosen = points.filter(choose);
  return median((chosen.length > 0 ? chosen : points).map((point) => point.deltaChroma));
}

function assign(points: readonly ClusterPoint[], centroids: readonly Centroid[]): number[] {
  return points.map((point) => {
    let best = 0;
    let bestDistance = scaledDistance(point, centroids[0]);
    for (let index = 1; index < centroids.length; index += 1) {
      const next = scaledDistance(point, centroids[index]);
      if (next < bestDistance) {
        best = index;
        bestDistance = next;
      }
    }
    return best;
  });
}

function meanOf(
  points: readonly ClusterPoint[],
  membership: readonly number[],
  index: number
): Centroid | null {
  let count = 0;
  let deltaL = 0;
  let deltaChroma = 0;
  for (let point = 0; point < points.length; point += 1) {
    if (membership[point] !== index) continue;
    count += 1;
    deltaL += points[point].deltaL;
    deltaChroma += points[point].deltaChroma;
  }
  if (count === 0) return null;
  return { deltaL: deltaL / count, deltaChroma: deltaChroma / count };
}

function collapse(
  centroids: readonly Centroid[],
  membership: readonly number[]
): { centroids: Centroid[]; stoneFor: (point: ClusterPoint) => Stone } {
  const groups = centroids
    .map((centroid, index) => ({
      centroid,
      count: membership.filter((member) => member === index).length
    }))
    .filter((group) => group.count > 0);
  const origin = { deltaL: 0, deltaChroma: 0 };
  const nearest = groups.reduce((best, group) =>
    plainDistance(group.centroid, origin) < plainDistance(best.centroid, origin) ? group : best
  );
  const wood =
    nearest && plainDistance(nearest.centroid, origin) <= emptyClusterDistance
      ? nearest.centroid
      : null;
  const kept = groups.filter((group) => {
    if (!wood || group.centroid === wood) return !wood;
    if (group.centroid.deltaL - wood.deltaL >= paleStoneLightness) return true;
    if (group.centroid.deltaChroma - (wood.deltaChroma ?? 0) >= paleStoneChroma) return true;
    return plainDistance(group.centroid, wood) > emptyClusterDistance;
  });
  const labeled = kept.map((group) => ({
    centroid: group.centroid,
    stone: stoneOf(group.centroid, wood)
  }));
  const finalCentroids = [...(wood ? [wood] : []), ...labeled.map((group) => group.centroid)];
  return {
    centroids: finalCentroids,
    stoneFor(point) {
      if (labeled.length === 0) return null;
      let best = labeled[0];
      let bestDistance = scaledDistance(point, best.centroid);
      for (const group of labeled.slice(1)) {
        const next = scaledDistance(point, group.centroid);
        if (next < bestDistance) {
          best = group;
          bestDistance = next;
        }
      }
      const woodDistance = wood ? scaledDistance(point, wood) : Number.POSITIVE_INFINITY;
      if (woodDistance <= bestDistance) return null;
      // High chroma above the wood is a pale white stone when the white seed
      // collapsed into wood on numbered diagrams.
      const hasWhite = labeled.some((group) => group.stone === 'white');
      if (
        !hasWhite &&
        best.stone === 'black' &&
        point.deltaL >= (wood?.deltaL ?? 0) - 1 &&
        point.deltaChroma >= paleStoneChroma
      ) {
        return 'white';
      }
      return best.stone;
    }
  };
}

function stoneOf(centroid: Centroid, wood: Centroid | null): Stone {
  const level = wood?.deltaL ?? 0;
  return centroid.deltaL < level ? 'black' : 'white';
}

function confidence(point: ClusterPoint, centroids: readonly Centroid[]): number {
  if (centroids.length <= 1) return 1;
  const distances = centroids
    .map((centroid) => scaledDistance(point, centroid))
    .sort((a, b) => a - b);
  const nearest = distances[0];
  const second = distances[1];
  return second / (nearest + second);
}

function scaledDistance(left: Centroid, right: Centroid): number {
  return Math.hypot(
    left.deltaL - right.deltaL,
    chromaScale * (left.deltaChroma - right.deltaChroma)
  );
}

function plainDistance(left: Centroid, right: Centroid): number {
  return Math.hypot(left.deltaL - right.deltaL, left.deltaChroma - right.deltaChroma);
}
