"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { refreshDriveTable, syncAlbumToDrive } from "@/lib/drive-sync";
import {
  DriveError,
  createFolder,
  getAccessToken,
  getFolder,
  revokeToken,
  trashFile,
} from "@/lib/google/drive";
import { MAX_PHOTOS_CEILING, PHOTO_BUCKET } from "@/lib/types";

export type ActionResult = { error?: string; message?: string };

async function requireHost() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const userId = claims?.sub;
  if (!claims || !userId) redirect("/");
  return { supabase, userId, claims };
}

type Db = Awaited<ReturnType<typeof createClient>>;

/**
 * What the signed-in user is on an album: its owner, a co-host, or (null)
 * neither. The read goes through row-level security, which only returns
 * albums the user owns or co-hosts.
 */
async function albumRole(supabase: Db, userId: string, albumId: string) {
  if (typeof albumId !== "string" || !/^[0-9a-f-]{36}$/.test(albumId)) return null;
  const { data } = await supabase
    .from("albums")
    .select("id, host_id")
    .eq("id", albumId)
    .maybeSingle();
  if (!data) return null;
  return { ownerId: data.host_id as string, isOwner: data.host_id === userId };
}

const OWNER_ONLY = "Only the album's owner can do that.";

function parseMaxPhotos(value: unknown) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= MAX_PHOTOS_CEILING ? n : null;
}

// ---------------------------------------------------------------------------
// Albums
// ---------------------------------------------------------------------------

