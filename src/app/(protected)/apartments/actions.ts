"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireManager } from "@/lib/auth/dal";
import {
  apartmentSchema,
  type FormState,
} from "@/lib/domain/validation";
import { createClient } from "@/lib/supabase/server";

function formValues(formData: FormData) {
  return {
    name: formData.get("name"),
    apartment_type: formData.get("apartment_type"),
    floor: formData.get("floor"),
    status: formData.get("status"),
    notes: formData.get("notes"),
  };
}

function mutationErrorMessage(code?: string): string {
  if (code === "23505") {
    return "An apartment with this number or name already exists.";
  }

  return "The apartment could not be saved. Try again.";
}

export async function createApartmentAction(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireManager();
  const parsed = apartmentSchema.safeParse(formValues(formData));

  if (!parsed.success) {
    return {
      message: "Check the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("apartments")
    .insert({ ...parsed.data, is_active: true })
    .select("id")
    .single();

  if (error) {
    return { message: mutationErrorMessage(error.code) };
  }

  revalidatePath("/apartments");
  revalidatePath("/overview");
  redirect(`/apartments/${data.id}?saved=created`);
}

export async function updateApartmentAction(
  id: string,
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireManager();
  const parsed = apartmentSchema.safeParse(formValues(formData));

  if (!parsed.success) {
    return {
      message: "Check the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("apartments")
    .update(parsed.data)
    .eq("id", id);

  if (error) {
    return { message: mutationErrorMessage(error.code) };
  }

  revalidatePath("/apartments");
  revalidatePath(`/apartments/${id}`);
  revalidatePath("/overview");
  redirect(`/apartments/${id}?saved=updated`);
}

export async function setApartmentActiveAction(
  id: string,
  isActive: boolean,
): Promise<void> {
  await requireManager();
  const supabase = await createClient();
  const { error } = await supabase
    .from("apartments")
    .update({ is_active: isActive })
    .eq("id", id);

  if (error) {
    throw new Error("The apartment status could not be changed.");
  }

  revalidatePath("/apartments");
  revalidatePath(`/apartments/${id}`);
  revalidatePath("/overview");
  redirect(`/apartments/${id}?saved=${isActive ? "activated" : "deactivated"}`);
}
