import { createAdminClient } from "@/lib/supabase/admin";
import { MAX_CAPTION_LENGTH } from "@/lib/types";

export type GuestAlbum = {
  id: string;
  name: string;
  max_photos: number;
  is_open: boolean;
};

/** Finds the album behind a share link. Server only. */
export async function findAlbumByToken(token: string): Promise<GuestAlbum | null> {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  const admin = createAdminClient();
  const { data } = await admin
    .from("albums")
    .select("id, name, max_photos, is_open")
    .eq("share_token", token)
    .maybeSingle();
  return data;
}

export function cleanCaption(value: unknown) {
  if (typeof value !== "string") return null;
  const caption = value.replace(/\s+/g, " ").trim().slice(0, MAX_CAPTION_LENGTH);
  return caption || null;
}

export function cleanGuestName(value: unknown) {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim();
  return name.length >= 1 && name.length <= 80 ? name : null;
}
