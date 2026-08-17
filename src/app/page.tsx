import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth/dal";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getCurrentUser();
  redirect(user?.isActive ? "/overview" : "/login");
}
