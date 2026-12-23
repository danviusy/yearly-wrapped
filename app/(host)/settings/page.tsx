import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";
import { DriveSettings } from "@/components/drive-settings";

const NOTICES: Record<string, { text: string; bad?: boolean }> = {
  connected: { text: "Google Drive is connected. Now choose where photos should go." },
  cancelled: { text: "Google Drive was not connected.", bad: true },
  "no-permission": {
    text: "Drive permission was not ticked on Google's screen. Connect again and allow access.",
    bad: true,
  },
  "not-configured": {
    text: "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local, then restart the app.",
    bad: true,
  },
  error: { text: "Could not connect Google Drive. Please try again.", bad: true },
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ drive?: string }>;
}) {
  const { drive: driveParam } = await searchParams;
  const notice = driveParam ? NOTICES[driveParam] : undefined;

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  const { data: connection } = await createAdminClient()
    .from("drive_connections")
    .select("google_email, root_folder_name")
    .eq("user_id", claims?.sub ?? "")
    .maybeSingle();

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div>
        <h1 className="text-4xl">Settings</h1>
        {typeof claims?.email === "string" && (
          <p className="mt-2 text-sm text-muted-foreground">Signed in as {claims.email}</p>
        )}
      </div>

      <section className="space-y-5 rounded-xl border bg-card p-6">
        <div>
          <h2 className="text-2xl">Google Drive</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Copy every submitted photo into your Drive, sorted into one folder
            per album. This app can only see the folder you choose and the
            photos it adds, nothing else in your Drive.
          </p>
        </div>

        {notice && (
          <p
            role={notice.bad ? "alert" : "status"}
            className={`rounded-lg border px-3 py-2 text-sm ${
              notice.bad ? "border-destructive/50 text-red-200" : "border-primary/40 text-primary"
            }`}
          >
            {notice.text}
          </p>
        )}

        {connection ? (
          <DriveSettings
            email={connection.google_email}
            folderName={connection.root_folder_name}
          />
        ) : (
          <Button asChild>
            {/* Plain link: this is a full-page trip to Google and back. */}
            <a href="/api/drive/connect">Connect Google Drive</a>
          </Button>
        )}
      </section>
    </div>
  );
}
