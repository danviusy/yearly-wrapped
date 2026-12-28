import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Logo } from "@/components/logo";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { JoinAlbum } from "@/components/join-album";

export const metadata: Metadata = {
  title: "Co-host invite · Yearly Wrapped",
  // Invite links are private: keep them out of search engines.
  robots: { index: false, follow: false },
};

type InvitedAlbum = { id: string; name: string; host_id: string };

async function findInvitedAlbum(token: string): Promise<InvitedAlbum | null> {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  const { data } = await createAdminClient()
    .from("album_invites")
    .select("albums(id, name, host_id)")
    .eq("token", token)
    .maybeSingle();
  return (data?.albums as unknown as InvitedAlbum | null) ?? null;
}

export default async function JoinPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  // Invite links are owner-only in the database, so the server reads this one.
  const album = await findInvitedAlbum(token);

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (album && userId) {
    // Already part of this album: go straight to it.
    if (album.host_id === userId) redirect(`/albums/${album.id}`);
    const { data: member } = await supabase
      .from("album_members")
      .select("album_id")
      .eq("album_id", album.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (member) redirect(`/albums/${album.id}`);
  }

  return (
    <div className="horizon min-h-svh">
      <header className="mx-auto flex h-16 w-full max-w-xl items-center px-5">
        <Link href="/" rel="home">
          <Logo />
        </Link>
      </header>
      <main className="mx-auto w-full max-w-xl px-5 pb-16 pt-[8svh]">
        {!album ? (
          <>
            <h1 className="text-4xl">This invite link isn’t active</h1>
            <p className="mt-3 text-lg text-muted-foreground">
              The album’s owner may have replaced it or turned it off. Ask
              them for a new one.
            </p>
          </>
        ) : (
          <>
            <p className="text-lg text-muted-foreground">You’re invited to co-host</p>
            <h1 className="mt-1 break-words text-5xl leading-[1.05] sm:text-6xl">
              {album.name}
            </h1>
            <div className="mt-8 rounded-lg bg-card p-6">
              <p className="font-medium">As a co-host you can</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                <li>See every photo, name, date and caption sent to the album.</li>
                <li>Share the upload link and export the photo table.</li>
                <li>Remove submissions, and open or close the album.</li>
              </ul>
              <p className="mt-4 text-sm text-muted-foreground">
                You can’t delete the album or change its Google Drive setup.
                Photos keep going to the owner’s Drive.
              </p>
              <div className="mt-6">
                {userId ? (
                  <JoinAlbum token={token} albumName={album.name} />
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm">Sign in first, then you can choose to join.</p>
                    <GoogleSignInButton tone="night" next={`/join/${token}`} />
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
