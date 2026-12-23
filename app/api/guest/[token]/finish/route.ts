import { createAdminClient } from "@/lib/supabase/admin";
import { syncAlbumToDrive } from "@/lib/drive-sync";
import { cleanGuestName, findAlbumByToken } from "@/lib/guest";
import { PHOTO_BUCKET } from "@/lib/types";
import { after, NextResponse, type NextRequest } from "next/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Step 2 of a guest submission: the photos are uploaded, so record the
 * submission for the host and copy the photos to their Google Drive.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const album = await findAlbumByToken(token);
  if (!album) {
    return NextResponse.json({ error: "This link is not valid." }, { status: 404 });
  }
  if (!album.is_open) {
    return NextResponse.json(
      { error: "This album is no longer accepting photos." },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => null);
  const name = cleanGuestName(body?.name);
  const submissionId: unknown = body?.submissionId;
  if (!name || typeof submissionId !== "string" || !UUID.test(submissionId)) {
    return NextResponse.json({ error: "Something was missing. Please try again." }, { status: 400 });
  }

  // Trust what is actually in storage, not what the browser says it uploaded.
  const admin = createAdminClient();
  const folder = `${album.id}/${submissionId}`;
  const { data: objects, error: listError } = await admin.storage
    .from(PHOTO_BUCKET)
    .list(folder, { limit: 100, sortBy: { column: "name", order: "asc" } });
  if (listError) {
    console.error("Could not list uploads", listError);
    return NextResponse.json({ error: "Could not save your photos. Please try again." }, { status: 500 });
  }

  const paths = (objects ?? [])
    .filter((o) => o.id)
    .map((o) => `${folder}/${o.name}`);
  if (paths.length < 1) {
    return NextResponse.json({ error: "No photos were uploaded. Please try again." }, { status: 400 });
  }
  if (paths.length > album.max_photos) {
    return NextResponse.json(
      { error: `You can attach at most ${album.max_photos} photos.` },
      { status: 400 },
    );
  }

  const { error: submissionError } = await admin
    .from("submissions")
    .insert({ id: submissionId, album_id: album.id, guest_name: name });
  if (submissionError) {
    // Same submission sent twice (double tap, retry after a slow reply).
    if (submissionError.code === "23505") return NextResponse.json({ ok: true });
    console.error("Could not save submission", submissionError);
    return NextResponse.json({ error: "Could not save your photos. Please try again." }, { status: 500 });
  }

  const { error: photosError } = await admin.from("photos").insert(
    paths.map((storage_path) => ({
      submission_id: submissionId,
      album_id: album.id,
      storage_path,
    })),
  );
  if (photosError) {
    console.error("Could not save photos", photosError);
    await admin.from("submissions").delete().eq("id", submissionId);
    return NextResponse.json({ error: "Could not save your photos. Please try again." }, { status: 500 });
  }

  // Copy to Drive after replying, so the guest is not kept waiting.
  after(async () => {
    try {
      await syncAlbumToDrive(album.id);
    } catch (e) {
      console.error("Drive sync failed", e);
    }
  });

  return NextResponse.json({ ok: true });
}
