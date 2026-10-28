import type { CV } from '@techstark/opencv-js';
import type { Quadrilateral } from './geometry/quad';
import { usingMats } from './opencv';

export function warpBoard(
  cv: CV,
  image: ImageData,
  corners: Quadrilateral,
  side: number
): ImageData {
  return usingMats((track) => {
    const source = track(cv.matFromImageData(image));
    const sourcePoints = track(pointMatrix(cv, corners));
    const destinationPoints = track(
      cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, side, 0, side, side, 0, side])
    );
    const transform = track(cv.getPerspectiveTransform(sourcePoints, destinationPoints));
    const warped = track(new cv.Mat());
    cv.warpPerspective(source, warped, transform, new cv.Size(side, side));

    return new ImageData(new Uint8ClampedArray(warped.data), warped.cols, warped.rows);
  });
}

function pointMatrix(cv: CV, corners: Quadrilateral) {
  return cv.matFromArray(
    4,
    1,
    cv.CV_32FC2,
    corners.flatMap((corner) => [corner.x, corner.y])
  );
}
