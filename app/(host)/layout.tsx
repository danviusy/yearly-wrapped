import Link from "next/link";
import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { SignOutButton } from "@/components/sign-out-button";

export default async function HostLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/");

  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b bg-background/70 backdrop-blur">
        <nav className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-5">
          <Link href="/albums" className="flex items-center gap-2 font-display text-lg">
            <Sparkles className="size-4 text-primary" aria-hidden />
            Yearly <span className="text-gold italic">Wrapped</span>
          </Link>
          <div className="flex items-center gap-1 text-sm">
            <Link href="/albums" className="rounded-md px-3 py-1.5 hover:bg-accent">
              Albums
            </Link>
            <Link href="/settings" className="rounded-md px-3 py-1.5 hover:bg-accent">
              Settings
            </Link>
            <SignOutButton />
          </div>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-10">{children}</main>
    </div>
  );
}
