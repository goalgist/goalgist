import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEV_AUTO_SIGN_IN_OFF } from "@/lib/dev-auth";

/**
 * Keeps the web session fresh: Supabase access tokens expire, and this refreshes them into cookies
 * before pages render. Pages still check the user themselves; this only refreshes.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        },
      },
    },
  );
  const { data } = await supabase.auth.getUser();

  // Local development only: sign in as the seeded dev user when nobody is signed in,
  // unless they signed out on purpose (that sets DEV_AUTO_SIGN_IN_OFF until the next manual sign-in).
  if (!data.user && shouldAutoSignIn(request)) {
    const { error } = await supabase.auth.signInWithPassword({
      email: process.env.DEV_AUTO_SIGN_IN_EMAIL!,
      password: process.env.DEV_AUTO_SIGN_IN_PASSWORD!,
    });
    if (error) console.warn("[goalgist] dev auto sign-in failed:", error.message);
  }
  return response;
}

function shouldAutoSignIn(request: NextRequest): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    !!process.env.DEV_AUTO_SIGN_IN_EMAIL &&
    !!process.env.DEV_AUTO_SIGN_IN_PASSWORD &&
    !request.cookies.has(DEV_AUTO_SIGN_IN_OFF) &&
    !request.nextUrl.pathname.startsWith("/auth/")
  );
}

export const config = {
  // Pages only: the API authenticates with bearer tokens, and static files need no session.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
