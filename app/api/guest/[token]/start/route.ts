import { createAdminClient } from "@/lib/supabase/admin";
import { cleanGuestName, findAlbumByToken } from "@/lib/guest";
import { IMAGE_TYPES, MAX_FILE_BYTES, PHOTO_BUCKET } from "@/lib/types";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Step 1 of a guest submission: check the request against the album's rules
 * and hand back one single-use upload link per photo.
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
  const files: unknown = body?.files;

  if (!name) {
    return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  }
  if (!Array.isArray(files) || files.length < 1) {
    return NextResponse.json({ error: "Attach at least 1 photo." }, { status: 400 });
  }
  if (files.length > album.max_photos) {
    return NextResponse.json(
      { error: `You can attach at most ${album.max_photos} photos.` },
      { status: 400 },
    );
  }
  for (const file of files) {
    const ext = IMAGE_TYPES[file?.type];
    if (!ext) {
      return NextResponse.json(
        { error: "Only JPEG, PNG, WebP and HEIC photos are accepted." },
        { status: 400 },
      );
    }
    if (typeof file.size !== "number" || file.size <= 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "Each photo must be under 15 MB." },
        { status: 400 },
      );
    }
  }

  const admin = createAdminClient();
  const submissionId = crypto.randomUUID();
  const uploads: { path: string; token: string }[] = [];

  for (let i = 0; i < files.length; i++) {
    const path = `${album.id}/${submissionId}/${i}.${IMAGE_TYPES[files[i].type]}`;
    const { data, error } = await admin.storage
      .from(PHOTO_BUCKET)
      .createSignedUploadUrl(path);
    if (error || !data) {
      console.error("Could not create upload link", error);
      return NextResponse.json(
        { error: "Could not start the upload. Please try again." },
        { status: 500 },
      );
    }
    uploads.push({ path: data.path, token: data.token });
  }

  return NextResponse.json({ submissionId, uploads });
}
