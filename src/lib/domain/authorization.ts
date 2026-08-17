import type { AppRole } from "@/types/database";

export function canManageOperations(role: AppRole): boolean {
  return role === "owner_admin" || role === "manager";
}

export function canManageProfiles(role: AppRole): boolean {
  return role === "owner_admin";
}

export function canViewStaff(role: AppRole): boolean {
  return canManageOperations(role);
}
