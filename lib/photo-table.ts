/** One line of the host's photo table, on screen and in the CSV export. */
export type PhotoTableRow = {
  /** The photo's file name in Google Drive. */
  photo: string;
  caption: string;
  /** The guest who sent it. */
  from: string;
  storagePath: string;
};

export const PHOTO_TABLE_HEADINGS = ["Photo", "Caption", "From"] as const;

export function photoTableRow(input: {
  drive_file_name: string | null;
  caption: string | null;
  storage_path: string;
  guest_name: string | null | undefined;
}): PhotoTableRow {
  return {
    photo: input.drive_file_name ?? "Not in Google Drive yet",
    caption: input.caption ?? "",
    from: input.guest_name ?? "",
    storagePath: input.storage_path,
  };
}

/** By sender, then photo name ("2026-12-31 2" before "2026-12-31 10"). */
export function sortPhotoTable(rows: PhotoTableRow[]) {
  return rows.sort(
    (a, b) =>
      a.from.localeCompare(b.from) ||
      a.photo.localeCompare(b.photo, "en", { numeric: true }) ||
      a.storagePath.localeCompare(b.storagePath),
  );
}

/**
 * One spreadsheet cell. Quotes are doubled, and text that a spreadsheet would
 * run as a formula (guests type the captions and names) is made plain text.
 */
function cell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** The table as CSV text, for the download and for the copy kept in Drive. */
export function buildPhotoCsv(rows: PhotoTableRow[]) {
  const lines = [
    PHOTO_TABLE_HEADINGS.map(cell).join(","),
    ...rows.map((r) => [r.photo, r.caption, r.from].map(cell).join(",")),
  ];
  // The leading mark tells Excel the file is UTF-8, so accents and emoji survive.
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

/** "New Years photos.csv" */
export function photoTableFileName(albumName: string) {
  return `${albumName} photos.csv`;
}
