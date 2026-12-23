import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { DRIVE_SCOPE, exchangeCode, getAccountEmail } from "@/lib/google/drive";
import { siteUrl } from "@/lib/utils";
import { NextResponse, type NextRequest } from "next/server";

/** Google sends the host back here after they approve (or refuse) Drive access. */
export async function GET(request: NextRequest) {
  const base = siteUrl(request.nextUrl.origin);
  const back = (result: string) => {
    const response = NextResponse.redirect(`${base}/settings?drive=${result}`);
    response.cookies.delete({ name: "drive_oauth_state", path: "/api/drive" });
    return response;
  };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return NextResponse.redirect(`${base}/`);

  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const expected = request.cookies.get("drive_oauth_state")?.value;

  if (searchParams.get("error")) return back("cancelled");
  if (!code || !state || !expected || state !== expected) return back("error");

  try {
    const tokens = await exchangeCode(code, `${base}/api/drive/callback`);
    // The host can untick the Drive permission on Google's consent screen.
    if (tokens.scope && !tokens.scope.split(" ").includes(DRIVE_SCOPE)) {
      return back("no-permission");
    }
    if (!tokens.refresh_token) return back("error");

    const email = await getAccountEmail(tokens.access_token);
    const admin = createAdminClient();
    const { error } = await admin.from("drive_connections").upsert({
      user_id: userId,
      refresh_token: tokens.refresh_token,
      google_email: email,
      // A new connection may be a different Google account, so the old
      // folder choice no longer applies.
      root_folder_id: null,
      root_folder_name: null,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    return back("connected");
  } catch (e) {
    console.error("Drive connect failed", e);
    return back("error");
  }
}
