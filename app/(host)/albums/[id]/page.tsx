import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/utils";
import { formatTakenAt } from "@/lib/photo-date";
import {
  PHOTO_TABLE_HEADINGS,
  photoTableFileName,
  photoTableRow,
  sortPhotoTable,
} from "@/lib/photo-table";
import { PHOTO_BUCKET, type Album, type Submission } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { ShareLink } from "@/components/share-link";
import {
  AlbumSettings,
  CohostPanel,
  DeleteSubmissionButton,
  LeaveAlbumButton,
  RetrySyncButton,
  type Cohost,
} from "@/components/album-controls";

type AlbumWithSubmissions = Album & { submissions: Submission[] };

export default async function AlbumPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const { id } = await params;
  const showTable = (await searchParams).view === "table";
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("albums")
    .select(
      "*, submissions(id, guest_name, created_at, photos(id, storage_path, taken_at, caption, drive_file_name, drive_status, drive_error))",
    )
    .eq("id", id)
    .order("created_at", { referencedTable: "submissions", ascending: false })
    .maybeSingle();
  if (error) {
    // Most often: the database is missing a column from a newer SQL file.
    console.error("Could not load album", error);
    return (
      <div className="max-w-xl">
        <h1 className="text-4xl">This album couldn&rsquo;t be loaded</h1>
        <p role="alert" className="mt-4 text-muted-foreground">
          The database is missing something this page needs. Run every SQL
          file in supabase/migrations, in order, in the Supabase SQL Editor,
          then reload.
        </p>
        <p className="mt-3 text-sm text-muted-foreground">Details: {error.message}</p>
      </div>
    );
  }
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
  const isOwner = album.host_id === claims?.claims?.sub;

  // Photos always go to the album owner's Drive, whoever is looking.
  const { data: drive } = await createAdminClient()
    .from("drive_connections")
    .select("root_folder_name")
    .eq("user_id", album.host_id)
    .maybeSingle();

  // The owner sees the invite link and every co-host; the database returns
  // neither to a co-host.
  const { data: invite } = isOwner
    ? await supabase.from("album_invites").select("token").eq("album_id", album.id).maybeSingle()
    : { data: null };
  const { data: members } = isOwner
    ? await supabase
        .from("album_members")
        .select("user_id, email, name")
        .eq("album_id", album.id)
        .order("created_at")
    : { data: null };

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const shareUrl = `${siteUrl(origin)}/a/${album.share_token}`;
  const inviteUrl = invite?.token ? `${siteUrl(origin)}/join/${invite.token}` : null;

  const allPhotos = album.submissions.flatMap((s) => s.photos);
  const tableRows = sortPhotoTable(
    album.submissions.flatMap((s) =>
      s.photos.map((p) => photoTableRow({ ...p, guest_name: s.guest_name })),
    ),
  );
  const notInDrive = allPhotos.filter((p) => p.drive_status !== "synced");
  const driveError = allPhotos.find((p) => p.drive_status === "failed")?.drive_error;

  return (
    <div>
      <Link href="/albums" className="text-sm text-muted-foreground hover:text-foreground">
        All albums
      </Link>
      <h1 className="mt-4 break-words text-5xl sm:text-6xl">{album.name}</h1>
      <p className="mt-3 text-muted-foreground">
        {album.submissions.length === 0
          ? "No photos yet"
          : `${allPhotos.length} ${allPhotos.length === 1 ? "photo" : "photos"} from ${album.submissions.length} ${album.submissions.length === 1 ? "person" : "people"}`}
        {album.is_open ? "" : " · closed"}
        {isOwner ? "" : " · you are a co-host"}
      </p>

      <section className="mt-10 grid gap-x-12 gap-y-8 rounded-lg bg-card p-6 md:grid-cols-[1.2fr_1fr]">
        <div className="space-y-3">
          <h2 className="text-xl font-medium">Send this link</h2>
          <ShareLink url={shareUrl} />
          <p className="text-sm text-muted-foreground">
            Anyone with it can add 1 to {album.max_photos}{" "}
            {album.max_photos === 1 ? "photo" : "photos"}. They don&rsquo;t need an account.
          </p>
        </div>

        <div className="space-y-3">
          <h2 className="text-xl font-medium">Google Drive</h2>
          {drive?.root_folder_name ? (
            <p className="text-sm text-muted-foreground">
              Copies go to {isOwner ? "" : "the owner’s Drive, in "}
              <span className="text-foreground">
                {drive.root_folder_name} / {album.name}
                {album.drive_per_person && " / each person's name"}
              </span>
              {allPhotos.length > 0 &&
                (notInDrive.length === 0
                  ? ". Everything is in Drive."
                  : `. ${notInDrive.length} of ${allPhotos.length} not copied yet.`)}
            </p>
          ) : isOwner ? (
            <p className="text-sm text-muted-foreground">
              Not set up, so photos are kept here only.{" "}
              <Link href="/settings" className="text-primary underline underline-offset-4">
                Connect Google Drive
              </Link>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              The album&rsquo;s owner hasn&rsquo;t set up Google Drive, so
              photos are kept here only.
            </p>
          )}
          {drive?.root_folder_name && album.drive_table_file_id && (
            <p className="text-sm text-muted-foreground">
              The photo table is kept there too, as &ldquo;{photoTableFileName(album.name)}&rdquo;,
              and updates whenever photos come in.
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
        </div>

        <div className="md:col-span-2">
          <AlbumSettings
            albumId={album.id}
            albumName={album.name}
            maxPhotos={album.max_photos}
            isOpen={album.is_open}
            drivePerPerson={album.drive_per_person}
            isOwner={isOwner}
          />
        </div>

        <div className="space-y-3 md:col-span-2">
          <h2 className="text-xl font-medium">Co-hosts</h2>
          {isOwner ? (
            <CohostPanel
              albumId={album.id}
              inviteUrl={inviteUrl}
              cohosts={(members ?? []) as Cohost[]}
            />
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                You co-host this album. You can do what the owner can, except
                delete it or change its Google Drive setup.
              </p>
              <LeaveAlbumButton albumId={album.id} albumName={album.name} />
            </>
          )}
        </div>
      </section>

      <section className="mt-16">
        {album.submissions.length === 0 ? (
          <p className="max-w-md text-muted-foreground">
            Nobody has added photos yet. Send the link above and they&rsquo;ll
            show up here, grouped by name.
          </p>
        ) : (
          <div className="mb-10 flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
            <div className="flex items-baseline gap-6">
              <h2 className="text-3xl">Photos</h2>
              <nav aria-label="How to show the photos" className="flex gap-4 text-sm">
                {[
                  { label: "Prints", href: `/albums/${album.id}`, current: !showTable },
                  { label: "Table", href: `/albums/${album.id}?view=table`, current: showTable },
                ].map((tab) => (
                  <Link
                    key={tab.label}
                    href={tab.href}
                    scroll={false}
                    aria-current={tab.current ? "page" : undefined}
                    className={
                      tab.current
                        ? "border-b-2 border-primary pb-1 text-foreground"
                        : "border-b-2 border-transparent pb-1 text-muted-foreground hover:text-foreground"
                    }
                  >
                    {tab.label}
                  </Link>
                ))}
              </nav>
            </div>
            <Button asChild variant="outline">
              {/* Plain link: this downloads a file. */}
              <a href={`/albums/${album.id}/export`} download>
                Export table (CSV)
              </a>
            </Button>
          </div>
        )}

        {showTable && tableRows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <caption className="sr-only">
                Every photo in {album.name}: its file name in Google Drive, its
                caption and who sent it
              </caption>
              <thead>
                <tr className="border-b text-muted-foreground">
                  {PHOTO_TABLE_HEADINGS.map((heading) => (
                    <th key={heading} scope="col" className="py-3 pr-6 font-medium">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {tableRows.map((row) => {
                  const url = urls.get(row.storagePath);
                  return (
                    <tr key={row.storagePath} className="align-middle">
                      <th scope="row" className="py-3 pr-6 font-normal">
                        <span className="flex items-center gap-3">
                          {url && (
                            <a href={url} target="_blank" rel="noreferrer" className="shrink-0">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={url}
                                alt={`Open ${row.photo} from ${row.from}`}
                                loading="lazy"
                                className="size-12 rounded-sm object-cover"
                              />
                            </a>
                          )}
                          <span
                            className={
                              row.photo.includes(".") ? undefined : "text-muted-foreground"
                            }
                          >
                            {row.photo}
                          </span>
                        </span>
                      </th>
                      <td className="max-w-md break-words py-3 pr-6">
                        {row.caption || <span className="text-muted-foreground">None</span>}
                      </td>
                      <td className="py-3">{row.from}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className={showTable ? "hidden" : "space-y-14"}>
          {album.submissions.map((submission) => (
            <article key={submission.id}>
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="text-2xl">
                  {submission.guest_name}
                  <span className="ml-3 text-sm text-muted-foreground">
                    {new Date(submission.created_at).toLocaleString("en", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                </h3>
                <DeleteSubmissionButton
                  albumId={album.id}
                  submissionId={submission.id}
                  guestName={submission.guest_name}
                />
              </div>
              <ul className="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4">
                {submission.photos
                  .slice()
                  .sort((a, b) => a.storage_path.localeCompare(b.storage_path))
                  .map((photo, i) => {
                    const url = urls.get(photo.storage_path);
                    return (
                      <li key={photo.id}>
                        {url ? (
                          <a href={url} target="_blank" rel="noreferrer" className="print">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt={`Photo ${i + 1} from ${submission.guest_name}`}
                              loading="lazy"
                            />
                            <span className="print-caption">
                              {formatTakenAt(photo.taken_at) ?? "No date"}
                            </span>
                          </a>
                        ) : (
                          <div className="flex aspect-square items-center justify-center rounded-md bg-muted text-xs text-muted-foreground">
                            Unavailable
                          </div>
                        )}
                        {photo.caption && (
                          <p className="mt-3 break-words text-sm">{photo.caption}</p>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
