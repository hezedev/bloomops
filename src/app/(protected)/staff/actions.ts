"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireManager } from "@/lib/auth/dal";
import { employeeSchema, type FormState } from "@/lib/domain/validation";
import { createClient } from "@/lib/supabase/server";

function formValues(formData: FormData) {
  return {
    first_name: formData.get("first_name"),
    last_name: formData.get("last_name"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    department: formData.get("department"),
    job_title: formData.get("job_title"),
    start_date: formData.get("start_date"),
    notes: formData.get("notes"),
  };
}

function mutationErrorMessage(code?: string): string {
  if (code === "23505") {
    return "That email address is already attached to another employee.";
  }

  return "The employee record could not be saved. Try again.";
}

export async function createEmployeeAction(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireManager();
  const parsed = employeeSchema.safeParse(formValues(formData));

  if (!parsed.success) {
    return {
      message: "Check the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .insert({ ...parsed.data, profile_id: null, is_active: true })
    .select("id")
    .single();

  if (error) {
    return { message: mutationErrorMessage(error.code) };
  }

  revalidatePath("/staff");
  redirect(`/staff/${data.id}?saved=created`);
}

export async function updateEmployeeAction(
  id: string,
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireManager();
  const parsed = employeeSchema.safeParse(formValues(formData));

  if (!parsed.success) {
    return {
      message: "Check the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("employees")
    .update(parsed.data)
    .eq("id", id);

  if (error) {
    return { message: mutationErrorMessage(error.code) };
  }

  revalidatePath("/staff");
  revalidatePath(`/staff/${id}`);
  redirect(`/staff/${id}?saved=updated`);
}

export async function setEmployeeActiveAction(
  id: string,
  isActive: boolean,
): Promise<void> {
  await requireManager();
  const supabase = await createClient();
  const { error } = await supabase
    .from("employees")
    .update({ is_active: isActive })
    .eq("id", id);

  if (error) {
    throw new Error("The employee status could not be changed.");
  }

  revalidatePath("/staff");
  revalidatePath(`/staff/${id}`);
  redirect(`/staff/${id}?saved=${isActive ? "activated" : "deactivated"}`);
}
