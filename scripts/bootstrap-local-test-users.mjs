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

const HOUSEKEEPING_SCENARIOS = [
  { taskId: "60000000-0000-4000-8000-000000000001", jobId: "61000000-0000-4000-8000-000000000001", apartmentId: "10000000-0000-4000-8000-000000000001", type: "checkout", templateId: "30000000-0000-4000-8000-000000000001", templateName: "Checkout turnover", status: "completed", apartmentStatus: "ready", assigned: true },
  { taskId: "60000000-0000-4000-8000-000000000002", jobId: "61000000-0000-4000-8000-000000000002", apartmentId: "10000000-0000-4000-8000-000000000002", type: "routine", templateId: "30000000-0000-4000-8000-000000000002", templateName: "Routine refresh", status: "in_progress", apartmentStatus: "cleaning", assigned: true },
  { taskId: "60000000-0000-4000-8000-000000000003", jobId: "61000000-0000-4000-8000-000000000003", apartmentId: "10000000-0000-4000-8000-000000000003", type: "checkout", templateId: "30000000-0000-4000-8000-000000000001", templateName: "Checkout turnover", status: "todo", apartmentStatus: "cleaning_required", assigned: false },
  { taskId: "60000000-0000-4000-8000-000000000004", jobId: "61000000-0000-4000-8000-000000000004", apartmentId: "10000000-0000-4000-8000-000000000006", type: "deep", templateId: "30000000-0000-4000-8000-000000000003", templateName: "Deep clean", status: "review", apartmentStatus: "inspection", assigned: true },
  { taskId: "60000000-0000-4000-8000-000000000005", jobId: "61000000-0000-4000-8000-000000000005", apartmentId: "10000000-0000-4000-8000-000000000007", type: "checkout", templateId: "30000000-0000-4000-8000-000000000001", templateName: "Checkout turnover", status: "rejected", apartmentStatus: "cleaning_required", assigned: true },
];

const MAINTENANCE_SCENARIOS = [
  { taskId: "70000000-0000-4000-8000-000000000001", issueId: "71000000-0000-4000-8000-000000000001", title: "Loose wardrobe handle", location: "Third-floor linen store", category: "furniture", severity: "minor", impact: "none", priority: "low", status: "completed", assigned: true, resolution: "Handle fasteners tightened and operation verified." },
  { taskId: "70000000-0000-4000-8000-000000000002", issueId: "71000000-0000-4000-8000-000000000002", title: "Lobby lamp flickering", location: "Main lobby reading corner", category: "electrical", severity: "moderate", impact: "none", priority: "normal", status: "todo", assigned: false },
  { taskId: "70000000-0000-4000-8000-000000000003", issueId: "71000000-0000-4000-8000-000000000003", title: "Laundry dryer noise", location: "Staff laundry room", category: "appliance", severity: "moderate", impact: "degraded", priority: "normal", status: "todo", assigned: true },
  { taskId: "70000000-0000-4000-8000-000000000004", issueId: "71000000-0000-4000-8000-000000000004", title: "Electrical burning smell", location: "Basement distribution corridor", category: "safety", severity: "critical", impact: "degraded", priority: "urgent", status: "in_progress", assigned: true, diagnostic: "Circuit isolated pending thermal inspection." },
  { taskId: "70000000-0000-4000-8000-000000000005", issueId: "71000000-0000-4000-8000-000000000005", title: "Bathroom supply-line leak", apartmentId: "10000000-0000-4000-8000-000000000004", category: "plumbing", severity: "major", impact: "out_of_service", priority: "urgent", status: "in_progress", assigned: true, diagnostic: "Supply valve has failed; water isolated." },
  { taskId: "70000000-0000-4000-8000-000000000006", issueId: "71000000-0000-4000-8000-000000000006", title: "Replace pantry outlet", location: "Staff pantry", category: "electrical", severity: "major", impact: "degraded", priority: "high", status: "review", assigned: true, resolution: "Damaged outlet replaced and load tested." },
  { taskId: "70000000-0000-4000-8000-000000000007", issueId: "71000000-0000-4000-8000-000000000007", title: "Repair courtyard gate latch", location: "Courtyard access gate", category: "access_lock", severity: "major", impact: "degraded", priority: "high", status: "rejected", assigned: true, resolution: "Latch aligned and closing force adjusted." },
];

