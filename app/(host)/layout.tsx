import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LegalLinks } from "@/components/legal";
import { Logo } from "@/components/logo";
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
      <header>
        <nav className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-5">
          <Link href="/albums" rel="home">
            <Logo />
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
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-24 pt-8">{children}</main>
      <footer className="mx-auto w-full max-w-5xl px-5 pb-10 text-muted-foreground">
        <LegalLinks />
      </footer>
    </div>
  );
}
