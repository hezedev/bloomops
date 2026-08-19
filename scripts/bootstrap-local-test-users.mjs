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


const ATTENDANCE_TZ = "Europe/Vienna";
const ATTENDANCE_DEMO_EMPLOYEE = {
  id: "22000000-0000-4000-8000-000000000001",
  first_name: "Sofia",
  last_name: "Lang",
  email: "sofia.lang@example.test",
  department: "operations",
  job_title: "Guest Services Assistant",
  is_active: true,
  notes: "Attendance exception demo employee.",
};
const EMPLOYEE_IDS = {
  manager: "20000000-0000-4000-8000-000000000001",
  cleaner: "20000000-0000-4000-8000-000000000002",
  maintenance: "20000000-0000-4000-8000-000000000003",
  unlinkedMaintenance: "20000000-0000-4000-8000-000000000005",
  demo: ATTENDANCE_DEMO_EMPLOYEE.id,
};
const SCHEDULE_IDS = Array.from({ length: 9 }, (_, index) => `a1000000-0000-4000-8000-00000000000${index + 1}`);
const SESSION_IDS = Array.from({ length: 9 }, (_, index) => `a2000000-0000-4000-8000-00000000000${index + 1}`);
const BREAK_IDS = Array.from({ length: 6 }, (_, index) => `a3000000-0000-4000-8000-00000000000${index + 1}`);
const TIMESHEET_IDS = Array.from({ length: 3 }, (_, index) => `a4000000-0000-4000-8000-00000000000${index + 1}`);

function zoneOffsetMs(instantMs) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: ATTENDANCE_TZ,
    hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date(instantMs)).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second) - instantMs;
}

/** Interpret a Vienna wall-clock date/time as an absolute instant, DST included. */
function viennaInstant(dateText, timeText) {
  const naive = Date.parse(`${dateText}T${timeText}:00Z`);
  let guess = naive - zoneOffsetMs(naive);
  guess = naive - zoneOffsetMs(guess);
  return new Date(guess).toISOString();
}

function viennaDate(instantMs) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ATTENDANCE_TZ, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(instantMs));
}

