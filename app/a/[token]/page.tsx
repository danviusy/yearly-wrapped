import type { Metadata } from "next";
import { findAlbumByToken } from "@/lib/guest";
import { GuestUpload } from "@/components/guest-upload";

export const metadata: Metadata = {
  title: "Add your photos · Yearly Wrapped",
  // Share links are private: keep them out of search engines.
  robots: { index: false, follow: false },
};

export default async function GuestPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const album = await findAlbumByToken(token);

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-8 px-5 py-12">
      {!album ? (
        <Message
          title="This link isn't valid"
          text="Check with the person who sent it to you. They may have a newer link."
        />
      ) : !album.is_open ? (
        <Message
          title={album.name}
          text="This album is no longer accepting photos."
        />
      ) : (
        <>
          <header className="text-center">
            <p className="text-sm uppercase tracking-[0.3em] text-primary">
              You&rsquo;re invited to add to
            </p>
            <h1 className="mt-3 break-words text-5xl">
              <span className="text-gold">{album.name}</span>
            </h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Add {album.max_photos === 1 ? "1 photo" : `1 to ${album.max_photos} photos`}.
              Only the host will see them.
            </p>
          </header>
          <GuestUpload
            token={token}
            albumName={album.name}
            maxPhotos={album.max_photos}
          />
        </>
      )}
    </main>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-2xl border bg-card p-8 text-center">
      <h1 className="break-words text-3xl">{title}</h1>
      <p className="mt-3 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}
