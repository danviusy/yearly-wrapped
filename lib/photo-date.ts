/**
 * Photo dates are clock times with no time zone, written "2026-12-31T23:58",
 * the same form a datetime picker uses.
 */

const WALL_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/;

function toUtcMillis(value: string) {
  const m = WALL_TIME.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1, 6).map(Number);
  const ms = Date.UTC(y, mo - 1, d, h, mi);
  const back = new Date(ms);
  // Rejects impossible dates such as 31 February.
  if (back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d || h > 23 || mi > 59) {
    return null;
  }
  return ms;
}

/** Returns a clean "YYYY-MM-DDTHH:mm" or null if the value is not a sane photo date. */
export function cleanTakenAt(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const ms = toUtcMillis(value);
  if (ms === null) return null;
  const year = new Date(ms).getUTCFullYear();
  // Allow two days ahead: the guest may be in a time zone ahead of the server.
  if (year < 1990 || ms > Date.now() + 2 * 86_400_000) return null;
  return value.slice(0, 16);
}

/** "31 Dec 2026, 23:58" */
export function formatTakenAt(value: string | null) {
  const ms = value ? toUtcMillis(value) : null;
  if (ms === null) return null;
  return new Date(ms).toLocaleString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** The current clock time in the browser, for a datetime picker's max. */
export function localNow() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

/**
 * Reads the date a JPEG was taken from its embedded camera data (EXIF).
 * Returns "YYYY-MM-DDTHH:mm", or null when the file has none: screenshots,
 * photos saved from chat apps and most non-JPEG files don't.
 */
export async function readTakenAt(file: Blob): Promise<string | null> {
  try {
    const view = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (view.getUint16(0) !== 0xffd8) return null;

    // Walk the JPEG segments to the EXIF block.
    let offset = 2;
    while (offset + 4 <= view.byteLength) {
      const marker = view.getUint16(offset);
      const size = view.getUint16(offset + 2);
      if (marker === 0xffe1 && view.getUint32(offset + 4) === 0x45786966) {
        return cleanTakenAt(readExifDate(view, offset + 10));
      }
      if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) return null;
      offset += 2 + size;
    }
    return null;
  } catch {
    return null;
  }
}

function readExifDate(view: DataView, tiff: number): string | null {
  const little = view.getUint16(tiff) === 0x4949;
  const u16 = (o: number) => view.getUint16(o, little);
  const u32 = (o: number) => view.getUint32(o, little);

  /** Finds a tag in a directory and returns the position of its 12-byte entry. */
  const find = (dir: number, tag: number) => {
    const count = u16(dir);
    for (let i = 0; i < count; i++) {
      const entry = dir + 2 + i * 12;
      if (u16(entry) === tag) return entry;
    }
    return null;
  };
  const text = (entry: number | null) => {
    if (entry === null) return null;
    const start = tiff + u32(entry + 8);
    let out = "";
    for (let i = 0; i < 19; i++) out += String.fromCharCode(view.getUint8(start + i));
    // "2026:12:31 23:58:01" -> "2026-12-31T23:58"
    const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/.exec(out);
    return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` : null;
  };

  const main = tiff + u32(tiff + 4);
  const exifPointer = find(main, 0x8769);
  if (exifPointer !== null) {
    const exif = tiff + u32(exifPointer + 8);
    // Date taken, then date digitised.
    const taken = text(find(exif, 0x9003)) ?? text(find(exif, 0x9004));
    if (taken) return taken;
  }
  // Last resort: the file's own date field, which editing software may change.
  return text(find(main, 0x0132));
}
