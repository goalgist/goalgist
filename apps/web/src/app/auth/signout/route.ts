import { NextResponse, type NextRequest } from "next/server";
import { requestOrigin } from "@/lib/request-origin";
import { DEV_AUTO_SIGN_IN_OFF } from "@/lib/dev-auth";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const response = NextResponse.redirect(`${requestOrigin(request)}/`, { status: 303 });
  // In development, stay signed out instead of being signed straight back in as the dev user.
  if (process.env.NODE_ENV === "development") {
    response.cookies.set(DEV_AUTO_SIGN_IN_OFF, "1", { path: "/", httpOnly: true, sameSite: "lax" });
  }
  return response;
}
