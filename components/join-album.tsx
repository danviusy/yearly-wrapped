"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { joinAlbum } from "@/app/(host)/actions";
import { Button } from "@/components/ui/button";

export function JoinAlbum({ token, albumName }: { token: string; albumName: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Button
          size="lg"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const result = await joinAlbum(token);
              if (result?.error) setError(result.error);
            })
          }
        >
          {pending ? "Joining…" : `Join ${albumName} as co-host`}
        </Button>
        <Button asChild size="lg" variant="ghost">
          <Link href="/albums">Not now</Link>
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
