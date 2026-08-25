import "server-only";

import { requireActiveUser, requireManager } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { Employee, EmployeeFile } from "@/types/database";

export type StaffFile = EmployeeFile & { signedUrl: string | null };
export type StaffDirectoryEmployee = Employee & { profilePhotoUrl: string | null };

export async function listEmployees(): Promise<StaffDirectoryEmployee[]> {
  await requireManager();
  const supabase = await createClient();
  const [{ data, error }, { data: photos, error: photoError }] = await Promise.all([
    supabase
      .from("employees")
      .select("*")
      .order("is_active", { ascending: false })
      .order("last_name")
      .order("first_name"),
    supabase.from("employee_files").select("employee_id, storage_path").eq("file_type", "profile_photo"),
  ]);

  if (error || photoError) {
    throw new Error("Unable to load staff records.");
  }

  const photoUrls = new Map<string, string | null>();
  await Promise.all(
    (photos ?? []).map(async (photo) => {
      const { data: signed } = await supabase.storage.from("employee-files").createSignedUrl(photo.storage_path, 600);
      photoUrls.set(photo.employee_id, signed?.signedUrl ?? null);
    }),
  );

  return (data ?? []).map((employee) => ({
    ...employee,
    profilePhotoUrl: photoUrls.get(employee.id) ?? null,
  }));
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

export async function getEmployeeFiles(employeeId: string): Promise<StaffFile[]> {
  await requireManager();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employee_files")
    .select("*")
    .eq("employee_id", employeeId)
    .order("file_type")
    .order("created_at", { ascending: false });

  if (error) throw new Error("Unable to load employee files.");

  return Promise.all(
    ((data ?? []) as EmployeeFile[]).map(async (file) => {
      const { data: signed } = await supabase.storage.from("employee-files").createSignedUrl(file.storage_path, 600);
      return { ...file, signedUrl: signed?.signedUrl ?? null };
    }),
  );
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