function shiftDate(dateText, days) {
  const parsed = new Date(`${dateText}T00:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

function mondayOf(dateText) {
  const parsed = new Date(`${dateText}T00:00:00Z`);
  const isoDay = parsed.getUTCDay() === 0 ? 7 : parsed.getUTCDay();
  return shiftDate(dateText, -(isoDay - 1));
}

function relative(hours) {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

/**
 * Representative local-only attendance data. Every scenario uses employees without a
 * login or closed historical sessions, so the linked acceptance identities remain free
 * to clock in during browser testing.
 */
async function bootstrapAttendanceScenarios(admin, managerProfileId, cleanerProfileId) {
  const { error: demoError } = await admin.from("employees").upsert(ATTENDANCE_DEMO_EMPLOYEE);
  if (demoError) throw demoError;

  for (const [table, ids] of [
    ["attendance_breaks", BREAK_IDS],
    ["attendance_sessions", SESSION_IDS],
    ["work_schedules", SCHEDULE_IDS],
  ]) {
    const { error } = await admin.from(table).delete().in("id", ids);
    if (error) throw error;
  }
  // Acceptance runs create schedules through the application, so they carry generated
  // identifiers. Clear by employee as well, or the exclusion constraint rejects the
  // fixture rows on the next run.
  const { error: scheduleCleanupError } = await admin
    .from("work_schedules")
    .delete()
    .in("employee_id", Object.values(EMPLOYEE_IDS));
  if (scheduleCleanupError) throw scheduleCleanupError;
  // Timesheets are unique per employee and period, so acceptance runs can leave rows
  // with other identifiers behind. Clear by employee rather than by fixture id.
  const { error: timesheetCleanupError } = await admin
    .from("timesheets")
    .delete()
    .eq("employee_id", EMPLOYEE_IDS.cleaner);
  if (timesheetCleanupError) throw timesheetCleanupError;

  const today = viennaDate(Date.now());
  const yesterday = shiftDate(today, -1);
  const staleDate = viennaDate(Date.now() - 20 * 3_600_000);
  const thisMonday = mondayOf(today);
  const lastMonday = shiftDate(thisMonday, -7);
  const priorMonday = shiftDate(thisMonday, -14);

  const schedules = [
    // Working now.
    { id: SCHEDULE_IDS[0], employee_id: EMPLOYEE_IDS.manager, work_date: today, starts_at: viennaInstant(today, "08:00"), ends_at: viennaInstant(today, "16:00"), unpaid_break_minutes: 30, notes: "Front-of-house cover.", created_by: managerProfileId },
    // Currently on break.
    { id: SCHEDULE_IDS[1], employee_id: EMPLOYEE_IDS.unlinkedMaintenance, work_date: today, starts_at: viennaInstant(today, "08:00"), ends_at: viennaInstant(today, "16:00"), unpaid_break_minutes: 30, notes: "Planned maintenance round.", created_by: managerProfileId },
    // Scheduled but never clocked in: the schedule already started.
    { id: SCHEDULE_IDS[2], employee_id: EMPLOYEE_IDS.maintenance, work_date: today, starts_at: relative(3), ends_at: relative(-5), unpaid_break_minutes: 30, notes: "Standby shift.", created_by: managerProfileId },
    // Late arrival and overtime day.
    { id: SCHEDULE_IDS[3], employee_id: EMPLOYEE_IDS.cleaner, work_date: yesterday, starts_at: viennaInstant(yesterday, "08:00"), ends_at: viennaInstant(yesterday, "16:00"), unpaid_break_minutes: 30, notes: "Checkout turnovers.", created_by: managerProfileId },
    // Missing clock-out: opened 20 hours ago and never closed.
    { id: SCHEDULE_IDS[4], employee_id: EMPLOYEE_IDS.demo, work_date: staleDate, starts_at: relative(20), ends_at: relative(12), unpaid_break_minutes: 30, notes: "Guest services desk.", created_by: managerProfileId },
  ];

  const historyDays = [
    { date: shiftDate(lastMonday, 0), scheduleId: SCHEDULE_IDS[5], sessionId: SESSION_IDS[4], breakId: BREAK_IDS[2] },
    { date: shiftDate(lastMonday, 1), scheduleId: SCHEDULE_IDS[6], sessionId: SESSION_IDS[5], breakId: BREAK_IDS[3] },
    { date: shiftDate(priorMonday, 0), scheduleId: SCHEDULE_IDS[7], sessionId: SESSION_IDS[6], breakId: BREAK_IDS[4] },
    { date: shiftDate(priorMonday, 1), scheduleId: SCHEDULE_IDS[8], sessionId: SESSION_IDS[7], breakId: BREAK_IDS[5] },
  ];
  for (const day of historyDays) {
    schedules.push({
      id: day.scheduleId, employee_id: EMPLOYEE_IDS.cleaner, work_date: day.date,
      starts_at: viennaInstant(day.date, "08:00"), ends_at: viennaInstant(day.date, "16:00"),
      unpaid_break_minutes: 30, notes: null, created_by: managerProfileId,
    });
  }

  const { error: scheduleError } = await admin.from("work_schedules").insert(schedules);
  if (scheduleError) throw scheduleError;

  const sessions = [
    { id: SESSION_IDS[0], employee_id: EMPLOYEE_IDS.manager, work_date: today, clocked_in_at: relative(3), clocked_out_at: null, status: "open", source: "employee", schedule_id: SCHEDULE_IDS[0] },
    { id: SESSION_IDS[1], employee_id: EMPLOYEE_IDS.unlinkedMaintenance, work_date: today, clocked_in_at: relative(4), clocked_out_at: null, status: "on_break", source: "employee", schedule_id: SCHEDULE_IDS[1] },
    { id: SESSION_IDS[2], employee_id: EMPLOYEE_IDS.cleaner, work_date: yesterday, clocked_in_at: viennaInstant(yesterday, "08:25"), clocked_out_at: viennaInstant(yesterday, "16:45"), status: "closed", source: "employee", schedule_id: SCHEDULE_IDS[3] },
    { id: SESSION_IDS[3], employee_id: EMPLOYEE_IDS.demo, work_date: staleDate, clocked_in_at: relative(20), clocked_out_at: null, status: "open", source: "employee", schedule_id: SCHEDULE_IDS[4] },
  ];
  for (const day of historyDays) {
    sessions.push({
      id: day.sessionId, employee_id: EMPLOYEE_IDS.cleaner, work_date: day.date,
      clocked_in_at: viennaInstant(day.date, "08:00"), clocked_out_at: viennaInstant(day.date, "16:00"),
      status: "closed", source: "employee", schedule_id: day.scheduleId,
    });
  }
  const { error: sessionError } = await admin.from("attendance_sessions").insert(sessions);
  if (sessionError) throw sessionError;

  const breaks = [
    { id: BREAK_IDS[0], session_id: SESSION_IDS[1], started_at: relative(0.35), ended_at: null, source: "employee" },
    { id: BREAK_IDS[1], session_id: SESSION_IDS[2], started_at: viennaInstant(yesterday, "12:00"), ended_at: viennaInstant(yesterday, "12:30"), source: "employee" },
  ];
  for (const day of historyDays) {
    breaks.push({
      id: day.breakId, session_id: day.sessionId,
      started_at: viennaInstant(day.date, "12:00"), ended_at: viennaInstant(day.date, "12:30"), source: "employee",
    });
  }
  const { error: breakError } = await admin.from("attendance_breaks").insert(breaks);
  if (breakError) throw breakError;

  const reviewedAt = new Date().toISOString();
  const { error: timesheetError } = await admin.from("timesheets").insert([
    {
      id: TIMESHEET_IDS[0], employee_id: EMPLOYEE_IDS.cleaner, period_start: lastMonday,
      period_end: shiftDate(lastMonday, 6), status: "submitted",
      submitted_by: cleanerProfileId, submitted_at: reviewedAt,
    },
    {
      id: TIMESHEET_IDS[1], employee_id: EMPLOYEE_IDS.cleaner, period_start: priorMonday,
      period_end: shiftDate(priorMonday, 6), status: "approved",
      submitted_by: cleanerProfileId, submitted_at: reviewedAt,
      reviewed_by: managerProfileId, reviewed_at: reviewedAt,
    },
  ]);
  if (timesheetError) throw timesheetError;
}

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
  let cleanerProfileId;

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
        cleanerProfileId = user.id;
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

  if (!managerId || !cleanerId || !maintenanceId || !cleanerProfileId) throw new Error("Local workflow fixtures require manager, cleaner, and maintenance test identities.");
  await bootstrapHousekeepingScenarios(admin, managerId, cleanerId);
  await bootstrapMaintenanceScenarios(admin, managerId, maintenanceId);
  await bootstrapAttendanceScenarios(admin, managerId, cleanerProfileId);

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
