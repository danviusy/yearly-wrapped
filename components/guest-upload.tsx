"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { compressPhoto } from "@/lib/compress";
import { localNow, readTakenAt } from "@/lib/photo-date";
import { IMAGE_TYPES, MAX_CAPTION_LENGTH, MAX_FILE_BYTES, PHOTO_BUCKET } from "@/lib/types";
import { Fireworks } from "@/components/fireworks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Picked = {
  key: string;
  file: File;
  preview: string;
  /** "YYYY-MM-DDTHH:mm", or "" when unknown. */
  takenAt: string;
  /** True while the date is the one read from the photo file. */
  fromPhoto: boolean;
  caption: string;
};

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Something went wrong. Please try again.");
  return json;
}

export function GuestUpload({
  token,
  albumName,
  maxPhotos,
}: {
  token: string;
  albumName: string;
  maxPhotos: number;
}) {
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<Picked[]>([]);
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Free the preview images when the page goes away.
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  useEffect(
    () => () => pickedRef.current.forEach((p) => URL.revokeObjectURL(p.preview)),
    [],
  );

  const remaining = maxPhotos - picked.length;
  const range = useMemo(
    () => (maxPhotos === 1 ? "1 photo" : `1 to ${maxPhotos} photos`),
    [maxPhotos],
  );

  const addFiles = async (list: FileList | null) => {
    if (!list) return;
    setError(null);
    const images = Array.from(list).filter((f) => f.type.startsWith("image/"));
    if (images.length > remaining) {
      setError(
        `You can add up to ${maxPhotos} ${maxPhotos === 1 ? "photo" : "photos"}. Only the first ${remaining} ${remaining === 1 ? "was" : "were"} added.`,
      );
    }
    const chosen = images.slice(0, remaining);
    if (fileInput.current) fileInput.current.value = "";
    // Read the date from the original file: shrinking it later drops this data.
    const next = await Promise.all(
      chosen.map(async (file) => {
        const takenAt = (await readTakenAt(file)) ?? "";
        return {
          key: crypto.randomUUID(),
          file,
          preview: URL.createObjectURL(file),
          takenAt,
          fromPhoto: takenAt !== "",
          caption: "",
        };
      }),
    );
    setPicked((current) => [...current, ...next].slice(0, maxPhotos));
  };

  const setCaption = (key: string, caption: string) =>
    setPicked((current) => current.map((p) => (p.key === key ? { ...p, caption } : p)));

  const setDate = (key: string, takenAt: string) =>
    setPicked((current) =>
      current.map((p) => (p.key === key ? { ...p, takenAt, fromPhoto: false } : p)),
    );

  const remove = (key: string) => {
    setPicked((current) => {
      const gone = current.find((p) => p.key === key);
      if (gone) URL.revokeObjectURL(gone.preview);
      return current.filter((p) => p.key !== key);
    });
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status === "sending") return;
    if (!name.trim()) return setError("Please enter your name.");
    if (picked.length < 1) return setError("Attach at least 1 photo.");

    setStatus("sending");
    setError(null);
    try {
      setProgress("Preparing your photos…");
      const blobs: Blob[] = [];
      for (const { file } of picked) {
        const blob = await compressPhoto(file);
        if (blob === file && /hei[cf]/i.test(file.type)) {
          throw new Error(
            `Your browser can't read "${file.name}" (HEIC). Save it as a JPEG and add it again.`,
          );
        }
        if (!IMAGE_TYPES[blob.type]) {
          throw new Error(`"${file.name}" is not a photo type we can accept. Try a JPEG or PNG.`);
        }
        if (blob.size > MAX_FILE_BYTES) {
          throw new Error(`"${file.name}" is too large. Photos must be under 15 MB.`);
        }
        blobs.push(blob);
      }

      const { submissionId, uploads } = await postJson(`/api/guest/${token}/start`, {
        name,
        files: blobs.map((b) => ({ type: b.type, size: b.size })),
      });

      const storage = createClient().storage.from(PHOTO_BUCKET);
      for (let i = 0; i < blobs.length; i++) {
        setProgress(`Uploading photo ${i + 1} of ${blobs.length}…`);
        const { error: uploadError } = await storage.uploadToSignedUrl(
          uploads[i].path,
          uploads[i].token,
          blobs[i],
          { contentType: blobs[i].type },
        );
        if (uploadError) {
          throw new Error(`Photo ${i + 1} did not upload. Check your connection and try again.`);
        }
      }

      setProgress("Finishing up…");
      await postJson(`/api/guest/${token}/finish`, {
        name,
        submissionId,
        dates: Object.fromEntries(picked.map((p, i) => [i, p.takenAt || null])),
        captions: Object.fromEntries(picked.map((p, i) => [i, p.caption])),
      });
      setStatus("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setStatus("idle");
    }
  };

  if (status === "done") {
    return (
      <div className="relative overflow-hidden rounded-lg bg-card px-6 py-14">
        <Fireworks intensity={1.6} />
        <div className="relative">
          <h2 className="break-words text-4xl">Thanks, {name.trim()}.</h2>
          <p className="mt-3 max-w-xs text-muted-foreground">
            Your {picked.length === 1 ? "photo is" : `${picked.length} photos are`} in{" "}
            {albumName}. Happy New Year!
          </p>
        </div>
      </div>
    );
  }

  const sending = status === "sending";
  const maxDate = localNow();

  return (
    <form onSubmit={submit} className="space-y-6 rounded-lg bg-card p-6">
      <div className="space-y-2">
        <Label htmlFor="guest-name">Your name</Label>
        <Input
          id="guest-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          autoComplete="name"
          placeholder="So the host knows who these are from"
          disabled={sending}
          required
          className="h-11"
        />
      </div>

      <div className="space-y-3">
        <div className="flex items-baseline justify-between">
          <span className="text-sm font-medium leading-none">Your photos</span>
          <span className="text-xs text-muted-foreground">
            {picked.length} of {maxPhotos} added
          </span>
        </div>

        <ul className="space-y-5">
          {picked.map((p, i) => (
            <li key={p.key} className="flex items-start gap-4">
              <span className="print w-24 shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.preview} alt={`Selected photo ${i + 1}`} />
              </span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <Label htmlFor={`taken-${p.key}`}>When was photo {i + 1} taken?</Label>
                <Input
                  id={`taken-${p.key}`}
                  type="datetime-local"
                  value={p.takenAt}
                  max={maxDate}
                  onChange={(e) => setDate(p.key, e.target.value)}
                  disabled={sending}
                  aria-describedby={`taken-hint-${p.key}`}
                  className="h-10"
                />
                <p id={`taken-hint-${p.key}`} className="text-xs text-muted-foreground">
                  {p.fromPhoto
                    ? "Read from the photo. Change it if it's wrong."
                    : p.takenAt
                      ? "Set by you."
                      : "This photo has no date saved in it. Add one if you know it."}
                </p>
                <Label htmlFor={`caption-${p.key}`} className="block pt-2">
                  Caption <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id={`caption-${p.key}`}
                  value={p.caption}
                  onChange={(e) => setCaption(p.key, e.target.value)}
                  maxLength={MAX_CAPTION_LENGTH}
                  disabled={sending}
                  className="h-10"
                />
                {!sending && (
                  <button
                    type="button"
                    onClick={() => remove(p.key)}
                    className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                  >
                    Remove photo {i + 1}
                  </button>
                )}
              </div>
            </li>
          ))}
          {remaining > 0 && !sending && (
            <li>
              <label
                htmlFor="guest-photos"
                className="flex h-20 cursor-pointer items-center justify-center gap-2 rounded-sm border border-dashed border-primary/60 text-sm text-primary hover:bg-primary/10 focus-within:ring-1 focus-within:ring-ring"
              >
                <ImagePlus className="size-5" aria-hidden />
                {picked.length === 0 ? `Add ${range}` : "Add another photo"}
                <input
                  ref={fileInput}
                  id="guest-photos"
                  type="file"
                  accept="image/*"
                  multiple={remaining > 1}
                  onChange={(e) => addFiles(e.target.files)}
                  className="sr-only"
                />
              </label>
            </li>
          )}
        </ul>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}

      <Button
        type="submit"
        size="lg"
        disabled={sending || picked.length < 1}
        className="h-12 w-full text-base"
      >
        {sending ? progress : picked.length > 0 ? `Send ${picked.length === 1 ? "photo" : `${picked.length} photos`}` : "Send photos"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Only the hosts of this album will see your photos. By sending you
        agree to the{" "}
        <a href="/terms" target="_blank" className="underline underline-offset-4">
          Terms
        </a>{" "}
        and{" "}
        <a href="/privacy" target="_blank" className="underline underline-offset-4">
          Privacy Policy
        </a>
        .
      </p>
    </form>
  );
}
