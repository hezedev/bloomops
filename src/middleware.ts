import type { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

// OpenNext currently runs this compatibility convention at the edge. Next.js
// 16's Node-based proxy convention can replace it once the adapter supports it.
export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
