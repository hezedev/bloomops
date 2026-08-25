"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireManager } from "@/lib/auth/dal";
import { EMPLOYEE_FILE_TYPES } from "@/lib/domain/constants";
import { employeeSchema, type FormState } from "@/lib/domain/validation";
import { createClient } from "@/lib/supabase/server";
import type { EmployeeFileType } from "@/types/database";

const idSchema = z.string().uuid();
const acceptedFileTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
const imageFileTypes = ["image/jpeg", "image/png", "image/webp"] as const;

function formValues(formData: FormData) {
  return {
    first_name: formData.get("first_name"),
    last_name: formData.get("last_name"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    department: formData.get("department"),
    job_title: formData.get("job_title"),
    start_date: formData.get("start_date"),
    date_of_birth: formData.get("date_of_birth"),
    nationality: formData.get("nationality"),
    sex: formData.get("sex"),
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

export async function uploadEmployeeFileAction(
  employeeId: string,
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireManager();
  if (!idSchema.safeParse(employeeId).success) return { message: "Invalid employee reference." };

  const rawType = String(formData.get("file_type") ?? "");
  const fileType = rawType === "profile_photo"
    ? "profile_photo"
    : EMPLOYEE_FILE_TYPES.includes(rawType as EmployeeFileType)
      ? rawType as EmployeeFileType
      : null;
  if (!fileType) return { message: "Choose a valid file category." };

  const file = formData.get("employee_file");
  if (!(file instanceof File) || file.size === 0) return { message: "Choose a file to upload." };
  if (!acceptedFileTypes.includes(file.type as (typeof acceptedFileTypes)[number])) {
    return { message: "Use a PDF, JPEG, PNG, or WebP file." };
  }
  if (fileType === "profile_photo" && !imageFileTypes.includes(file.type as (typeof imageFileTypes)[number])) {
    return { message: "Profile photos must be JPEG, PNG, or WebP images." };
  }
  const limit = fileType === "profile_photo" ? 5 * 1024 * 1024 : 10 * 1024 * 1024;
  if (file.size > limit) return { message: `${fileType === "profile_photo" ? "Photos" : "Files"} must be ${limit / 1024 / 1024} MB or smaller.` };

  const label = String(formData.get("label") ?? "").trim().slice(0, 120);
  if (fileType === "other" && !label) return { message: "Add a label for an Other document." };

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-120) || "employee-file";
  const path = `${employeeId}/${user.id}/${crypto.randomUUID()}-${safeName}`;
  const supabase = await createClient();
  const { error: uploadError } = await supabase.storage.from("employee-files").upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (uploadError) return { message: "The file could not be uploaded." };

  const { data, error: metadataError } = await supabase.rpc("register_employee_file", {
    target_employee_id: employeeId,
    selected_file_type: fileType,
    selected_label: label,
    selected_storage_path: path,
    selected_file_name: file.name.slice(0, 255),
    selected_mime_type: file.type,
    selected_size_bytes: file.size,
  });
  if (metadataError) {
    await supabase.storage.from("employee-files").remove([path]);
    return { message: "The file could not be attached to this employee." };
  }

  const replacedPath = data?.[0]?.replaced_storage_path as string | null | undefined;
  if (replacedPath) await supabase.storage.from("employee-files").remove([replacedPath]);

  revalidatePath("/staff");
  revalidatePath(`/staff/${employeeId}`);
  return { message: fileType === "profile_photo" ? "Profile photo updated." : "Document uploaded.", success: true };
}

export async function deleteEmployeeFileAction(employeeId: string, fileId: string): Promise<void> {
  await requireManager();
  if (!idSchema.safeParse(employeeId).success || !idSchema.safeParse(fileId).success) {
    throw new Error("Invalid employee file reference.");
  }
  const supabase = await createClient();
  const { data: file } = await supabase
    .from("employee_files")
    .select("storage_path")
    .eq("id", fileId)
    .eq("employee_id", employeeId)
    .maybeSingle();
  if (!file) throw new Error("The employee file is unavailable.");

  const { error: storageError } = await supabase.storage.from("employee-files").remove([file.storage_path]);
  if (storageError) throw new Error("The stored file could not be removed.");
  const { error } = await supabase.from("employee_files").delete().eq("id", fileId).eq("employee_id", employeeId);
  if (error) throw new Error("The employee file record could not be removed.");

  revalidatePath("/staff");
  revalidatePath(`/staff/${employeeId}`);
}
