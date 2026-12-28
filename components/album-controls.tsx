"use client";

import { useState, useTransition } from "react";
import {
  createCohostInvite,
  deleteAlbum,
  deleteSubmission,
  disableCohostInvite,
  leaveAlbum,
  removeCohost,
  retryDriveSync,
  updateAlbum,
  type ActionResult,
} from "@/app/(host)/actions";
import { Button } from "@/components/ui/button";
import { ShareLink } from "@/components/share-link";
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
  isOwner,
}: {
  albumId: string;
  albumName: string;
  maxPhotos: number;
  isOpen: boolean;
  drivePerPerson: boolean;
  /** Co-hosts don't get the Google Drive setting or the delete button. */
  isOwner: boolean;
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

        {isOwner && (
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
        )}

        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => run(() => updateAlbum(albumId, { is_open: !isOpen }))}
        >
          {isOpen ? "Stop accepting photos" : "Reopen album"}
        </Button>

        {isOwner && (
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
        )}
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

export type Cohost = { user_id: string; email: string | null; name: string | null };

/** For the album's owner: the co-host invite link and who has joined. */
export function CohostPanel({
  albumId,
  inviteUrl,
  cohosts,
}: {
  albumId: string;
  inviteUrl: string | null;
  cohosts: Cohost[];
}) {
  const { pending, result, run } = useAction();

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        A co-host signs in with their own Google account and can do what you
        can on this album, except delete it or change anything about Google
        Drive.
      </p>

      {inviteUrl ? (
        <>
          <ShareLink url={inviteUrl} label="Co-host invite link" />
          <div className="flex flex-wrap gap-3">
            <Button
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => {
                if (window.confirm("Make a new invite link? The current one will stop working.")) {
                  run(() => createCohostInvite(albumId));
                }
              }}
            >
              Replace link
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => run(() => disableCohostInvite(albumId))}
            >
              Turn link off
            </Button>
          </div>
        </>
      ) : (
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => run(() => createCohostInvite(albumId))}
        >
          Create co-host invite link
        </Button>
      )}

      {cohosts.length > 0 && (
        <ul className="divide-y border-y text-sm">
          {cohosts.map((cohost) => {
            const label = cohost.name ?? cohost.email ?? "Co-host";
            return (
              <li key={cohost.user_id} className="flex items-center justify-between gap-4 py-2">
                <span className="min-w-0 break-words">
                  {label}
                  {cohost.name && cohost.email && (
                    <span className="ml-2 text-muted-foreground">{cohost.email}</span>
                  )}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  className="shrink-0 text-muted-foreground hover:text-red-200"
                  onClick={() => {
                    if (window.confirm(`Remove ${label} as a co-host?`)) {
                      run(() => removeCohost(albumId, cohost.user_id));
                    }
                  }}
                >
                  Remove
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <Feedback result={result} />
    </div>
  );
}

/** For a co-host: step away from the album. */
export function LeaveAlbumButton({ albumId, albumName }: { albumId: string; albumName: string }) {
  const { pending, result, run } = useAction();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => {
          if (window.confirm(`Stop co-hosting "${albumName}"? You'll need a new invite to come back.`)) {
            run(() => leaveAlbum(albumId));
          }
        }}
      >
        Leave album
      </Button>
      <Feedback result={result} />
    </div>
  );
}
