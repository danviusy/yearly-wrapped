"use client";

import { useState, useTransition } from "react";
import { FolderOpen, FolderPlus } from "lucide-react";
import {
  chooseDriveFolder,
  createDriveFolder,
  disconnectDrive,
  type ActionResult,
} from "@/app/(host)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/* eslint-disable @typescript-eslint/no-explicit-any */

let pickerLoading: Promise<void> | null = null;

/** Loads Google's folder picker script once. */
function loadPicker() {
  pickerLoading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://apis.google.com/js/api.js";
    script.async = true;
    script.onload = () =>
      (window as any).gapi.load("picker", { callback: resolve, onerror: reject });
    script.onerror = () => {
      pickerLoading = null;
      reject(new Error("Could not load Google's folder picker."));
    };
    document.head.appendChild(script);
  });
  return pickerLoading;
}

export function DriveSettings({
  email,
  folderName,
}: {
  email: string | null;
  folderName: string | null;
}) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult>({});
  const [newName, setNewName] = useState("Wrapped");

  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      setResult({});
      setResult((await fn()) ?? {});
    });

  const openPicker = async () => {
    setResult({});
    try {
      const [tokenResponse] = await Promise.all([
        fetch("/api/drive/token", { cache: "no-store" }),
        loadPicker(),
      ]);
      const token = await tokenResponse.json();
      if (!tokenResponse.ok) throw new Error(token.error);

      const picker = (window as any).google.picker;
      const view = new picker.DocsView(picker.ViewId.FOLDERS)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(true)
        .setMimeTypes("application/vnd.google-apps.folder")
        .setMode(picker.DocsViewMode.LIST);

      const builder = new picker.PickerBuilder()
        .addView(view)
        .setTitle("Choose where photos should go")
        .setOAuthToken(token.accessToken)
        .setAppId(token.appId)
        .setCallback((data: any) => {
          if (data[picker.Response.ACTION] !== picker.Action.PICKED) return;
          const doc = data[picker.Response.DOCUMENTS]?.[0];
          const id = doc?.[picker.Document.ID];
          if (id) run(() => chooseDriveFolder(id));
        });
      const apiKey = process.env.NEXT_PUBLIC_GOOGLE_API_KEY;
      if (apiKey) builder.setDeveloperKey(apiKey);
      builder.build().setVisible(true);
    } catch (e) {
      setResult({
        error: e instanceof Error && e.message ? e.message : "Could not open the folder picker.",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          Connected{email ? <> as <span className="font-medium">{email}</span></> : null}
        </p>
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          className="text-muted-foreground"
          onClick={() => {
            if (window.confirm("Disconnect Google Drive? Photos already in Drive stay there.")) {
              run(disconnectDrive);
            }
          }}
        >
          Disconnect
        </Button>
      </div>

      <div className="rounded-lg border bg-background/40 p-4">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">
          Destination folder
        </p>
        {folderName ? (
          <p className="mt-1 flex items-center gap-2 font-display text-2xl">
            <FolderOpen className="size-5 text-primary" aria-hidden />
            {folderName}
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">
            None chosen yet. Photos won&rsquo;t be copied to Drive until you pick one.
          </p>
        )}
        {folderName && (
          <p className="mt-2 text-sm text-muted-foreground">
            Each album gets its own folder inside, e.g. {folderName} / New Years.
          </p>
        )}
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => createDriveFolder(newName));
          }}
        >
          <Label htmlFor="folder-name">Create a new folder</Label>
          <div className="flex gap-2">
            <Input
              id="folder-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={100}
              required
            />
            <Button type="submit" variant="outline" disabled={pending} className="shrink-0">
              <FolderPlus aria-hidden /> Create
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Added to the top level of My Drive.</p>
        </form>

        <div className="space-y-2">
          <p className="text-sm font-medium leading-none">Or use one you already have</p>
          <Button variant="outline" disabled={pending} onClick={openPicker}>
            <FolderOpen aria-hidden /> Choose an existing folder
          </Button>
        </div>
      </div>

      {result.error && (
        <p role="alert" className="text-sm text-red-300">
          {result.error}
        </p>
      )}
      {result.message && (
        <p role="status" className="text-sm text-primary">
          {result.message}
        </p>
      )}
    </div>
  );
}