async function bootstrapMaintenanceScenarios(admin, managerId, maintenanceId) {
  for (const [index, scenario] of MAINTENANCE_SCENARIOS.entries()) {
    const { data: existing, error: existingError } = await admin.from("tasks").select("id").eq("id", scenario.taskId).maybeSingle();
    if (existingError) throw existingError;
    if (existing) continue;
    const taskError = (await admin.from("tasks").insert({
      id: scenario.taskId, title: scenario.title, instructions: "Representative local maintenance scenario.",
      apartment_id: scenario.apartmentId ?? null, task_type: "Maintenance", priority: scenario.priority,
      created_by: managerId, assigned_employee_id: scenario.assigned ? maintenanceId : null,
      due_at: new Date(Date.now() + (index + 1) * 2 * 60 * 60 * 1000).toISOString(),
    })).error;
    if (taskError) throw taskError;
    const issueError = (await admin.from("maintenance_issues").insert({
      id: scenario.issueId, task_id: scenario.taskId, apartment_id: scenario.apartmentId ?? null,
      location_description: scenario.location ?? null, category: scenario.category, severity: scenario.severity,
      reported_by: managerId, operational_impact: scenario.impact,
      restoration_status: scenario.impact === "out_of_service" ? "vacant" : null,
      diagnostic_notes: scenario.diagnostic ?? null, work_performed: scenario.resolution ? "Representative repair work completed." : null,
      resolution_summary: scenario.resolution ?? null,
    })).error;
    if (issueError) throw issueError;
    if (scenario.status !== "todo") {
      let transitionError = (await admin.from("tasks").update({ status: "in_progress" }).eq("id", scenario.taskId)).error;
      if (transitionError) throw transitionError;
      if (["review", "rejected", "completed"].includes(scenario.status)) {
        transitionError = (await admin.from("tasks").update({ status: "review" }).eq("id", scenario.taskId)).error;
        if (transitionError) throw transitionError;
      }
      if (scenario.status === "rejected" || scenario.status === "completed") {
        transitionError = (await admin.from("tasks").update({ status: scenario.status }).eq("id", scenario.taskId)).error;
        if (transitionError) throw transitionError;
      }
      if (scenario.status === "rejected") {
        const commentError = (await admin.from("task_comments").insert({ task_id: scenario.taskId, author_user_id: managerId, body: "Gate still catches under load; reinforce the latch plate and retest." })).error;
        if (commentError) throw commentError;
      }
    }
    if (scenario.status === "completed") {
      const metadataError = (await admin.from("maintenance_issues").update({ verified_by: managerId, verified_at: new Date().toISOString(), closed_at: new Date().toISOString() }).eq("id", scenario.issueId)).error;
      if (metadataError) throw metadataError;
    }
  }
  const apartmentError = (await admin.from("apartments").update({ status: "maintenance" }).eq("id", "10000000-0000-4000-8000-000000000004")).error;
  if (apartmentError) throw apartmentError;
}

