const THUMBNAIL_SIZE = 320;

/** A small PNG data URL of the paper, for the gallery list. */
export function makeThumbnail(paper: HTMLCanvasElement): string {
  const canvas = document.createElement("canvas");
  canvas.width = THUMBNAIL_SIZE;
  canvas.height = THUMBNAIL_SIZE;
  canvas
    .getContext("2d")
    ?.drawImage(paper, 0, 0, THUMBNAIL_SIZE, THUMBNAIL_SIZE);
  return canvas.toDataURL("image/png");
}
