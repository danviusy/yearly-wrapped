import { redirect } from "next/navigation";
import { Camera, FolderHeart, Link2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { hasEnvVars } from "@/lib/utils";
import { Fireworks } from "@/components/fireworks";
import { GoogleSignInButton } from "@/components/google-sign-in-button";

const STEPS = [
  {
    icon: Camera,
    title: "Create an album",
    text: "Name it and choose how many photos each person can add.",
  },
  {
    icon: Link2,
    title: "Share one link",
    text: "Friends type their name and attach their photos. No account needed.",
  },
  {
    icon: FolderHeart,
    title: "Keep them in Drive",
    text: "Every photo lands in a folder for that album in your Google Drive.",
  },
];

export default async function Home() {
  if (hasEnvVars) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    if (data?.claims) redirect("/albums");
  }

  return (
    <main className="relative flex min-h-svh flex-col items-center overflow-hidden px-6">
      <Fireworks />

      <div className="relative flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-10 py-20 text-center">
        <p className="text-sm font-medium uppercase tracking-[0.35em] text-primary">
          New Year&rsquo;s Eve · {new Date().getFullYear()}
        </p>
        <h1 className="text-5xl leading-[1.05] sm:text-7xl">
          The year, <span className="text-gold italic">wrapped</span>
          <br />
          in everyone&rsquo;s photos
        </h1>
        <p className="max-w-xl text-lg text-muted-foreground">
          Ask your people for their best shots of the year and collect them
          all in one album before the countdown.
        </p>

        {hasEnvVars ? (
          <GoogleSignInButton />
        ) : (
          <p className="rounded-lg border border-primary/40 bg-card px-4 py-3 text-sm">
            Add your Supabase keys to <code>.env.local</code> and restart the
            app to enable sign-in.
          </p>
        )}
      </div>

      <ul className="relative grid w-full max-w-4xl gap-4 pb-16 sm:grid-cols-3">
        {STEPS.map(({ icon: Icon, title, text }) => (
          <li
            key={title}
            className="rounded-xl border bg-card/70 p-5 text-left backdrop-blur"
          >
            <Icon className="mb-3 size-5 text-primary" aria-hidden />
            <p className="font-medium">{title}</p>
            <p className="mt-1 text-sm text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
