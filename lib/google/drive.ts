/**
 * Minimal Google OAuth + Drive v3 helpers. Server only.
 *
 * Scope is drive.file: the app can see folders the host picks or the app
 * creates, and the files it uploads. It cannot read the rest of their Drive.
 */

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const DRIVE_API = "https://www.googleapis.com/drive/v3";

export class DriveError extends Error {
  constructor(
    message: string,
    public status: number,
    /** True when the host has to connect Drive again. */
    public needsReconnect = false,
  ) {
    super(message);
  }
}

function clientCredentials() {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  if (!id || !secret) {
    throw new Error("Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET.");
  }
  return { id, secret };
}

/** The Cloud project number, which is the first part of the OAuth client id. */
export function googleAppId() {
  return (process.env.GOOGLE_CLIENT_ID ?? "").split("-")[0];
}

export function buildConsentUrl(redirectUri: string, state: string) {
  const params = new URLSearchParams({
    client_id: clientCredentials().id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: DRIVE_SCOPE,
    // offline + consent makes Google return a refresh token every time.
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

async function tokenRequest(body: Record<string, string>) {
  const { id, secret } = clientCredentials();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: id, client_secret: secret, ...body }),
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const expired = json.error === "invalid_grant";
    throw new DriveError(
      expired
        ? "Google Drive access has expired or was removed. Reconnect Drive in Settings."
        : `Google sign-in failed: ${json.error_description ?? json.error ?? res.status}`,
      res.status,
      expired,
    );
  }
  return json as { access_token: string; refresh_token?: string; scope?: string };
}

export function exchangeCode(code: string, redirectUri: string) {
  return tokenRequest({
    code,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });
}

export async function getAccessToken(refreshToken: string) {
  const json = await tokenRequest({
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  return json.access_token;
}

export async function revokeToken(token: string) {
  await fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
    cache: "no-store",
  }).catch(() => {});
}

async function driveFetch(accessToken: string, url: string, init: RequestInit = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, ...init.headers },
    cache: "no-store",
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new DriveError(
      json?.error?.message ?? `Google Drive request failed (${res.status})`,
      res.status,
      res.status === 401,
    );
  }
  return res;
}

export async function getAccountEmail(accessToken: string) {
  try {
    const res = await driveFetch(
      accessToken,
      `${DRIVE_API}/about?fields=user(emailAddress)`,
    );
    const json = await res.json();
    return (json.user?.emailAddress as string) ?? null;
  } catch {
    return null;
  }
}

export type FolderInfo = {
  id: string;
  name: string;
  usable: boolean;
};

/**
 * Looks up a folder. Returns null when the app cannot see it (deleted, or the
 * host never granted this app access to it).
 */
export async function getFolder(
  accessToken: string,
  folderId: string,
): Promise<FolderInfo | null> {
  try {
    const res = await driveFetch(
      accessToken,
      `${DRIVE_API}/files/${encodeURIComponent(folderId)}?supportsAllDrives=true&fields=id,name,mimeType,trashed,capabilities(canAddChildren)`,
    );
    const f = await res.json();
    return {
      id: f.id,
      name: f.name,
      usable:
        f.mimeType === FOLDER_MIME &&
        !f.trashed &&
        f.capabilities?.canAddChildren !== false,
    };
  } catch (e) {
    if (e instanceof DriveError && (e.status === 404 || e.status === 403)) {
      return null;
    }
    throw e;
  }
}

/** Finds a folder by exact name inside a parent folder, if the app can see one. */
export async function findFolder(
  accessToken: string,
  name: string,
  parentId: string,
): Promise<string | null> {
  const quote = (v: string) => v.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const q = [
    `'${quote(parentId)}' in parents`,
    `name = '${quote(name)}'`,
    `mimeType = '${FOLDER_MIME}'`,
    "trashed = false",
  ].join(" and ");
  const params = new URLSearchParams({
    q,
    fields: "files(id)",
    pageSize: "1",
    orderBy: "createdTime",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });
  const res = await driveFetch(accessToken, `${DRIVE_API}/files?${params}`);
  const json = await res.json();
  return (json.files?.[0]?.id as string) ?? null;
}

/** Names of everything the app can see directly inside a folder. */
export async function listFileNames(accessToken: string, folderId: string) {
  const names: string[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q: `'${folderId.replace(/'/g, "\\'")}' in parents and trashed = false`,
      fields: "nextPageToken, files(name)",
      pageSize: "1000",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const res = await driveFetch(accessToken, `${DRIVE_API}/files?${params}`);
    const json = await res.json();
    for (const f of json.files ?? []) names.push(f.name as string);
    pageToken = json.nextPageToken;
  } while (pageToken);
  return names;
}

export async function createFolder(
  accessToken: string,
  name: string,
  parentId?: string,
) {
  const res = await driveFetch(
    accessToken,
    `${DRIVE_API}/files?supportsAllDrives=true&fields=id,name`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        mimeType: FOLDER_MIME,
        ...(parentId ? { parents: [parentId] } : {}),
      }),
    },
  );
  return (await res.json()) as { id: string; name: string };
}

export async function deleteFile(accessToken: string, fileId: string) {
  await driveFetch(
    accessToken,
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    { method: "DELETE" },
  ).catch(() => {});
}

/**
 * Moves a file to the Drive bin, where its owner can restore it for 30 days.
 * A file that is already gone counts as done.
 */
export async function trashFile(accessToken: string, fileId: string) {
  try {
    await driveFetch(
      accessToken,
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&fields=id`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trashed: true }),
      },
    );
  } catch (e) {
    if (e instanceof DriveError && e.status === 404) return;
    throw e;
  }
}

/**
 * Replaces the contents of a file the app created earlier. Returns false when
 * that file no longer exists or is in the bin, so the caller can make a new one.
 */
export async function replaceFileContents(
  accessToken: string,
  fileId: string,
  data: Blob,
  mimeType: string,
) {
  const id = encodeURIComponent(fileId);
  try {
    const res = await driveFetch(
      accessToken,
      `${DRIVE_API}/files/${id}?supportsAllDrives=true&fields=id,trashed`,
    );
    if ((await res.json()).trashed) return false;
    await driveFetch(
      accessToken,
      `https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media&supportsAllDrives=true&fields=id`,
      { method: "PATCH", headers: { "Content-Type": mimeType }, body: data },
    );
    return true;
  } catch (e) {
    if (e instanceof DriveError && e.status === 404) return false;
    throw e;
  }
}

/** Uploads one file into a folder and returns the new Drive file id. */
export async function uploadFile(
  accessToken: string,
  opts: { name: string; mimeType: string; folderId: string; data: Blob },
) {
  // Resumable upload: one request to open the session, one to send the bytes.
  const start = await driveFetch(
    accessToken,
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": opts.mimeType,
        "X-Upload-Content-Length": String(opts.data.size),
      },
      body: JSON.stringify({ name: opts.name, parents: [opts.folderId] }),
    },
  );
  const sessionUrl = start.headers.get("location");
  if (!sessionUrl) {
    throw new DriveError("Google Drive did not start the upload.", 500);
  }
  const done = await driveFetch(accessToken, sessionUrl, {
    method: "PUT",
    headers: { "Content-Type": opts.mimeType },
    body: opts.data,
  });
  const json = await done.json();
  return json.id as string;
}
