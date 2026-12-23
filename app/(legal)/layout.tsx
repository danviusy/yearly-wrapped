import Link from "next/link";
import { Logo } from "@/components/logo";
import { LegalLinks } from "@/components/legal";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-5xl px-6 sm:px-12">
      <header className="flex h-16 items-center">
        <Link href="/" rel="home">
          <Logo />
        </Link>
      </header>
      <main className="legal pb-16 pt-10">{children}</main>
      <footer className="pb-12">
        <LegalLinks className="text-muted-foreground" />
      </footer>
    </div>
  );
}
