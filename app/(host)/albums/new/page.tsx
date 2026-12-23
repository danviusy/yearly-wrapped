import Link from "next/link";
import { NewAlbumForm } from "@/components/new-album-form";

export default function NewAlbumPage() {
  return (
    <div className="mx-auto max-w-md space-y-8">
      <div>
        <Link href="/albums" className="text-sm text-muted-foreground hover:text-foreground">
          All albums
        </Link>
        <h1 className="mt-3 text-4xl">New album</h1>
      </div>
      <NewAlbumForm />
    </div>
  );
}
