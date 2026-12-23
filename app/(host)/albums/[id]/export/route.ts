import { createClient } from "@/lib/supabase/server";
import { PHOTO_TABLE_HEADINGS, photoTableRow, sortPhotoTable } from "@/lib/photo-table";
import { NextResponse, type NextRequest } from "next/server";

type Row = {
  drive_file_name: string | null;
  caption: string | null;
  storage_path: string;
  submissions: { guest_name: string } | null;
};

/**
 * One spreadsheet cell. Quotes are doubled, and text that a spreadsheet would
 * run as a formula (guests type the captions and names) is made plain text.
 */
function cell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Downloads the album's photos as a table: photo name, caption, who sent it. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) {
    return NextResponse.json({ error: "Album not found." }, { status: 404 });
  }

  // Row-level security limits both queries to the signed-in host's own album.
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

  const lines = [
    PHOTO_TABLE_HEADINGS.map(cell).join(","),
    ...rows.map((r) => [r.photo, r.caption, r.from].map(cell).join(",")),
  ];
  // The leading mark tells Excel the file is UTF-8, so accents and emoji survive.
  const csv = "\uFEFF" + lines.join("\r\n") + "\r\n";

  const plainName = album.name.replace(/[^\w .-]+/g, "").trim() || "album";
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${plainName} photos.csv"; filename*=UTF-8''${encodeURIComponent(`${album.name} photos.csv`)}`,
      "Cache-Control": "no-store",
    },
  });
}
