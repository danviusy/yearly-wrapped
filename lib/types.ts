export type DriveStatus = "pending" | "synced" | "failed" | "skipped";

export type Album = {
  id: string;
  host_id: string;
  name: string;
  max_photos: number;
  share_token: string;
  drive_folder_id: string | null;
  /** True: photos go in a subfolder per guest inside the album folder. */
  drive_per_person: boolean;
  /** The photo table (CSV) the app keeps up to date in the Drive folder. */
  drive_table_file_id: string | null;
  is_open: boolean;
  created_at: string;
};

export type Photo = {
  id: string;
  storage_path: string;
  /** Clock time the photo was taken, e.g. "2026-12-31T23:58:00". No time zone. */
  taken_at: string | null;
  caption: string | null;
  /** File name in Google Drive, once copied there. */
  drive_file_name: string | null;
  drive_status: DriveStatus;
  drive_error: string | null;
};

export type Submission = {
  id: string;
  guest_name: string;
  created_at: string;
  photos: Photo[];
};

export const PHOTO_BUCKET = "photos";
export const MAX_PHOTOS_CEILING = 10;
export const MAX_CAPTION_LENGTH = 200;
export const MAX_FILE_BYTES = 15 * 1024 * 1024;

/** Image types the bucket accepts, mapped to the file extension we store. */
export const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};
