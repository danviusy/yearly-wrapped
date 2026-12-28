import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";

type AlbumRow = {
  id: string;
  host_id: string;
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
    .select("id, host_id, name, max_photos, is_open, created_at, submissions(count)")
    .order("created_at", { ascending: false });
  const albums = (data ?? []) as AlbumRow[];
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-5xl">Your albums</h1>
        {albums.length > 0 && (
          <Button asChild>
            <Link href="/albums/new">New album</Link>
          </Button>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-10 rounded-md bg-destructive/15 p-4 text-sm">
          Your albums could not be loaded. If this is a new project, run the
          SQL files in supabase/migrations first, then reload.
        </p>
      )}

      {!error && albums.length === 0 && (
        <div className="mt-16 max-w-md">
          <p className="text-2xl">Nothing here yet.</p>
          <p className="mt-2 text-muted-foreground">
            Make an album for your New Year&rsquo;s party, then send the link
            so everyone can add their photos.
          </p>
          <Button asChild className="mt-6">
            <Link href="/albums/new">Make your first album</Link>
          </Button>
        </div>
      )}

      <ul className="mt-10 divide-y border-y empty:hidden">
        {albums.map((album) => {
          const count = album.submissions[0]?.count ?? 0;
          return (
            <li key={album.id}>
              <Link
                href={`/albums/${album.id}`}
                className="group flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 py-6 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
              >
                <span className="min-w-0 break-words text-3xl transition-colors group-hover:text-primary sm:text-4xl">
                  {album.name}
                </span>
                <span className="text-sm text-muted-foreground">
                  {count === 0
                    ? "No photos yet"
                    : `${count} ${count === 1 ? "person" : "people"} added photos`}
                  {" · "}
                  {album.is_open ? `up to ${album.max_photos} each` : "closed"}
                  {album.host_id !== userId && " · you co-host"}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
