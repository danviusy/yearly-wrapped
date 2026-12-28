import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  DriveError,
  createFolder,
  deleteFile,
  findFolder,
  getAccessToken,
  getFolder,
  listFileNames,
  replaceFileContents,
  uploadFile,
} from "@/lib/google/drive";
import {
  buildPhotoCsv,
  photoTableFileName,
  photoTableRow,
  sortPhotoTable,
} from "@/lib/photo-table";
import { PHOTO_BUCKET } from "@/lib/types";

export type SyncResult = { synced: number; failed: number; message?: string };

type PendingPhoto = {
  id: string;
  storage_path: string;
  taken_at: string | null;
  drive_status: string;
  created_at: string;
  submissions: { guest_name: string } | null;
};

/** How long a fresh "pending" photo is left alone by a manual retry. */
const IN_FLIGHT_MS = 2 * 60 * 1000;

/**
 * Copies an album's not-yet-synced photos into the host's Google Drive, under
 * <destination folder>/<album name>/, or one level deeper in a folder per
 * guest when the album is set up that way.
 *
 * `manual` is true when the host pressed Retry: brand new pending photos are
 * skipped then, because the automatic sync for them may still be running.
 */
export async function syncAlbumToDrive(
  albumId: string,
  { manual = false } = {},
): Promise<SyncResult> {
  const admin = createAdminClient();

  const { data: album } = await admin
    .from("albums")
    .select("id, host_id, name, drive_folder_id, drive_per_person")
    .eq("id", albumId)
    .single();
  if (!album) return { synced: 0, failed: 0, message: "Album not found." };

  const { data: rows } = await admin
    .from("photos")
    .select("id, storage_path, taken_at, drive_status, created_at, submissions(guest_name)")
    .eq("album_id", albumId)
    .in("drive_status", ["pending", "failed", "skipped"])
    .order("created_at");

  let photos = (rows ?? []) as unknown as PendingPhoto[];
  if (manual) {
    const cutoff = Date.now() - IN_FLIGHT_MS;
    photos = photos.filter(
      (p) => p.drive_status !== "pending" || Date.parse(p.created_at) < cutoff,
    );
  }
  if (photos.length === 0) return { synced: 0, failed: 0 };
  // Oldest photo first, so photos from the same day are numbered in order.
  photos.sort(
    (a, b) =>
      (a.taken_at ?? "9").localeCompare(b.taken_at ?? "9") ||
      a.storage_path.localeCompare(b.storage_path),
  );
  const ids = photos.map((p) => p.id);

  const { data: connection } = await admin
    .from("drive_connections")
    .select("refresh_token, root_folder_id")
    .eq("user_id", album.host_id)
    .maybeSingle();

  if (!connection?.root_folder_id) {
    await admin
      .from("photos")
      .update({ drive_status: "skipped", drive_error: null })
      .in("id", ids);
    return {
      synced: 0,
      failed: 0,
      message: "Connect Google Drive and choose a folder in Settings first.",
    };
  }

  let accessToken: string;
  let folderId: string;
  try {
    accessToken = await getAccessToken(connection.refresh_token);
    folderId = await ensureAlbumFolder(admin, accessToken, album, connection.root_folder_id);
  } catch (e) {
    const message = errorMessage(e);
    await admin
      .from("photos")
      .update({ drive_status: "failed", drive_error: message })
      .in("id", ids);
    return { synced: 0, failed: ids.length, message };
  }

  let synced = 0;
  let failed = 0;
  let lastError: string | undefined;

  // Guests with the same name share one folder. Looked up once per sync.
  const personFolders = new Map<string, Promise<string>>();
  const folderFor = (photo: PendingPhoto) => {
    if (!album.drive_per_person) return Promise.resolve(folderId);
    const guest = guestName(photo);
    let folder = personFolders.get(guest);
    if (!folder) {
      folder = findFolder(accessToken, guest, folderId).then(
        (found) => found ?? createFolder(accessToken, guest, folderId).then((f) => f.id),
      );
      personFolders.set(guest, folder);
    }
    return folder;
  };

  // Names already used in each Drive folder, fetched once per folder.
  const usedNames = new Map<string, Promise<Set<string>>>();
  const nameFor = async (photo: PendingPhoto, inFolder: string) => {
    let used = usedNames.get(inFolder);
    if (!used) {
      used = listFileNames(accessToken, inFolder).then(
        (names) => new Set(names.map((n) => n.replace(/\.[^.]+$/, ""))),
      );
      usedNames.set(inFolder, used);
    }
    const taken = await used;
    // "2026-12-31", then "2026-12-31 2", "2026-12-31 3" for more from that day.
    const base = photo.taken_at?.slice(0, 10) ?? "No date";
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
    taken.add(name);
    const ext = photo.storage_path.split(".").pop() ?? "jpg";
    return `${name}.${ext}`;
  };

  for (const photo of photos) {
    try {
      const { data: file, error } = await admin.storage
        .from(PHOTO_BUCKET)
        .download(photo.storage_path);
      if (error || !file) throw new Error(error?.message ?? "Photo file is missing.");

      const targetFolder = await folderFor(photo);
      const fileName = await nameFor(photo, targetFolder);
      const driveFileId = await uploadFile(accessToken, {
        name: fileName,
        mimeType: file.type || "application/octet-stream",
        folderId: targetFolder,
        data: file,
      });
      await admin
        .from("photos")
        .update({
          drive_status: "synced",
          drive_file_id: driveFileId,
          drive_file_name: fileName,
          drive_error: null,
        })
        .eq("id", photo.id);
      synced++;
    } catch (e) {
      lastError = errorMessage(e);
      await admin
        .from("photos")
        .update({ drive_status: "failed", drive_error: lastError })
        .eq("id", photo.id);
      failed++;
    }
  }

  // The table in Drive lists every photo, so refresh it after each batch.
  try {
    await writeDriveTable(admin, accessToken, album.id);
  } catch (e) {
    console.error("Could not update the photo table in Drive", e);
  }

  return { synced, failed, message: failed ? lastError : undefined };
}

