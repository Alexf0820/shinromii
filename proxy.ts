import { NextResponse, type NextRequest } from "next/server";

// Strip retired URL credentials before rendering/Flight serialization, including legacy bookmarks.
// This is not the auth guard: every admin page still verifies its signed cookie server-side.
export function proxy(request: NextRequest) {
  if (!request.nextUrl.searchParams.has("adminKey")) {
    // The admin pages are dynamically rendered. Next stamps the nonce on its boot scripts.
    const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
    const dev = process.env.NODE_ENV === "development";
    const policy = [
      "default-src 'self'",
      "script-src 'self' 'nonce-" + nonce + "'" + (dev ? " 'unsafe-eval'" : ""),
      "script-src-attr 'none'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
      "font-src 'self'", "connect-src 'self'" + (dev ? " ws: wss:" : ""),
      "worker-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
    ].join("; ");
    const headers = new Headers(request.headers);
    headers.set("Content-Security-Policy", policy);
    headers.set("x-nonce", nonce);
    const response = NextResponse.next({request:{headers}});
    response.headers.set("Content-Security-Policy", policy);
    // Keep the Origin of same-site forms, never disclose an admin URL cross-origin.
    response.headers.set("Referrer-Policy", "same-origin");
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    return response;
  }
  const clean = request.nextUrl.clone();
  clean.search = "";
  const response = NextResponse.redirect(clean, 303);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
export const config = { matcher: "/admin/:path*" };
