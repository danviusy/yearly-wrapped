import { createClient } from "@/lib/supabase/server";
import { buildConsentUrl } from "@/lib/google/drive";
import { siteUrl } from "@/lib/utils";
import { NextResponse, type NextRequest } from "next/server";

/** Sends the signed-in host to Google's consent screen for Drive access. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const base = siteUrl(request.nextUrl.origin);
  // Random value we check on the way back, so the reply can't be forged.
  const state = crypto.randomUUID();

  let consentUrl: string;
  try {
    consentUrl = buildConsentUrl(`${base}/api/drive/callback`, state);
  } catch {
    return NextResponse.redirect(`${base}/settings?drive=not-configured`);
  }

  const response = NextResponse.redirect(consentUrl);
  response.cookies.set("drive_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: base.startsWith("https://"),
    path: "/api/drive",
    maxAge: 600,
  });
  return response;
}
