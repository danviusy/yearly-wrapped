import sharp from "sharp";

/** Longest side, in pixels, of a stored photo. */
export const MAX_EDGE = 2560;
const QUALITY = 82;

export type StoredPhoto = { data: Buffer; contentType: "image/jpeg" };

/**
 * Turns an uploaded photo into what is kept: a JPEG no larger than 2560px on
 * its long side, turned the right way up, with the hidden camera details
 * (location, device) left out.
 *
 * Runs on the server for every photo, so nothing is kept uncompressed even if
 * the browser could not shrink it first. Throws if the file cannot be read as
 * an image.
 */
export async function compressForStorage(input: Buffer): Promise<StoredPhoto> {
  const meta = await sharp(input).metadata();

  const output = await sharp(input)
    .rotate() // apply the camera's orientation, which is then dropped with the rest
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" }) // JPEG has no transparency
    .jpeg({ quality: QUALITY, mozjpeg: true })
    .toBuffer();

  // A photo the browser already shrank is a plain, small JPEG. Saving it a
  // second time would only cost quality, so keep it when that gains nothing.
  const alreadyCompressed =
    meta.format === "jpeg" &&
    Math.max(meta.width ?? Infinity, meta.height ?? Infinity) <= MAX_EDGE &&
    !meta.exif &&
    !meta.xmp &&
    !meta.iptc &&
    (meta.orientation ?? 1) === 1 &&
    output.length >= input.length;

  return { data: alreadyCompressed ? input : output, contentType: "image/jpeg" };
}
