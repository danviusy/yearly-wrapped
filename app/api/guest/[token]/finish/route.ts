import { createAdminClient } from "@/lib/supabase/admin";
import { compressForStorage } from "@/lib/compress-server";
import { syncAlbumToDrive } from "@/lib/drive-sync";
import { cleanCaption, cleanGuestName, findAlbumByToken } from "@/lib/guest";
import { cleanTakenAt } from "@/lib/photo-date";
import { PHOTO_BUCKET } from "@/lib/types";
import { after, NextResponse, type NextRequest } from "next/server";

// Compressing up to 10 photos can take longer than the default time limit.
export const maxDuration = 60;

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

  // Optional date per photo, keyed by its position: { "0": "2026-12-31T23:58" }
  const dates: Record<string, unknown> =
    body?.dates && typeof body.dates === "object" ? body.dates : {};
  // Optional caption per photo, keyed the same way.
  const captions: Record<string, unknown> =
    body?.captions && typeof body.captions === "object" ? body.captions : {};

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

  const uploaded = (objects ?? [])
    .filter((o) => o.id)
    .map((o) => `${folder}/${o.name}`);
  if (uploaded.length < 1) {
    return NextResponse.json({ error: "No photos were uploaded. Please try again." }, { status: 400 });
  }
  if (uploaded.length > album.max_photos) {
    await admin.storage.from(PHOTO_BUCKET).remove(uploaded);
    return NextResponse.json(
      { error: `You can attach at most ${album.max_photos} photos.` },
      { status: 400 },
    );
  }

  // Every photo is compressed here, on the server, before it is recorded.
  // What the browser uploaded is only a temporary file until this succeeds.
  const bucket = admin.storage.from(PHOTO_BUCKET);
  type Result = { ok: true; path: string } | { ok: false; original: string };
  const results = await Promise.all(
    uploaded.map(async (original): Promise<Result> => {
      try {
        const { data: file, error } = await bucket.download(original);
        if (error || !file) throw new Error(error?.message ?? "missing file");
        const stored = await compressForStorage(Buffer.from(await file.arrayBuffer()));

        const path = original.replace(/\.[^./]+$/, ".jpg");
        const { error: saveError } = await bucket.upload(path, stored.data, {
          contentType: stored.contentType,
          upsert: true,
        });
        if (saveError) throw new Error(saveError.message);
        if (path !== original) await bucket.remove([original]);
        return { ok: true, path };
      } catch (e) {
        console.error("Could not compress photo", original, e);
        return { ok: false, original };
      }
    }),
  );

  const paths = results.flatMap((r) => (r.ok ? [r.path] : []));
  const failed = results.find((r) => !r.ok);
  if (failed && !failed.ok) {
    // Nothing is kept from a submission that could not be fully processed.
    await bucket.remove([...new Set([...uploaded, ...paths])]);
    const position = Number(failed.original.split("/").pop()?.split(".")[0]) + 1;
    return NextResponse.json(
      {
        error: `Photo ${position} could not be read as an image. Try saving it as a JPEG or PNG and add it again.`,
      },
      { status: 422 },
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
    paths.map((storage_path) => {
      // Files are named by position: <folder>/0.jpg, <folder>/1.jpg, ...
      const position = storage_path.split("/").pop()?.split(".")[0] ?? "";
      return {
        submission_id: submissionId,
        album_id: album.id,
        storage_path,
        taken_at: cleanTakenAt(dates[position]),
        caption: cleanCaption(captions[position]),
      };
    }),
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
