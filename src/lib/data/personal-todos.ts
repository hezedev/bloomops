import "server-only";

import { requireManager } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { PersonalTodo } from "@/types/database";

export async function listPersonalTodos(): Promise<PersonalTodo[]> {
  await requireManager();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("personal_todos")
    .select("id, owner_id, title, notes, scope, due_on, is_completed, completed_at, created_at, updated_at")
    .order("is_completed", { ascending: true })
    .order("due_on", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) throw new Error("Your personal to-dos could not be loaded.");
  return data;
}
