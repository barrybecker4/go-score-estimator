export function loupeEdge(
  handle: { x: number; y: number },
  stage: { width: number; height: number },
  loupeSize = 96,
  clearance = 140
): 'top' | 'bottom' {
  const topSpot = { x: stage.width / 2, y: loupeSize / 2 };
  const dx = handle.x - topSpot.x;
  const dy = handle.y - topSpot.y;
  return Math.hypot(dx, dy) <= clearance ? 'bottom' : 'top';
}
