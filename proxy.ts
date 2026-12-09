import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { env } from "@/lib/env";
import { HOME_ROUTE } from "@/lib/home-route";
import { safeNextPath } from "@/lib/auth/next-path";

// Next 16 renamed `middleware` to `proxy`. Refreshes the Supabase session cookie
// AND gates access: every route is auth-by-default except the public allowlist —
// the nav menu stays visible but its destinations aren't reachable without a session.
// /auth/set-password is public: the invited user arrives via a magic link and
// the session is established client-side (URL hash / PKCE code), so there's no
// server cookie yet — gating it would bounce them to /login before they can set
// their password.
// /check-in is the public patient self check-in page (cmr-be #798, handoff
// .personal/handoff-autoregistro-qr-diario.md): a patient scans a front-desk-printed QR with their
// own phone and has no CMR account at all, so it can never require a session — confirmed with the
// owner before touching this file (it gates every other route in the app).
const PUBLIC_PATHS = new Set(["/login", "/auth/set-password", "/check-in"]);

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    env.SUPABASE_URL,
    env.SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Touch the session so @supabase/ssr refreshes it when needed.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.has(pathname);

  // Auth-by-default: no session + non-public route → /login.
  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    // Remember where they were going, so the login sends them back there (the Claude connector's
    // consent page must keep its authorization_id). The login only follows it via safeNextPath.
    url.search = "";
    const next = safeNextPath(`${pathname}${request.nextUrl.search}`);
    if (next) url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  }

  // Already signed in and landing on /login → where they were going, else home.
  if (user && pathname === "/login") {
    const next = safeNextPath(request.nextUrl.searchParams.get("next"));
    return NextResponse.redirect(new URL(next ?? HOME_ROUTE, request.url));
  }

  return response;
}

export const config = {
  matcher: [
    // Run on all paths except static assets and image files.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
