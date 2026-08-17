import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import { canManageOperations } from "@/lib/domain/authorization";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { AppRole } from "@/types/database";

export type CurrentUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  displayName: string;
  role: AppRole;
  isActive: boolean;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, first_name, last_name, display_name, role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return null;
  }

  const fallbackName = [profile.first_name, profile.last_name]
    .filter(Boolean)
    .join(" ");

  return {
    id: profile.id,
    email: user.email ?? "Unknown email",
    firstName: profile.first_name,
    lastName: profile.last_name,
    displayName: profile.display_name || fallbackName || user.email || "Staff member",
    role: profile.role,
    isActive: profile.is_active,
  };
});

export async function requireActiveUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (!user.isActive) {
    redirect("/account-disabled");
  }

  return user;
}

export async function requireManager(): Promise<CurrentUser> {
  const user = await requireActiveUser();

  if (!canManageOperations(user.role)) {
    redirect("/access-denied");
  }

  return user;
}
