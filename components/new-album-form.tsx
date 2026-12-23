"use client";

import { useActionState } from "react";
import { createAlbum, type ActionResult } from "@/app/(host)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_PHOTOS_CEILING } from "@/lib/types";

export function NewAlbumForm() {
  const [state, action, pending] = useActionState<ActionResult, FormData>(
    createAlbum,
    {},
  );

  return (
    <form action={action} className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="name">Album name</Label>
        <Input
          id="name"
          name="name"
          placeholder="New Years"
          maxLength={80}
          required
          autoFocus
        />
        <p className="text-xs text-muted-foreground">
          Also used as the folder name in Google Drive.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="max_photos">Photos per person</Label>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">1 to</span>
          <Input
            id="max_photos"
            name="max_photos"
            type="number"
            min={1}
            max={MAX_PHOTOS_CEILING}
            defaultValue={3}
            required
            className="w-20"
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Each person must add at least 1 photo and at most this many.
        </p>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium leading-none">
          Google Drive folders
        </legend>
        <p className="text-xs text-muted-foreground">
          Only matters if you connect Google Drive. You can change it later.
        </p>
        {[
          {
            value: "album",
            title: "One folder for the album",
            path: "Wrapped / New Years / photos",
          },
          {
            value: "person",
            title: "A folder for each person",
            path: "Wrapped / New Years / Their name / photos",
          },
        ].map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[:checked]:border-primary"
          >
            <input
              type="radio"
              name="drive_layout"
              value={option.value}
              defaultChecked={option.value === "album"}
              className="mt-1 accent-[hsl(var(--primary))]"
            />
            <span>
              <span className="block text-sm">{option.title}</span>
              <span className="block text-xs text-muted-foreground">{option.path}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {state.error && (
        <p role="alert" className="text-sm text-red-300">
          {state.error}
        </p>
      )}

      <Button type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create album"}
      </Button>
    </form>
  );
}
