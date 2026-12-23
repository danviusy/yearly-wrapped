import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { DriveError, getAccessToken, googleAppId } from "@/lib/google/drive";
import { NextResponse } from "next/server";

/**
 * Gives the signed-in host a short-lived access token for their own Drive so
 * the browser can open Google's folder picker.
 */
export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: connection } = await admin
    .from("drive_connections")
    .select("refresh_token")
    .eq("user_id", userId)
    .maybeSingle();
  if (!connection) {
    return NextResponse.json({ error: "Google Drive is not connected." }, { status: 400 });
  }

  try {
    const accessToken = await getAccessToken(connection.refresh_token);
    return NextResponse.json(
      { accessToken, appId: googleAppId() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    const message =
      e instanceof DriveError ? e.message : "Could not reach Google Drive.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
