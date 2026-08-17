import "server-only";

import { requireActiveUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { Apartment, ApartmentStatus } from "@/types/database";

export async function listApartments(): Promise<Apartment[]> {
  await requireActiveUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("apartments")
    .select("*")
    .order("is_active", { ascending: false })
    .order("name");

  if (error) {
    throw new Error("Unable to load apartments.");
  }

  return data;
}

export async function getApartment(id: string): Promise<Apartment | null> {
  await requireActiveUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("apartments")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error("Unable to load this apartment.");
  }

  return data;
}

export async function getApartmentCounts(): Promise<{
  total: number;
  active: number;
  byStatus: Record<ApartmentStatus, number>;
}> {
  await requireActiveUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("apartments")
    .select("status, is_active");

  if (error) {
    throw new Error("Unable to load apartment totals.");
  }

  const byStatus: Record<ApartmentStatus, number> = {
    vacant: 0,
    occupied: 0,
    cleaning_required: 0,
    cleaning: 0,
    inspection: 0,
    ready: 0,
    maintenance: 0,
  };

  for (const apartment of data) {
    if (apartment.is_active) {
      byStatus[apartment.status] += 1;
    }
  }

  return {
    total: data.length,
    active: data.filter((apartment) => apartment.is_active).length,
    byStatus,
  };
}
