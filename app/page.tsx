import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasEnvVars } from "@/lib/utils";
import { LegalLinks } from "@/components/legal";
import { Logo } from "@/components/logo";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { Countdown, RisingYear } from "@/components/year-turn";

export default async function Home() {
  if (hasEnvVars) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    if (data?.claims) redirect("/albums");
  }

  return (
    <>
      <main className="flex min-h-svh flex-col">
        <div className="horizon flex flex-1 flex-col">
        <p className="px-6 pt-6 text-center sm:pt-8">
          <Logo />
        </p>

        <div className="flex-1 px-6 pt-[8svh] sm:px-12">
          <h1 className="text-[2.6rem] leading-[1.04] sm:text-6xl lg:text-7xl">
            Everyone&rsquo;s photos of the year,
            <br className="hidden sm:block" /> in one album.
          </h1>
          <p className="mt-6 max-w-md text-lg text-muted-foreground">
            Make an album and send one link. Your friends type their name and
            add their photos. They don&rsquo;t need an account.
          </p>
        </div>

        <RisingYear fallbackYear={new Date().getFullYear() + 1} />
        </div>

        <div className="flex flex-col gap-5 bg-[var(--gold)] px-6 pb-8 pt-6 text-[var(--night)] sm:flex-row sm:items-center sm:justify-between sm:px-12">
          <p className="text-xl font-medium">
            <Countdown />
          </p>
          {hasEnvVars ? (
            <GoogleSignInButton />
          ) : (
            <p className="max-w-sm text-sm font-medium">
              Add your Supabase keys to .env.local and restart the app to turn
              on sign-in.
            </p>
          )}
        </div>
      </main>

      <section className="px-6 py-24 sm:px-12">
        <div className="grid max-w-5xl gap-x-16 gap-y-12 md:grid-cols-[1fr_auto]">
          <div>
            <h2 className="text-3xl sm:text-4xl">How it works</h2>
            <dl className="mt-10 space-y-8 text-lg">
              <div>
                <dt className="font-medium">You make an album</dt>
                <dd className="mt-1 max-w-md text-muted-foreground">
                  Give it a name and decide how many photos each person can
                  add, from 1 up to 10.
                </dd>
              </div>
              <div>
                <dt className="font-medium">Your friends open the link</dt>
                <dd className="mt-1 max-w-md text-muted-foreground">
                  They type their name, pick their photos and send. Only you,
                  and any co-hosts you invite, see what comes in.
                </dd>
              </div>
              <div>
                <dt className="font-medium">The photos file themselves</dt>
                <dd className="mt-1 max-w-md text-muted-foreground">
                  Connect Google Drive and every photo lands in a folder for
                  that album, named by the date it was taken. You can also
                  have one folder per person.
                </dd>
              </div>
            </dl>
          </div>

          <figure className="self-end">
            <pre className="rounded-md bg-card px-6 py-5 font-mono text-sm leading-7 text-muted-foreground">
              <span className="text-foreground">Wrapped</span>
              {"\n  "}
              <span className="text-foreground">New Years</span>
              {"\n    2026-12-31.jpg\n    2026-12-31 2.jpg\n    2027-01-01.jpg"}
            </pre>
            <figcaption className="mt-3 text-sm text-muted-foreground">
              Example of how an album looks in your Drive.
            </figcaption>
          </figure>
        </div>
      </section>

      <footer className="px-6 pb-12 text-muted-foreground sm:px-12">
        <LegalLinks />
      </footer>
    </>
  );
}
