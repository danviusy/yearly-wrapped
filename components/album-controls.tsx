"use client";

import { useState, useTransition } from "react";
import {
  deleteAlbum,
  deleteSubmission,
  retryDriveSync,
  updateAlbum,
  type ActionResult,
} from "@/app/(host)/actions";
import { Button } from "@/components/ui/button";
import { MAX_PHOTOS_CEILING } from "@/lib/types";

function useAction() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult>({});
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      setResult({});
      setResult((await fn()) ?? {});
    });
  return { pending, result, run };
}

function Feedback({ result }: { result: ActionResult }) {
  if (result.error) {
    return (
      <p role="alert" className="text-sm text-red-300">
        {result.error}
      </p>
    );
  }
  if (result.message) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {result.message}
      </p>
    );
  }
  return null;
}

export function AlbumSettings({
  albumId,
  albumName,
  maxPhotos,
  isOpen,
  drivePerPerson,
}: {
  albumId: string;
  albumName: string;
  maxPhotos: number;
  isOpen: boolean;
  drivePerPerson: boolean;
}) {
  const { pending, result, run } = useAction();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
        <label className="flex items-center gap-2">
          Photos per person: 1 to
          <select
            value={maxPhotos}
            disabled={pending}
            onChange={(e) =>
              run(() => updateAlbum(albumId, { max_photos: Number(e.target.value) }))
            }
            className="h-9 rounded-md border border-input bg-background px-2"
          >
            {Array.from({ length: MAX_PHOTOS_CEILING }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2">
          Drive folders:
          <select
            value={drivePerPerson ? "person" : "album"}
            disabled={pending}
            onChange={(e) =>
              run(() =>
                updateAlbum(albumId, { drive_per_person: e.target.value === "person" }),
              )
            }
            className="h-9 rounded-md border border-input bg-background px-2"
          >
            <option value="album">One folder for the album</option>
            <option value="person">A folder for each person</option>
          </select>
        </label>

        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => run(() => updateAlbum(albumId, { is_open: !isOpen }))}
        >
          {isOpen ? "Stop accepting photos" : "Reopen album"}
        </Button>

        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          className="text-red-300 hover:text-red-200"
          onClick={() => {
            if (
              window.confirm(
                `Delete "${albumName}" and all its photos here? Copies already in Google Drive are kept.`,
              )
            ) {
              run(() => deleteAlbum(albumId));
            }
          }}
        >
          Delete album
        </Button>
      </div>
      <Feedback result={result} />
    </div>
  );
}

export function RetrySyncButton({ albumId }: { albumId: string }) {
  const { pending, result, run } = useAction();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => run(() => retryDriveSync(albumId))}
      >
        {pending ? "Copying to Drive…" : "Copy to Drive now"}
      </Button>
      <Feedback result={result} />
    </div>
  );
}

export function DeleteSubmissionButton({
  albumId,
  submissionId,
  guestName,
}: {
  albumId: string;
  submissionId: string;
  guestName: string;
}) {
  const { pending, result, run } = useAction();
  return (
    <div className="flex items-center gap-3">
      <Feedback result={result} />
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        className="text-muted-foreground hover:text-red-200"
        onClick={() => {
          if (
            window.confirm(
              `Remove ${guestName}'s photos from this album? Copies in Google Drive are moved to the Drive bin.`,
            )
          ) {
            run(() => deleteSubmission(albumId, submissionId));
          }
        }}
      >
        {pending ? "Removing…" : "Remove"}
      </Button>
    </div>
  );
}
