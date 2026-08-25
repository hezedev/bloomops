import "server-only";

import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { createClient } from "@/lib/supabase/server";
import type { Employee, InventoryAsset, InventoryAssetEvent, InventoryItem, InventoryLocation, InventoryMovement, InventoryStockBalance } from "@/types/database";

export type InventoryMovementWithActor = InventoryMovement & { actor_name: string };
export type InventoryBalanceWithLocation = InventoryStockBalance & { location_name: string };
export type InventoryAssetSummary = InventoryAsset & { location_name: string | null; employee_name: string | null };

export async function listInventoryItems(): Promise<InventoryItem[]> {
  await requireActiveUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_items")
    .select("id, name, sku, category, item_kind, unit, storage_location, default_location_id, current_quantity, reorder_level, notes, is_active, created_by, created_at, updated_at")
    .order("is_active", { ascending: false })
    .order("name");
  if (error) throw new Error("Inventory could not be loaded.");
  return data;
}

export async function getInventoryItem(id: string): Promise<{
  item: InventoryItem | null;
  movements: InventoryMovementWithActor[];
  balances: InventoryBalanceWithLocation[];
  locations: InventoryLocation[];
}> {
  const user = await requireActiveUser();
  const supabase = await createClient();
  const [{ data: item, error: itemError }, { data: movements, error: movementError }, { data: balances, error: balanceError }, { data: locations, error: locationError }] = await Promise.all([
    supabase.from("inventory_items").select("id, name, sku, category, item_kind, unit, storage_location, default_location_id, current_quantity, reorder_level, notes, is_active, created_by, created_at, updated_at").eq("id", id).maybeSingle(),
    supabase.from("inventory_movements").select("id, item_id, movement_type, quantity_change, balance_after, reason, actor_user_id, location_id, related_location_id, created_at").eq("item_id", id).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(100),
    supabase.from("inventory_stock_balances").select("item_id, location_id, quantity, updated_at").eq("item_id", id).order("quantity", { ascending: false }),
    supabase.from("inventory_locations").select("*").eq("is_active", true).order("name"),
  ]);
  if (itemError || movementError || balanceError || locationError) throw new Error("Inventory item could not be loaded.");
  if (!item) return { item: null, movements: [], balances: [], locations: [] };

  const rows = movements ?? [];
  const names = new Map<string, string>();
  if (canManageOperations(user.role) && rows.length > 0) {
    const actorIds = [...new Set(rows.map((movement) => movement.actor_user_id))];
    const { data: profiles } = await supabase.from("profiles").select("id, display_name, first_name, last_name").in("id", actorIds);
    for (const profile of profiles ?? []) {
      names.set(profile.id, profile.display_name || `${profile.first_name} ${profile.last_name}`.trim());
    }
  }

  const locationNames = new Map((locations ?? []).map((location) => [location.id, location.name]));
  return {
    item,
    locations: locations ?? [],
    balances: (balances ?? []).map((balance) => ({ ...balance, location_name: locationNames.get(balance.location_id) ?? "Unknown location" })),
    movements: rows.map((movement) => ({
      ...movement,
      actor_name: names.get(movement.actor_user_id) ?? (movement.actor_user_id === user.id ? user.displayName : "Team member"),
    })),
  };
}

export async function listInventoryLocations(): Promise<InventoryLocation[]> {
  await requireActiveUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("inventory_locations").select("*").order("is_active", { ascending: false }).order("name");
  if (error) throw new Error("Inventory locations could not be loaded.");
  return data;
}

export async function listInventoryAssets(): Promise<InventoryAssetSummary[]> {
  await requireActiveUser();
  const supabase = await createClient();
  const [{ data: assets, error }, { data: locations }, { data: employees }] = await Promise.all([
    supabase.from("inventory_assets").select("*").order("is_active", { ascending: false }).order("name"),
    supabase.from("inventory_locations").select("id, name"),
    supabase.from("employees").select("id, first_name, last_name"),
  ]);
  if (error) throw new Error("Assets could not be loaded.");
  const locationNames = new Map((locations ?? []).map((location) => [location.id, location.name]));
  const employeeNames = new Map((employees ?? []).map((employee) => [employee.id, `${employee.first_name} ${employee.last_name}`]));
  return (assets ?? []).map((asset) => ({ ...asset, location_name: asset.current_location_id ? locationNames.get(asset.current_location_id) ?? null : null, employee_name: asset.assigned_employee_id ? employeeNames.get(asset.assigned_employee_id) ?? null : null }));
}

export async function getInventoryAsset(id: string): Promise<{
  asset: InventoryAssetSummary | null;
  events: InventoryAssetEvent[];
  locations: InventoryLocation[];
  employees: Pick<Employee, "id" | "first_name" | "last_name">[];
}> {
  await requireActiveUser();
  const supabase = await createClient();
  const [{ data: asset, error }, { data: events, error: eventError }, { data: locations }, { data: employees }] = await Promise.all([
    supabase.from("inventory_assets").select("*").eq("id", id).maybeSingle(),
    supabase.from("inventory_asset_events").select("*").eq("asset_id", id).order("created_at", { ascending: false }).order("id", { ascending: false }),
    supabase.from("inventory_locations").select("*").eq("is_active", true).order("name"),
    supabase.from("employees").select("id, first_name, last_name").eq("is_active", true).order("last_name"),
  ]);
  if (error || eventError) throw new Error("Asset record could not be loaded.");
  const locationNames = new Map((locations ?? []).map((location) => [location.id, location.name]));
  const employeeNames = new Map((employees ?? []).map((employee) => [employee.id, `${employee.first_name} ${employee.last_name}`]));
  return {
    asset: asset ? { ...asset, location_name: asset.current_location_id ? locationNames.get(asset.current_location_id) ?? null : null, employee_name: asset.assigned_employee_id ? employeeNames.get(asset.assigned_employee_id) ?? null : null } : null,
    events: events ?? [],
    locations: locations ?? [],
    employees: employees ?? [],
  };
}
