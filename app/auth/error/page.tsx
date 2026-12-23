import Link from "next/link";
import { Button } from "@/components/ui/button";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <main className="horizon flex min-h-svh justify-center p-6 pt-[18svh]">
      <div className="w-full max-w-sm">
        <h1 className="text-4xl">Sign-in didn&rsquo;t work</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {error ?? "Something went wrong while signing you in."}
        </p>
        <Button asChild className="mt-6">
          <Link href="/">Try again</Link>
        </Button>
      </div>
    </main>
  );
}