export async function createAlbum(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const { supabase } = await requireHost();

  const name = String(formData.get("name") ?? "").trim();
  const maxPhotos = parseMaxPhotos(formData.get("max_photos"));
  if (name.length < 1 || name.length > 80) {
    return { error: "Give the album a name (up to 80 characters)." };
  }
  if (!maxPhotos) {
    return { error: `Photos per person must be between 1 and ${MAX_PHOTOS_CEILING}.` };
  }

  const { data, error } = await supabase
    .from("albums")
    .insert({
      name,
      max_photos: maxPhotos,
      drive_per_person: formData.get("drive_layout") === "person",
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("createAlbum", error);
    return { error: "Could not create the album. Please try again." };
  }

  redirect(`/albums/${data.id}`);
}

export async function updateAlbum(
  albumId: string,
  changes: { max_photos?: number; is_open?: boolean; drive_per_person?: boolean },
): Promise<ActionResult> {
  const { supabase, userId } = await requireHost();
  const role = await albumRole(supabase, userId, albumId);
  if (!role) return { error: "Album not found." };

  const update: typeof changes = {};
  if (changes.max_photos !== undefined) {
    const maxPhotos = parseMaxPhotos(changes.max_photos);
    if (!maxPhotos) {
      return { error: `Photos per person must be between 1 and ${MAX_PHOTOS_CEILING}.` };
    }
    update.max_photos = maxPhotos;
  }
  if (changes.is_open !== undefined) update.is_open = Boolean(changes.is_open);
  if (changes.drive_per_person !== undefined) {
    update.drive_per_person = Boolean(changes.drive_per_person);
  }

  // Where photos go in Google Drive is the owner's decision alone.
  if (!role.isOwner && update.drive_per_person !== undefined) {
    return { error: "Only the album's owner can change Google Drive settings." };
  }

  // The database lets only the owner change an album. A co-host's change is
  // limited to the two upload settings above and written by the server.
  const db = role.isOwner ? supabase : createAdminClient();
  const { error } = await db.from("albums").update(update).eq("id", albumId);
  if (error) return { error: "Could not save the change." };

  revalidatePath(`/albums/${albumId}`);
  return {};
}

export async function deleteAlbum(albumId: string): Promise<ActionResult> {
  const { supabase, userId } = await requireHost();
  const role = await albumRole(supabase, userId, albumId);
  if (!role) return { error: "Album not found." };
  // Checked before anything is touched: a co-host is able to remove photo
  // files, so this must stop them before the files go.
  if (!role.isOwner) return { error: OWNER_ONLY };

  const { data: photos, error: readError } = await supabase
    .from("photos")
    .select("storage_path")
    .eq("album_id", albumId);
  if (readError) return { error: "Could not delete the album." };

  const paths = (photos ?? []).map((p) => p.storage_path);
  if (paths.length > 0) {
    const { error } = await supabase.storage.from(PHOTO_BUCKET).remove(paths);
    if (error) return { error: "Could not delete the album's photos." };
  }

  const { error } = await supabase.from("albums").delete().eq("id", albumId);
  if (error) return { error: "Could not delete the album." };

  revalidatePath("/albums");
  redirect("/albums");
}

/** Removes one guest's photos from the album and from the owner's Google Drive. */
export async function deleteSubmission(
  albumId: string,
  submissionId: string,
): Promise<ActionResult> {
  const { supabase, userId } = await requireHost();
  const role = await albumRole(supabase, userId, albumId);
  if (!role) return { error: "Album not found." };

  const { data: photos, error: readError } = await supabase
    .from("photos")
    .select("storage_path, drive_file_id")
    .eq("album_id", albumId)
    .eq("submission_id", submissionId);
  if (readError) return { error: "Could not remove this submission." };

  // Drive first: if that fails nothing has been removed yet, so the host can
  // simply try again.
  const driveFileIds = (photos ?? []).flatMap((p) => (p.drive_file_id ? [p.drive_file_id] : []));
  if (driveFileIds.length > 0) {
    const admin = createAdminClient();
    const { data: connection } = await admin
      .from("drive_connections")
      .select("refresh_token")
      .eq("user_id", role.ownerId)
      .maybeSingle();
    // With Drive disconnected there is no way to reach the copies; they stay.
    if (connection) {
      try {
        const accessToken = await getAccessToken(connection.refresh_token);
        await Promise.all(driveFileIds.map((id) => trashFile(accessToken, id)));
      } catch (e) {
        const reason = e instanceof Error ? e.message : "Google Drive did not respond.";
        return {
          error: `Nothing was removed, because the copies in Google Drive could not be removed. ${reason}`,
        };
      }
    }
  }

  const paths = (photos ?? []).map((p) => p.storage_path);
  if (paths.length > 0) {
    const { error } = await supabase.storage.from(PHOTO_BUCKET).remove(paths);
    if (error) return { error: "Could not remove this submission's photos." };
  }

  const { error } = await supabase
    .from("submissions")
    .delete()
    .eq("album_id", albumId)
    .eq("id", submissionId);
  if (error) return { error: "Could not remove this submission." };

  // Take the removed photos out of the table kept in Drive as well.
  try {
    await refreshDriveTable(albumId);
  } catch (e) {
    console.error("Could not update the photo table in Drive", e);
  }

  revalidatePath(`/albums/${albumId}`);
  return {};
}

// ---------------------------------------------------------------------------
// Co-hosts
// ---------------------------------------------------------------------------

/** Makes a fresh co-host invite link for an album. Any earlier link stops working. */
export async function createCohostInvite(albumId: string): Promise<ActionResult> {
  const { supabase, userId } = await requireHost();
  const role = await albumRole(supabase, userId, albumId);
  if (!role) return { error: "Album not found." };
  if (!role.isOwner) return { error: OWNER_ONLY };

  await supabase.from("album_invites").delete().eq("album_id", albumId);
  const { error } = await supabase.from("album_invites").insert({ album_id: albumId });
  if (error) return { error: "Could not create the invite link." };

  revalidatePath(`/albums/${albumId}`);
  return {};
}

/** Turns the co-host invite link off. People who already joined stay. */
export async function disableCohostInvite(albumId: string): Promise<ActionResult> {
  const { supabase, userId } = await requireHost();
  const role = await albumRole(supabase, userId, albumId);
  if (!role) return { error: "Album not found." };
  if (!role.isOwner) return { error: OWNER_ONLY };

  const { error } = await supabase.from("album_invites").delete().eq("album_id", albumId);
  if (error) return { error: "Could not turn the invite link off." };

  revalidatePath(`/albums/${albumId}`);
  return {};
}

/** The owner removes a co-host. */
export async function removeCohost(albumId: string, memberId: string): Promise<ActionResult> {
  const { supabase, userId } = await requireHost();
  const role = await albumRole(supabase, userId, albumId);
  if (!role) return { error: "Album not found." };
  if (!role.isOwner) return { error: OWNER_ONLY };

  const { error } = await supabase
    .from("album_members")
    .delete()
    .eq("album_id", albumId)
    .eq("user_id", memberId);
  if (error) return { error: "Could not remove this co-host." };

  revalidatePath(`/albums/${albumId}`);
  return {};
}

/** A co-host removes themselves from an album. */
export async function leaveAlbum(albumId: string): Promise<ActionResult> {
  const { supabase, userId } = await requireHost();

  const { error } = await supabase
    .from("album_members")
    .delete()
    .eq("album_id", albumId)
    .eq("user_id", userId);
  if (error) return { error: "Could not leave the album." };

  revalidatePath("/albums");
  redirect("/albums");
}

/** A signed-in user accepts a co-host invite link. */
export async function joinAlbum(token: string): Promise<ActionResult> {
  const { userId, claims } = await requireHost();
  if (typeof token !== "string" || !/^[a-f0-9]{32}$/.test(token)) {
    return { error: "This invite link isn't valid." };
  }

  // The invite table is owner-only, so the server looks the link up itself.
  const admin = createAdminClient();
  const { data: invite } = await admin
    .from("album_invites")
    .select("album_id, albums(host_id)")
    .eq("token", token)
    .maybeSingle();
  if (!invite) return { error: "This invite link is no longer active." };

  const owner = (invite.albums as unknown as { host_id: string } | null)?.host_id;
  if (owner !== userId) {
    const metadata = (claims.user_metadata ?? {}) as { full_name?: string; name?: string };
    const { error } = await admin.from("album_members").upsert(
      {
        album_id: invite.album_id,
        user_id: userId,
        email: typeof claims.email === "string" ? claims.email : null,
        name: metadata.full_name ?? metadata.name ?? null,
      },
      { onConflict: "album_id,user_id", ignoreDuplicates: true },
    );
    if (error) {
      console.error("joinAlbum", error);
      return { error: "Could not add you to the album. Please try again." };
    }
  }

  revalidatePath("/albums");
  redirect(`/albums/${invite.album_id}`);
}

export async function retryDriveSync(albumId: string): Promise<ActionResult> {
  const { supabase } = await requireHost();

  // Confirms the user owns or co-hosts the album before the server-side sync runs.
  const { data: album } = await supabase
    .from("albums")
    .select("id")
    .eq("id", albumId)
    .maybeSingle();
  if (!album) return { error: "Album not found." };

  const result = await syncAlbumToDrive(albumId, { manual: true });
  revalidatePath(`/albums/${albumId}`);

  if (result.failed > 0 || (result.synced === 0 && result.message)) {
    return { error: result.message ?? "Some photos could not be copied to Drive." };
  }
  if (result.synced === 0) {
    return { message: "Nothing to copy yet. New photos sync on their own within a couple of minutes." };
  }
  return {
    message: `Copied ${result.synced} photo${result.synced === 1 ? "" : "s"} to Google Drive.`,
  };
}

// ---------------------------------------------------------------------------
// Google Drive
// ---------------------------------------------------------------------------

async function driveAccess(userId: string) {
  const admin = createAdminClient();
  const { data: connection } = await admin
    .from("drive_connections")
    .select("refresh_token")
    .eq("user_id", userId)
    .maybeSingle();
  if (!connection) throw new DriveError("Connect Google Drive first.", 400);
  const accessToken = await getAccessToken(connection.refresh_token);
  return { admin, accessToken };
}

async function saveRootFolder(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  folder: { id: string; name: string },
) {
  const { error } = await admin
    .from("drive_connections")
    .update({
      root_folder_id: folder.id,
      root_folder_name: folder.name,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);
  if (error) throw new Error("Could not save the folder choice.");
  revalidatePath("/settings");
}

/** Creates a new top-level folder in the host's Drive and uses it. */
export async function createDriveFolder(name: string): Promise<ActionResult> {
  const { userId } = await requireHost();
  const folderName = String(name ?? "").trim();
  if (folderName.length < 1 || folderName.length > 100) {
    return { error: "Give the folder a name (up to 100 characters)." };
  }
  try {
    const { admin, accessToken } = await driveAccess(userId);
    const folder = await createFolder(accessToken, folderName);
    await saveRootFolder(admin, userId, folder);
    return { message: `Created "${folder.name}" in your Google Drive.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not create the folder." };
  }
}

/** Uses an existing folder the host picked in Google's folder picker. */
export async function chooseDriveFolder(folderId: string): Promise<ActionResult> {
  const { userId } = await requireHost();
  if (typeof folderId !== "string" || !/^[\w-]{5,200}$/.test(folderId)) {
    return { error: "That folder could not be used." };
  }
  try {
    const { admin, accessToken } = await driveAccess(userId);
    const folder = await getFolder(accessToken, folderId);
    if (!folder?.usable) {
      return {
        error:
          "Google did not give this app permission to add files to that folder. Use \"Create a new folder\" instead.",
      };
    }
    await saveRootFolder(admin, userId, folder);
    return { message: `Photos will go into "${folder.name}".` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not use that folder." };
  }
}

export async function disconnectDrive(): Promise<ActionResult> {
  const { userId } = await requireHost();
  const admin = createAdminClient();
  const { data: connection } = await admin
    .from("drive_connections")
    .select("refresh_token")
    .eq("user_id", userId)
    .maybeSingle();
  if (connection) {
    await revokeToken(connection.refresh_token);
    const { error } = await admin.from("drive_connections").delete().eq("user_id", userId);
    if (error) return { error: "Could not disconnect Google Drive." };
  }
  revalidatePath("/settings");
  return {};
}
