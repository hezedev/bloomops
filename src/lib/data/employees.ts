import "server-only";

import { requireActiveUser, requireManager } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { Employee } from "@/types/database";

export async function listEmployees(): Promise<Employee[]> {
  await requireManager();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("*")
    .order("is_active", { ascending: false })
    .order("last_name")
    .order("first_name");

  if (error) {
    throw new Error("Unable to load staff records.");
  }

  return data;
}

export async function getEmployee(id: string): Promise<Employee | null> {
  await requireManager();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error("Unable to load this staff record.");
  }

  return data;
}

export async function getMyEmployeeRecord(): Promise<Employee | null> {
  const user = await requireActiveUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("*")
    .eq("profile_id", user.id)
    .maybeSingle();

  if (error) {
    throw new Error("Unable to load your employee record.");
  }

  return data;
}
