import { AppShell } from "@/components/app-shell";
import { requireActiveUser } from "@/lib/auth/dal";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const user = await requireActiveUser();
  return <AppShell user={user}>{children}</AppShell>;
}
