import { pathToFileURL } from "node:url";

import { createClient } from "@supabase/supabase-js";

import {
  getLocalSupabaseEnvironment,
  getTestPassword,
} from "./local-supabase.mjs";

export const LOCAL_TEST_USERS = [
  { email: "owner@bloom-ops.local", firstName: "Olivia", lastName: "Owner", role: "owner_admin", active: true },
  { email: "manager@bloom-ops.local", firstName: "Marcus", lastName: "Manager", role: "manager", active: true },
  { email: "housekeeping@bloom-ops.local", firstName: "Helen", lastName: "Housekeeping", role: "housekeeping", active: true, employeeEmail: "elena.rossi@example.test" },
  { email: "maintenance@bloom-ops.local", firstName: "Mateo", lastName: "Maintenance", role: "maintenance", active: true, employeeEmail: "noah.huber@example.test" },
  { email: "inactive@bloom-ops.local", firstName: "Ina", lastName: "Inactive", role: "housekeeping", active: false },
];

export async function bootstrapLocalTestUsers({ password = getTestPassword() } = {}) {
  const { apiUrl, serviceRoleKey } = getLocalSupabaseEnvironment();
  const admin = createClient(apiUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: existingData, error: listError } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (listError) throw listError;

  const results = [];

  for (const definition of LOCAL_TEST_USERS) {
    let user = existingData.users.find((candidate) => candidate.email === definition.email);

    if (user) {
      const { data, error } = await admin.auth.admin.updateUserById(user.id, {
        password,
        email_confirm: true,
        user_metadata: {
          first_name: definition.firstName,
          last_name: definition.lastName,
          display_name: `${definition.firstName} ${definition.lastName}`,
        },
      });
      if (error) throw error;
      user = data.user;
    } else {
      const { data, error } = await admin.auth.admin.createUser({
        email: definition.email,
        password,
        email_confirm: true,
        user_metadata: {
          first_name: definition.firstName,
          last_name: definition.lastName,
          display_name: `${definition.firstName} ${definition.lastName}`,
        },
      });
      if (error) throw error;
      user = data.user;
    }

    const { error: profileError } = await admin
      .from("profiles")
      .update({
        first_name: definition.firstName,
        last_name: definition.lastName,
        display_name: `${definition.firstName} ${definition.lastName}`,
        role: definition.role,
        is_active: definition.active,
      })
      .eq("id", user.id);
    if (profileError) throw profileError;

    if (definition.employeeEmail) {
      const { error: employeeError } = await admin
        .from("employees")
        .update({ profile_id: user.id })
        .eq("email", definition.employeeEmail);
      if (employeeError) throw employeeError;
    }

    results.push({
      email: definition.email,
      role: definition.role,
      active: definition.active,
    });
  }

  return results;
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  const users = await bootstrapLocalTestUsers();
  for (const user of users) {
    console.log(
      `Prepared ${user.email} (${user.role}, ${user.active ? "active" : "inactive"})`,
    );
  }
}
