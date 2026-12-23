import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/utils";
import { PHOTO_BUCKET, type Album, type Submission } from "@/lib/types";
import { ShareLink } from "@/components/share-link";
import {
  AlbumSettings,
  DeleteSubmissionButton,
  RetrySyncButton,
} from "@/components/album-controls";

type AlbumWithSubmissions = Album & { submissions: Submission[] };

export default async function AlbumPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();

  const supabase = await createClient();
  const { data } = await supabase
    .from("albums")
    .select(
      "*, submissions(id, guest_name, created_at, photos(id, storage_path, drive_status, drive_error))",
    )
    .eq("id", id)
    .order("created_at", { referencedTable: "submissions", ascending: false })
    .maybeSingle();
  if (!data) notFound();
  const album = data as AlbumWithSubmissions;

  // Short-lived links so the host's browser can show the private photos.
  const paths = album.submissions.flatMap((s) => s.photos.map((p) => p.storage_path));
  const urls = new Map<string, string>();
  if (paths.length > 0) {
    const { data: signed } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls(paths, 60 * 60);
    for (const item of signed ?? []) {
      if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
    }
  }

  const { data: claims } = await supabase.auth.getClaims();
  const { data: drive } = await createAdminClient()
    .from("drive_connections")
    .select("root_folder_name")
    .eq("user_id", claims?.claims?.sub ?? "")
    .maybeSingle();

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const shareUrl = `${siteUrl(origin)}/a/${album.share_token}`;

  const allPhotos = album.submissions.flatMap((s) => s.photos);
  const notInDrive = allPhotos.filter((p) => p.drive_status !== "synced");
  const driveError = allPhotos.find((p) => p.drive_status === "failed")?.drive_error;

  return (
    <div className="space-y-10">
      <div>
        <Link href="/albums" className="text-sm text-muted-foreground hover:text-foreground">
          ← Albums
        </Link>
        <h1 className="mt-3 text-4xl sm:text-5xl">{album.name}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {album.submissions.length}{" "}
          {album.submissions.length === 1 ? "person" : "people"} ·{" "}
          {allPhotos.length} {allPhotos.length === 1 ? "photo" : "photos"} ·{" "}
          {album.is_open ? "Accepting photos" : "Closed"}
        </p>
      </div>

      <section className="space-y-4 rounded-xl border bg-card p-5">
        <div>
          <h2 className="text-xl">Share this link</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Anyone with the link can add 1 to {album.max_photos}{" "}
            {album.max_photos === 1 ? "photo" : "photos"}. They don&rsquo;t need an account.
          </p>
        </div>
        <ShareLink url={shareUrl} />
        <AlbumSettings
          albumId={album.id}
          albumName={album.name}
          maxPhotos={album.max_photos}
          isOpen={album.is_open}
          drivePerPerson={album.drive_per_person}
        />
      </section>

      <section className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="text-xl">Google Drive</h2>
        {drive?.root_folder_name ? (
          <p className="text-sm text-muted-foreground">
            Photos are copied to{" "}
            <span className="text-foreground">
              {drive.root_folder_name} / {album.name}
              {album.drive_per_person && " / each person's name"}
            </span>
            {allPhotos.length > 0 &&
              (notInDrive.length === 0
                ? ". Everything is in Drive."
                : `. ${notInDrive.length} of ${allPhotos.length} not copied yet.`)}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Not set up. Photos are kept here only.{" "}
            <Link href="/settings" className="text-primary underline-offset-4 hover:underline">
              Connect Google Drive
            </Link>
          </p>
        )}
        {driveError && (
          <p role="alert" className="text-sm text-red-300">
            Last error: {driveError}
          </p>
        )}
        {drive?.root_folder_name && notInDrive.length > 0 && (
          <RetrySyncButton albumId={album.id} />
        )}
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl">Photos</h2>
        {album.submissions.length === 0 && (
          <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            Nobody has added photos yet. Send the link above to get started.
          </p>
        )}
        {album.submissions.map((submission) => (
          <article key={submission.id} className="rounded-xl border bg-card p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-xl">{submission.guest_name}</h3>
                <p className="text-xs text-muted-foreground">
                  {new Date(submission.created_at).toLocaleString("en", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </p>
              </div>
              <DeleteSubmissionButton
                albumId={album.id}
                submissionId={submission.id}
                guestName={submission.guest_name}
              />
            </div>
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {submission.photos
                .slice()
                .sort((a, b) => a.storage_path.localeCompare(b.storage_path))
                .map((photo, i) => {
                  const url = urls.get(photo.storage_path);
                  return (
                    <li key={photo.id}>
                      {url ? (
                        <a href={url} target="_blank" rel="noreferrer">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={url}
                            alt={`Photo ${i + 1} from ${submission.guest_name}`}
                            loading="lazy"
                            className="aspect-square w-full rounded-lg object-cover"
                          />
                        </a>
                      ) : (
                        <div className="flex aspect-square items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground">
                          Unavailable
                        </div>
                      )}
                    </li>
                  );
                })}
            </ul>
          </article>
        ))}
      </section>
    </div>
  );
}
