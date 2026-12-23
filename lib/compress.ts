const MAX_EDGE = 2560;
const QUALITY = 0.86;

/**
 * Shrinks a photo in the browser to at most 2560px on its long edge and
 * re-encodes it as JPEG. Phone photos drop from ~5-10 MB to ~1 MB.
 * If the browser can't decode the file (e.g. HEIC outside Safari), or the
 * result would be bigger, the original is returned untouched.
 */
export async function compressPhoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", QUALITY),
    );
    if (!blob) return file;
    // Keep the original when it is already a small JPEG.
    if (file.type === "image/jpeg" && blob.size >= file.size) return file;
    return blob;
  } catch {
    return file;
  }
}
