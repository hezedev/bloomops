"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireActiveUser, requireManager } from "@/lib/auth/dal";
import { inventoryAdjustmentSchema, inventoryAssetSchema, inventoryAssetTransitionSchema, inventoryItemSchema, inventoryLocationSchema, inventoryTransferSchema, type FormState } from "@/lib/domain/validation";
import { createClient } from "@/lib/supabase/server";

const idSchema = z.string().uuid();
const quantitySchema = z.coerce.number().int().min(0).max(1000);

function itemValues(formData: FormData) {
  return {
    name: formData.get("name"),
    sku: formData.get("sku"),
    category: formData.get("category"),
    item_kind: formData.get("item_kind"),
    unit: formData.get("unit"),
    default_location_id: formData.get("default_location_id"),
    reorder_level: formData.get("reorder_level"),
    notes: formData.get("notes"),
  };
}

function itemError(code?: string): string {
  return code === "23505" ? "That SKU is already in use." : "The inventory item could not be saved. Try again.";
}

export async function createInventoryItemAction(_state: FormState, formData: FormData): Promise<FormState> {
  const user = await requireManager();
  const parsed = inventoryItemSchema.safeParse(itemValues(formData));
  if (!parsed.success) return { message: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };

  const supabase = await createClient();
  const { data, error } = await supabase.from("inventory_items").insert({
    ...parsed.data,
    storage_location: null,
    sku: parsed.data.sku.toUpperCase(),
    created_by: user.id,
    is_active: true,
  }).select("id").single();
  if (error) return { message: itemError(error.code) };
  revalidatePath("/inventory");
  redirect(`/inventory/${data.id}?saved=created`);
}

export async function updateInventoryItemAction(id: string, _state: FormState, formData: FormData): Promise<FormState> {
  await requireManager();
  if (!idSchema.safeParse(id).success) return { message: "Invalid inventory item reference." };
  const parsed = inventoryItemSchema.safeParse(itemValues(formData));
  if (!parsed.success) return { message: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };

  const supabase = await createClient();
  const { data, error } = await supabase.from("inventory_items").update({
    ...parsed.data,
    storage_location: null,
    sku: parsed.data.sku.toUpperCase(),
  }).eq("id", id).select("id").maybeSingle();
  if (error || !data) return { message: error ? itemError(error.code) : "That inventory item is unavailable." };
  revalidatePath("/inventory");
  revalidatePath(`/inventory/${id}`);
  redirect(`/inventory/${id}?saved=updated`);
}

export async function adjustInventoryStockAction(id: string, _state: FormState, formData: FormData): Promise<FormState> {
  await requireManager();
  if (!idSchema.safeParse(id).success) return { message: "Invalid inventory item reference." };
  const parsed = inventoryAdjustmentSchema.safeParse({
    movement_type: formData.get("movement_type"),
    quantity: formData.get("quantity"),
    reason: formData.get("reason"),
    correction_direction: formData.get("correction_direction") || undefined,
    location_id: formData.get("location_id"),
  });
  if (!parsed.success) return { message: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };

  const { movement_type: type, quantity, reason, correction_direction: direction, location_id } = parsed.data;
  const change = type === "consumed" || (type === "correction" && direction === "decrease") ? -quantity : quantity;
  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_inventory_stock_at_location", {
    target_item_id: id,
    target_location_id: location_id,
    selected_movement_type: type,
    quantity_change: change,
    movement_reason: reason,
  });
  if (error) {
    const message = error.message.includes("below zero") ? "There is not enough stock for that reduction." : "The stock adjustment could not be saved.";
    return { message };
  }
  revalidatePath("/inventory");
  revalidatePath(`/inventory/${id}`);
  return { message: "Stock updated.", success: true };
}