/**
 * Brings the album's photo table in Google Drive up to date. For changes that
 * are not a new upload, such as a host removing someone's photos. Does nothing
 * when Drive is not set up for the album yet.
 */
export async function refreshDriveTable(albumId: string) {
  const admin = createAdminClient();
  const { data: album } = await admin
    .from("albums")
    .select("host_id, drive_folder_id")
    .eq("id", albumId)
    .maybeSingle();
  if (!album?.drive_folder_id) return;

  const { data: connection } = await admin
    .from("drive_connections")
    .select("refresh_token")
    .eq("user_id", album.host_id)
    .maybeSingle();
  if (!connection) return;

  const accessToken = await getAccessToken(connection.refresh_token);
  await writeDriveTable(admin, accessToken, albumId);
}

/**
 * Writes "<album name> photos.csv" into the album's Drive folder: one row per
 * photo with its file name, caption and who sent it. The same file is
 * overwritten each time, so a link to it stays valid.
 */
async function writeDriveTable(admin: SupabaseClient, accessToken: string, albumId: string) {
  const { data: album } = await admin
    .from("albums")
    .select("id, name, drive_folder_id, drive_table_file_id")
    .eq("id", albumId)
    .single();
  if (!album?.drive_folder_id) return;

  const { data: photos, error } = await admin
    .from("photos")
    .select("drive_file_name, caption, storage_path, submissions(guest_name)")
    .eq("album_id", albumId);
  if (error) throw new Error(error.message);

  type Row = {
    drive_file_name: string | null;
    caption: string | null;
    storage_path: string;
    submissions: { guest_name: string } | null;
  };
  const csv = buildPhotoCsv(
    sortPhotoTable(
      ((photos ?? []) as unknown as Row[]).map((p) =>
        photoTableRow({ ...p, guest_name: p.submissions?.guest_name }),
      ),
    ),
  );
  const data = new Blob([csv], { type: "text/csv" });

  if (
    album.drive_table_file_id &&
    (await replaceFileContents(accessToken, album.drive_table_file_id, data, "text/csv"))
  ) {
    return;
  }

  // First time, or the host deleted the table in Drive: make a new file.
  const created = await uploadFile(accessToken, {
    name: photoTableFileName(album.name),
    mimeType: "text/csv",
    folderId: album.drive_folder_id,
    data,
  });

  // As with the album folder, two submissions at once must not leave two tables.
  let claim = admin
    .from("albums")
    .update({ drive_table_file_id: created })
    .eq("id", albumId);
  claim = album.drive_table_file_id
    ? claim.eq("drive_table_file_id", album.drive_table_file_id)
    : claim.is("drive_table_file_id", null);
  const { data: claimed } = await claim.select("id");
  if (claimed && claimed.length > 0) return;

  const { data: current } = await admin
    .from("albums")
    .select("drive_table_file_id")
    .eq("id", albumId)
    .single();
  if (current?.drive_table_file_id && current.drive_table_file_id !== created) {
    await deleteFile(accessToken, created);
    await replaceFileContents(accessToken, current.drive_table_file_id, data, "text/csv");
  }
}

/** Returns the album's Drive subfolder, creating it the first time. */
async function ensureAlbumFolder(
  admin: SupabaseClient,
  accessToken: string,
  album: { id: string; name: string; drive_folder_id: string | null },
  rootFolderId: string,
) {
  if (album.drive_folder_id) {
    const existing = await getFolder(accessToken, album.drive_folder_id);
    if (existing?.usable) return existing.id;
    // The host deleted the album folder in Drive: fall through and make a new one.
  }

  const root = await getFolder(accessToken, rootFolderId);
  if (!root?.usable) {
    throw new DriveError(
      "The destination folder in Google Drive is missing or not writable. Choose it again in Settings.",
      404,
    );
  }

  const created = await createFolder(accessToken, album.name, rootFolderId);

  // Two guests can submit at the same moment. Only one of them gets to record
  // its folder; the other throws its duplicate away and uses the winner's.
  let claim = admin
    .from("albums")
    .update({ drive_folder_id: created.id })
    .eq("id", album.id);
  claim = album.drive_folder_id
    ? claim.eq("drive_folder_id", album.drive_folder_id)
    : claim.is("drive_folder_id", null);
  const { data: claimed } = await claim.select("id");

  if (claimed && claimed.length > 0) return created.id;

  const { data: current } = await admin
    .from("albums")
    .select("drive_folder_id")
    .eq("id", album.id)
    .single();
  if (current?.drive_folder_id && current.drive_folder_id !== created.id) {
    await deleteFile(accessToken, created.id);
    return current.drive_folder_id as string;
  }
  return created.id;
}

function guestName(photo: PendingPhoto) {
  return (photo.submissions?.guest_name ?? "Guest").replace(/[\\/]/g, "-");
}

function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong syncing to Google Drive.";
}
