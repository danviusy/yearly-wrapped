import { createClient } from "@/lib/supabase/server";
import { NextResponse, type NextRequest } from "next/server";

/** Google sends the host back here after sign-in. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next") ?? "/albums";
  // Only allow redirects to pages inside this app.
  const next =
    nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/albums";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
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
