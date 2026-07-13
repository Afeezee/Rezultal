import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { roleHome, type Role } from "@/lib/roles";

// Public paths that never require auth. Everything else requires a signed-in
// user. NOTE: the authoritative access check lives in each page/route via
// `requireRole` (resource-based). This proxy is UX-level defense-in-depth:
// it avoids rendering protected pages for the wrong role and keeps redirects
// snappy.
const PUBLIC_PREFIXES = ["/sign-in", "/sign-up", "/onboarding", "/api/webhooks"];

function isPublic(pathname: string): boolean {
  if (pathname === "/") return true;
  return PUBLIC_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

// Map a top-level segment to the role that owns it.
const SEGMENT_ROLE: Record<string, Role> = {
  "/student": "student",
  "/staff": "staff",
  "/admin": "admin",
};

function requiredRoleFor(pathname: string): Role | null {
  for (const [segment, role] of Object.entries(SEGMENT_ROLE)) {
    if (pathname === segment || pathname.startsWith(`${segment}/`)) return role;
  }
  return null;
}

export default clerkMiddleware(async (auth, req) => {
  const { pathname } = req.nextUrl;
  if (isPublic(pathname)) return;

  const { userId, sessionClaims, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn({ returnBackUrl: req.url });

  const role = sessionClaims?.role ?? null;

  // Signed in but no role yet → onboarding (an admin assigns the role).
  if (!role) {
    return NextResponse.redirect(new URL("/onboarding", req.url));
  }

  // Enforce per-segment ownership: each role owns exactly one dashboard
  // segment, EXCEPT admin may also enter /staff — an admin (e.g. a college
  // officer) can simultaneously hold a `staff` DB record (HOD/lecturer) and
  // needs to reach the HOD assignment UI, which is gated by the `staff`
  // table, not the coarse Clerk role.
  const needed = requiredRoleFor(pathname);
  if (needed && needed !== role && !(needed === "staff" && role === "admin")) {
    return NextResponse.redirect(new URL(roleHome[role], req.url));
  }
});

export const config = {
  matcher: [
    // Run on everything except Next internals and static asset files.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes.
    "/(api|trpc)(.*)",
  ],
};
