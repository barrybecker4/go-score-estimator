export function rgbAt(
  image: ImageData,
  x: number,
  y: number
): { red: number; green: number; blue: number } {
  const offset = (y * image.width + x) * 4;
  return {
    red: image.data[offset],
    green: image.data[offset + 1],
    blue: image.data[offset + 2]
  };
}
