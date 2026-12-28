import { createClient } from "@/lib/supabase/server";
import { NextResponse, type NextRequest } from "next/server";

/** Google sends the host back here after sign-in. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  // Where sign-in was started from (e.g. a co-host invite link), remembered in
  // a short-lived cookie by the sign-in button.
  const remembered = request.cookies.get("after_sign_in")?.value;
  const nextParam =
    searchParams.get("next") ??
    (remembered?.startsWith("%2F") ? decodeURIComponent(remembered) : remembered) ??
    "/albums";
  // Only allow redirects to pages inside this app.
  const next =
    nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/albums";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const response = NextResponse.redirect(`${origin}${next}`);
      response.cookies.delete("after_sign_in");
      return response;
    }
    return NextResponse.redirect(
      `${origin}/auth/error?error=${encodeURIComponent(error.message)}`,
    );
  }

  const reason =
    searchParams.get("error_description") ?? "Google did not return a sign-in code.";
  return NextResponse.redirect(
    `${origin}/auth/error?error=${encodeURIComponent(reason)}`,
  );
}
