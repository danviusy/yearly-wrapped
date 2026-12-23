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
    <div className="horizon min-h-svh">
    <main className="mx-auto flex w-full max-w-md flex-col gap-8 px-5 pb-16 pt-[10svh]">
      {!album ? (
        <Message
          title="This link isn’t valid"
          text="Check with the person who sent it to you. They may have a newer link."
        />
      ) : !album.is_open ? (
        <Message
          title={album.name}
          text="This album is no longer accepting photos."
        />
      ) : (
        <>
          <header>
            <p className="text-lg text-muted-foreground">Add your photos to</p>
            <h1 className="mt-1 break-words text-5xl leading-[1.05] sm:text-6xl">
              {album.name}
            </h1>
          </header>
          <GuestUpload
            token={token}
            albumName={album.name}
            maxPhotos={album.max_photos}
          />
        </>
      )}
    </main>
    </div>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h1 className="break-words text-4xl">{title}</h1>
      <p className="mt-3 text-lg text-muted-foreground">{text}</p>
    </div>
  );
}
