import { createClient } from "@/lib/supabase/server";
import {
  buildPhotoCsv,
  photoTableFileName,
  photoTableRow,
  sortPhotoTable,
} from "@/lib/photo-table";
import { NextResponse, type NextRequest } from "next/server";

type Row = {
  drive_file_name: string | null;
  caption: string | null;
  storage_path: string;
  submissions: { guest_name: string } | null;
};

/** Downloads the album's photos as a table: photo name, caption, who sent it. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) {
    return NextResponse.json({ error: "Album not found." }, { status: 404 });
  }

  // Row-level security limits both queries to the signed-in user's albums: ones
  // they own or co-host.
  const supabase = await createClient();
  const { data: album } = await supabase
    .from("albums")
    .select("name")
    .eq("id", id)
    .maybeSingle();
  if (!album) {
    return NextResponse.json({ error: "Album not found." }, { status: 404 });
  }

  const { data, error } = await supabase
    .from("photos")
    .select("drive_file_name, caption, storage_path, submissions(guest_name)")
    .eq("album_id", id);
  if (error) {
    return NextResponse.json({ error: "Could not build the table." }, { status: 500 });
  }

  const rows = sortPhotoTable(
    ((data ?? []) as unknown as Row[]).map((photo) =>
      photoTableRow({ ...photo, guest_name: photo.submissions?.guest_name }),
    ),
  );

  const csv = buildPhotoCsv(rows);

  const plainName = album.name.replace(/[^\w .-]+/g, "").trim() || "album";
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${plainName} photos.csv"; filename*=UTF-8''${encodeURIComponent(photoTableFileName(album.name))}`,
      "Cache-Control": "no-store",
    },
  });
}