export async function transferInventoryStockAction(id: string, _state: FormState, formData: FormData): Promise<FormState> {
  await requireManager();
  if (!idSchema.safeParse(id).success) return { message: "Invalid inventory item reference." };
  const parsed = inventoryTransferSchema.safeParse({ from_location_id: formData.get("from_location_id"), to_location_id: formData.get("to_location_id"), quantity: formData.get("quantity"), reason: formData.get("reason") });
  if (!parsed.success) return { message: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  const supabase = await createClient();
  const { error } = await supabase.rpc("transfer_inventory_stock", { target_item_id: id, source_location_id: parsed.data.from_location_id, destination_location_id: parsed.data.to_location_id, transfer_quantity: parsed.data.quantity, transfer_reason: parsed.data.reason });
  if (error) return { message: error.message.includes("Not enough") ? "There is not enough stock at the source location." : "The transfer could not be recorded." };
  revalidatePath("/inventory"); revalidatePath(`/inventory/${id}`);
  return { message: "Stock transferred.", success: true };
}

export async function createInventoryLocationAction(_state: FormState, formData: FormData): Promise<FormState> {
  const user = await requireManager();
  const parsed = inventoryLocationSchema.safeParse({ name: formData.get("name"), location_type: formData.get("location_type"), apartment_id: formData.get("apartment_id"), employee_id: formData.get("employee_id"), notes: formData.get("notes") });
  if (!parsed.success) return { message: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  const supabase = await createClient();
  const { error } = await supabase.from("inventory_locations").insert({ ...parsed.data, is_active: true, created_by: user.id });
  if (error) return { message: error.code === "23505" ? "That location already exists." : "The location could not be created." };
  revalidatePath("/inventory"); redirect("/inventory?view=locations");
}

export async function createInventoryAssetAction(_state: FormState, formData: FormData): Promise<FormState> {
  const user = await requireManager();
  const parsed = inventoryAssetSchema.safeParse({ asset_tag: formData.get("asset_tag"), name: formData.get("name"), asset_type: formData.get("asset_type"), category: formData.get("category"), serial_number: formData.get("serial_number"), key_code: formData.get("key_code"), access_scope: formData.get("access_scope"), condition: formData.get("condition"), current_location_id: formData.get("current_location_id"), assigned_employee_id: formData.get("assigned_employee_id"), purchase_date: formData.get("purchase_date"), purchase_price: formData.get("purchase_price"), warranty_expires_on: formData.get("warranty_expires_on"), notes: formData.get("notes") });
  if (!parsed.success) return { message: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  const supabase = await createClient();
  const { data, error } = await supabase.from("inventory_assets").insert({ ...parsed.data, asset_tag: parsed.data.asset_tag.toUpperCase(), status: parsed.data.assigned_employee_id || parsed.data.current_location_id ? "assigned" : "available", is_active: true, created_by: user.id }).select("id").single();
  if (error) return { message: error.code === "23505" ? "That asset ID is already in use." : "The asset could not be registered." };
  revalidatePath("/inventory"); redirect(`/inventory/assets/${data.id}?saved=created`);
}

export async function transitionInventoryAssetAction(id: string, _state: FormState, formData: FormData): Promise<FormState> {
  await requireManager();
  if (!idSchema.safeParse(id).success) return { message: "Invalid asset reference." };
  const parsed = inventoryAssetTransitionSchema.safeParse({ status: formData.get("status"), condition: formData.get("condition"), location_id: formData.get("location_id"), employee_id: formData.get("employee_id"), note: formData.get("note") });
  if (!parsed.success) return { message: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  const supabase = await createClient();
  const { error } = await supabase.rpc("transition_inventory_asset", { target_asset_id: id, next_status: parsed.data.status, next_condition: parsed.data.condition, next_location_id: parsed.data.employee_id ? null : parsed.data.location_id, next_employee_id: parsed.data.employee_id, transition_note: parsed.data.note });
  if (error) return { message: "The asset update could not be recorded." };
  revalidatePath("/inventory"); revalidatePath(`/inventory/assets/${id}`);
  return { message: "Asset record updated.", success: true };
}

export async function setInventoryItemActiveAction(id: string, active: boolean): Promise<void> {
  await requireManager();
  if (!idSchema.safeParse(id).success) throw new Error("Invalid inventory item reference.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("inventory_items").update({ is_active: active }).eq("id", id).select("id").maybeSingle();
  if (error || !data) throw new Error("The inventory item status could not be changed.");
  revalidatePath("/inventory");
  revalidatePath(`/inventory/${id}`);
  redirect(`/inventory/${id}?saved=${active ? "activated" : "deactivated"}`);
}

export async function replaceApartmentInventoryStandardAction(
  category: string | null,
  apartmentId: string | null,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireManager();
  if ((category ? 1 : 0) + (apartmentId ? 1 : 0) !== 1 || (apartmentId && !idSchema.safeParse(apartmentId).success)) {
    return { message: "Choose one valid apartment type or apartment." };
  }
  const rows = formData.getAll("catalog_item_id").flatMap((value) => {
    const id = idSchema.safeParse(value);
    const quantity = quantitySchema.safeParse(formData.get(`quantity_${value}`));
    if (!id.success || !quantity.success || quantity.data === 0) return [];
    return [{ catalog_item_id: id.data, expected_quantity: quantity.data, notes: null }];
  });
  const supabase = await createClient();
  const { error } = await supabase.rpc("replace_apartment_inventory_standard", {
    selected_category: category,
    selected_apartment_id: apartmentId,
    standard_rows: rows,
  });
  if (error) return { message: "The apartment standard could not be saved. Check the quantities and try again." };
  revalidatePath("/inventory");
  revalidatePath("/inventory/standards");
  if (apartmentId) revalidatePath(`/inventory/apartments/${apartmentId}`);
  return { message: `Standard saved with ${rows.length} expected items.`, success: true };
}

export async function recordApartmentInventoryCheckAction(
  apartmentId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireActiveUser();
  if (!idSchema.safeParse(apartmentId).success) return { message: "Invalid apartment reference." };
  const rows = formData.getAll("catalog_item_id").map((value) => ({
    catalog_item_id: String(value),
    present_quantity: Number(formData.get(`present_${value}`)),
    missing_quantity: Number(formData.get(`missing_${value}`)),
    damaged_quantity: Number(formData.get(`damaged_${value}`)),
    needs_replacement_quantity: Number(formData.get(`replacement_${value}`)),
    notes: String(formData.get(`notes_${value}`) ?? "").trim() || null,
  }));
  const valid = rows.length > 0 && rows.every((row) => idSchema.safeParse(row.catalog_item_id).success
    && [row.present_quantity, row.missing_quantity, row.damaged_quantity, row.needs_replacement_quantity].every((value) => Number.isInteger(value) && value >= 0 && value <= 1000)
    && (row.notes?.length ?? 0) <= 500);
  if (!valid) return { message: "Check every quantity and try again." };
  const notes = String(formData.get("check_notes") ?? "").trim();
  if (notes.length > 2000) return { message: "Check notes must be 2,000 characters or fewer." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_apartment_inventory_check", {
    target_apartment_id: apartmentId,
    result_rows: rows,
    check_notes: notes || null,
  });
  if (error) return { message: error.message.includes("every expected") ? "The apartment standard changed. Refresh and check again." : "The inventory check could not be recorded. Verify all quantities." };
  revalidatePath(`/inventory/apartments/${apartmentId}`);
  revalidatePath("/inventory");
  return { message: "Apartment inventory check recorded.", success: true };
}