async function bootstrapHousekeepingScenarios(admin, managerId, cleanerId) {
  for (const [scenarioIndex, scenario] of HOUSEKEEPING_SCENARIOS.entries()) {
    const { data: existing, error: existingError } = await admin.from("tasks").select("id").eq("id", scenario.taskId).maybeSingle();
    if (existingError) throw existingError;
    if (existing) continue;

    const { error: taskError } = await admin.from("tasks").insert({
      id: scenario.taskId,
      title: `${scenario.templateName} · demo`,
      instructions: "Representative local housekeeping scenario.",
      apartment_id: scenario.apartmentId,
      task_type: "Housekeeping",
      priority: scenario.status === "rejected" ? "high" : "normal",
      created_by: managerId,
      assigned_employee_id: scenario.assigned ? cleanerId : null,
      due_at: new Date(Date.now() + (scenarioIndex + 1) * 60 * 60 * 1000).toISOString(),
    });
    if (taskError) throw taskError;

    const { error: jobError } = await admin.from("housekeeping_jobs").insert({
      id: scenario.jobId,
      task_id: scenario.taskId,
      apartment_id: scenario.apartmentId,
      cleaning_type: scenario.type,
      template_id: scenario.templateId,
      template_name_snapshot: scenario.templateName,
      previous_apartment_status: scenario.apartmentStatus === "ready" ? "vacant" : "occupied",
      requires_final_photo: false,
      inspected_by: scenario.status === "completed" ? managerId : null,
      inspected_at: scenario.status === "completed" ? new Date().toISOString() : null,
    });
    if (jobError) throw jobError;

    const { data: templateItems, error: templateError } = await admin
      .from("housekeeping_checklist_template_items")
      .select("description, position, is_required")
      .eq("template_id", scenario.templateId)
      .order("position");
    if (templateError) throw templateError;
    const { error: checklistError } = await admin.from("task_checklist_items").insert(
      templateItems.map((item) => ({ ...item, task_id: scenario.taskId })),
    );
    if (checklistError) throw checklistError;

    if (scenario.status !== "todo") {
      let transitionError = (await admin.from("tasks").update({ status: "in_progress" }).eq("id", scenario.taskId)).error;
      if (transitionError) throw transitionError;
      if (["review", "rejected", "completed"].includes(scenario.status)) {
        const completion = await admin.from("task_checklist_items").update({ is_completed: true }).eq("task_id", scenario.taskId).eq("is_required", true);
        if (completion.error) throw completion.error;
        transitionError = (await admin.from("tasks").update({ status: "review" }).eq("id", scenario.taskId)).error;
        if (transitionError) throw transitionError;
      }
      if (scenario.status === "rejected") {
        transitionError = (await admin.from("tasks").update({ status: "rejected" }).eq("id", scenario.taskId)).error;
        if (transitionError) throw transitionError;
        const comment = await admin.from("task_comments").insert({ task_id: scenario.taskId, author_user_id: managerId, body: "Re-clean the shower glass and upload updated evidence." });
        if (comment.error) throw comment.error;
      } else if (scenario.status === "completed") {
        transitionError = (await admin.from("tasks").update({ status: "completed" }).eq("id", scenario.taskId)).error;
        if (transitionError) throw transitionError;
      }
    }
    const apartmentUpdate = await admin.from("apartments").update({ status: scenario.apartmentStatus }).eq("id", scenario.apartmentId);
    if (apartmentUpdate.error) throw apartmentUpdate.error;
  }
}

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
  let managerId;
  let cleanerId;
  let maintenanceId;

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
      if (definition.role === "housekeeping") {
        const { data: cleaner, error: cleanerError } = await admin.from("employees").select("id").eq("email", definition.employeeEmail).single();
        if (cleanerError) throw cleanerError;
        cleanerId = cleaner.id;
      }
      if (definition.role === "maintenance") {
        const { data: worker, error: workerError } = await admin.from("employees").select("id").eq("email", definition.employeeEmail).single();
        if (workerError) throw workerError;
        maintenanceId = worker.id;
      }
    }

    if (definition.role === "manager") managerId = user.id;

    results.push({
      email: definition.email,
      role: definition.role,
      active: definition.active,
    });
  }

  if (!managerId || !cleanerId || !maintenanceId) throw new Error("Local workflow fixtures require manager, cleaner, and maintenance test identities.");
  await bootstrapHousekeepingScenarios(admin, managerId, cleanerId);
  await bootstrapMaintenanceScenarios(admin, managerId, maintenanceId);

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
