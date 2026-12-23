"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { compressPhoto } from "@/lib/compress";
import { IMAGE_TYPES, MAX_FILE_BYTES, PHOTO_BUCKET } from "@/lib/types";
import { Fireworks } from "@/components/fireworks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Picked = { key: string; file: File; preview: string };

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

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setError(null);
    const images = Array.from(list).filter((f) => f.type.startsWith("image/"));
    if (images.length > remaining) {
      setError(
        `You can add up to ${maxPhotos} ${maxPhotos === 1 ? "photo" : "photos"}. Only the first ${remaining} ${remaining === 1 ? "was" : "were"} added.`,
      );
    }
    const next = images.slice(0, remaining).map((file) => ({
      key: crypto.randomUUID(),
      file,
      preview: URL.createObjectURL(file),
    }));
    setPicked((current) => [...current, ...next]);
    if (fileInput.current) fileInput.current.value = "";
  };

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
      await postJson(`/api/guest/${token}/finish`, { name, submissionId });
      setStatus("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setStatus("idle");
    }
  };

  if (status === "done") {
    return (
      <div className="relative overflow-hidden rounded-2xl border bg-card px-6 py-16 text-center">
        <Fireworks intensity={1.6} />
        <div className="relative">
          <p className="text-sm uppercase tracking-[0.3em] text-primary">Sent</p>
          <h2 className="mt-3 text-4xl">
            Cheers, <span className="text-gold italic">{name.trim()}</span>
          </h2>
          <p className="mx-auto mt-3 max-w-xs text-sm text-muted-foreground">
            Your {picked.length === 1 ? "photo is" : `${picked.length} photos are`} in{" "}
            {albumName}. Happy New Year!
          </p>
        </div>
      </div>
    );
  }

  const sending = status === "sending";

  return (
    <form onSubmit={submit} className="space-y-6 rounded-2xl border bg-card p-6">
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
          <Label htmlFor="guest-photos">Your photos</Label>
          <span className="text-xs text-muted-foreground">
            {picked.length} of {maxPhotos} added
          </span>
        </div>

        <ul className="grid grid-cols-3 gap-3">
          {picked.map((p, i) => (
            <li key={p.key} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.preview}
                alt={`Selected photo ${i + 1}`}
                className="aspect-square w-full rounded-lg bg-muted object-cover"
              />
              {!sending && (
                <button
                  type="button"
                  onClick={() => remove(p.key)}
                  aria-label={`Remove photo ${i + 1}`}
                  className="absolute -right-2 -top-2 flex size-7 items-center justify-center rounded-full border bg-background text-foreground hover:bg-accent"
                >
                  <X className="size-4" aria-hidden />
                </button>
              )}
            </li>
          ))}
          {remaining > 0 && !sending && (
            <li>
              <label
                htmlFor="guest-photos"
                className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-primary/50 text-xs text-primary hover:bg-primary/5 focus-within:ring-1 focus-within:ring-ring"
              >
                <ImagePlus className="size-6" aria-hidden />
                Add {picked.length === 0 ? range : "more"}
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
    </form>
  );
}
