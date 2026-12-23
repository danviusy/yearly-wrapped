import Link from "next/link";
import { cn } from "@/lib/utils";

/** Set NEXT_PUBLIC_CONTACT_EMAIL in the environment. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "";

export const LEGAL_UPDATED = "24 December 2026";

/** How to reach whoever runs this site, as a sentence fragment. */
export function ContactLine() {
  return CONTACT_EMAIL ? (
    <>
      email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
    </>
  ) : (
    <strong>[contact address not set yet]</strong>
  );
}

/** Small links to the legal pages, for page footers. */
export function LegalLinks({ className }: { className?: string }) {
  return (
    <nav aria-label="Legal" className={cn("flex gap-5 text-sm", className)}>
      <Link href="/privacy" className="underline-offset-4 hover:underline">
        Privacy
      </Link>
      <Link href="/terms" className="underline-offset-4 hover:underline">
        Terms
      </Link>
    </nav>
  );
}
