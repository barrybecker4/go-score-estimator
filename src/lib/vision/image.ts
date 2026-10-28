import { fittedSize } from './geometry/quad';

export function imageFileError(file: File): string | null {
  if (!file.type.startsWith('image/')) return 'Choose an image file.';
  return null;
}

export async function decodePhoto(
  file: File
): Promise<{ imageData: ImageData; previewUrl: string }> {
  const invalid = imageFileError(file);
  if (invalid) throw new Error(invalid);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This image could not be opened. Choose a different photo.');
  }

  try {
    const fitted = fittedSize(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = fitted.width;
    canvas.height = fitted.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This image could not be opened. Choose a different photo.');

    context.drawImage(bitmap, 0, 0, fitted.width, fitted.height);
    return {
      imageData: context.getImageData(0, 0, fitted.width, fitted.height),
      previewUrl: canvas.toDataURL('image/jpeg', 0.92)
    };
  } finally {
    bitmap.close();
  }
}
