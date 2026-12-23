import Link from "next/link";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";

type AlbumRow = {
  id: string;
  name: string;
  max_photos: number;
  is_open: boolean;
  created_at: string;
  submissions: { count: number }[];
};

export default async function AlbumsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("albums")
    .select("id, name, max_photos, is_open, created_at, submissions(count)")
    .order("created_at", { ascending: false });
  const albums = (data ?? []) as AlbumRow[];

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <h1 className="text-4xl">Your albums</h1>
        <Button asChild>
          <Link href="/albums/new">
            <Plus aria-hidden /> New album
          </Link>
        </Button>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm">
          Could not load your albums. If this is a new project, run the SQL in{" "}
          <code>supabase/migrations/0001_init.sql</code> first.
        </p>
      )}

      {!error && albums.length === 0 && (
        <div className="rounded-xl border border-dashed p-12 text-center">
          <p className="font-display text-2xl">No albums yet</p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
            Create one for your New Year&rsquo;s party, then share the link so
            everyone can add their photos.
          </p>
          <Button asChild className="mt-6">
            <Link href="/albums/new">Create your first album</Link>
          </Button>
        </div>
      )}

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {albums.map((album) => {
          const count = album.submissions[0]?.count ?? 0;
          return (
            <li key={album.id}>
              <Link
                href={`/albums/${album.id}`}
                className="block rounded-xl border bg-card p-5 transition-colors hover:border-primary/60"
              >
                <p className="truncate font-display text-2xl">{album.name}</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {count} {count === 1 ? "person has" : "people have"} added photos
                </p>
                <p className="mt-4 text-xs text-muted-foreground">
                  Up to {album.max_photos} per person ·{" "}
                  {album.is_open ? "Open" : "Closed"}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
