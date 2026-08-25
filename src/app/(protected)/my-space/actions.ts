"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireManager } from "@/lib/auth/dal";
import { personalTodoSchema, type FormState } from "@/lib/domain/validation";
import { createClient } from "@/lib/supabase/server";

const idSchema = z.string().uuid();

export async function createPersonalTodoAction(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireManager();
  const parsed = personalTodoSchema.safeParse({
    title: formData.get("title"),
    notes: formData.get("notes"),
    scope: formData.get("scope"),
    due_on: formData.get("due_on"),
  });
  if (!parsed.success) {
    return {
      message: "Check the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("personal_todos").insert({
    owner_id: user.id,
    ...parsed.data,
    is_completed: false,
  });
  if (error) return { message: "Your to-do could not be saved. Try again." };

  revalidatePath("/my-space");
  redirect("/my-space?saved=created");
}

export async function setPersonalTodoCompletedAction(id: string, completed: boolean): Promise<void> {
  const user = await requireManager();
  if (!idSchema.safeParse(id).success) throw new Error("Invalid personal to-do reference.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("personal_todos")
    .update({ is_completed: completed, completed_at: completed ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id")
    .maybeSingle();
  if (error || !data) throw new Error("That personal to-do is unavailable.");
  revalidatePath("/my-space");
}
export async function deletePersonalTodoAction(id: string): Promise<void> {
  const user = await requireManager();
  if (!idSchema.safeParse(id).success) throw new Error("Invalid personal to-do reference.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("personal_todos")
    .delete()
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id")
    .maybeSingle();
  if (error || !data) throw new Error("That personal to-do is unavailable.");
  revalidatePath("/my-space");
}
