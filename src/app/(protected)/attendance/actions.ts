"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireActiveUser, requireManager } from "@/lib/auth/dal";
import {
  attendanceCorrectionSchema,
  attendanceSettingsSchema,
  timesheetReviewSchema,
  workScheduleSchema,
  type FormState,
} from "@/lib/domain/validation";
import { createClient } from "@/lib/supabase/server";

const idSchema = z.string().uuid();
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function revalidateAttendance() {
  revalidatePath("/attendance");
  revalidatePath("/attendance/schedules");
  revalidatePath("/attendance/timesheets");
  revalidatePath("/overview");
}

/** Surface the database's operational message without leaking internals. */
function clockErrorCode(message?: string): string {
  if (!message) return "unavailable";
  if (message.includes("already clocked in")) return "already_clocked_in";
  if (message.includes("already on a break")) return "already_on_break";
  if (message.includes("No break is currently running")) return "no_break";
  if (message.includes("End your break")) return "break_running";
  if (message.includes("not clocked in")) return "not_clocked_in";
  if (message.includes("Clock in before")) return "not_clocked_in";
  if (message.includes("linked employee")) return "no_employee";
  if (message.includes("active user")) return "inactive";
  return "unavailable";
}

type ClockRpc =
  | "attendance_clock_in"
  | "attendance_start_break"
  | "attendance_end_break"
  | "attendance_clock_out";

async function runClockAction(rpc: ClockRpc, saved: string) {
  await requireActiveUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc(rpc);
  if (error) {
    redirect(`/attendance?error=${clockErrorCode(error.message)}`);
  }
  revalidateAttendance();
  redirect(`/attendance?saved=${saved}`);
}

export async function clockInAction(): Promise<void> {
  await runClockAction("attendance_clock_in", "clocked_in");
}

export async function startBreakAction(): Promise<void> {
  await runClockAction("attendance_start_break", "break_started");
}

export async function endBreakAction(): Promise<void> {
  await runClockAction("attendance_end_break", "break_ended");
}

export async function clockOutAction(): Promise<void> {
  await runClockAction("attendance_clock_out", "clocked_out");
}

function scheduleErrorMessage(message?: string): string {
  if (message?.includes("work_schedules_no_overlap")) {
    return "That employee already has an overlapping scheduled period.";
  }
  if (message?.includes("work_schedules_break_fits")) {
    return "The unpaid break must be shorter than the scheduled period.";
  }
  if (message?.includes("active employee")) return "Choose an active employee.";
  if (message?.includes("after scheduled start")) return "Scheduled end must be after the start.";
  if (message?.includes("management")) return "Only management can manage schedules.";
  return "The schedule could not be saved. Try again.";
}

export async function createScheduleAction(_previous: FormState, formData: FormData): Promise<FormState> {
  await requireManager();
  const parsed = workScheduleSchema.safeParse({
    employee_id: formData.get("employee_id"),
    work_date: formData.get("work_date"),
    start_local: formData.get("start_local"),
    end_local: formData.get("end_local"),
    unpaid_break_minutes: formData.get("unpaid_break_minutes") ?? 0,
    notes: formData.get("notes"),
  });
  if (!parsed.success) {
    return { message: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_work_schedule", {
    target_employee_id: parsed.data.employee_id,
    target_date: parsed.data.work_date,
    start_local: parsed.data.start_local,
    end_local: parsed.data.end_local,
    break_minutes: parsed.data.unpaid_break_minutes,
    schedule_notes: parsed.data.notes,
  });
  if (error) return { message: scheduleErrorMessage(error.message) };

  revalidateAttendance();
  return { message: "Scheduled working period created.", success: true };
}

export async function cancelScheduleAction(scheduleId: string): Promise<void> {
  await requireManager();
  if (!idSchema.safeParse(scheduleId).success) throw new Error("Invalid schedule reference.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_work_schedule", {
    target_schedule_id: scheduleId,
    cancel_reason: null,
  });
  if (error) throw new Error("The schedule could not be cancelled.");
  revalidateAttendance();
  redirect("/attendance/schedules?saved=cancelled");
}

function correctionErrorMessage(message?: string): string {
  if (message?.includes("Reopen the approved timesheet")) {
    return "Reopen the approved week before correcting this record.";
  }
  if (message?.includes("your own attendance")) return "You cannot correct your own attendance record.";
  if (message?.includes("correction reason is required")) return "Enter a correction reason.";
  if (message?.includes("after clock-in")) return "Clock-out must be after clock-in.";
  if (message?.includes("exceed 24 hours")) return "A corrected session cannot exceed 24 hours.";
  if (message?.includes("recorded breaks")) return "Correct the recorded breaks first.";
  if (message?.includes("inside its attendance session")) return "A break must stay inside its session.";
  if (message?.includes("management")) return "Only management can correct attendance.";
  return "The correction could not be saved. Try again.";
}

export async function correctSessionAction(
  sessionId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireManager();
  if (!idSchema.safeParse(sessionId).success) return { message: "Invalid attendance reference." };
  const parsed = attendanceCorrectionSchema.safeParse({
    clocked_in_local: formData.get("clocked_in_local"),
    clocked_out_local: formData.get("clocked_out_local"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { message: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("correct_attendance_session", {
    target_session_id: sessionId,
    new_clocked_in_local: parsed.data.clocked_in_local,
    new_clocked_out_local: parsed.data.clocked_out_local,
    correction_reason: parsed.data.reason,
  });
  if (error) return { message: correctionErrorMessage(error.message) };

  revalidateAttendance();
  revalidatePath(`/attendance/sessions/${sessionId}`);
  return { message: "Attendance correction recorded.", success: true };
}

export async function createCorrectedSessionAction(
  employeeId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireManager();
  if (!idSchema.safeParse(employeeId).success) return { message: "Invalid employee reference." };
  const parsed = attendanceCorrectionSchema.safeParse({
    clocked_in_local: formData.get("clocked_in_local"),
    clocked_out_local: formData.get("clocked_out_local"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { message: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }
  if (!parsed.data.clocked_out_local) {
    return { message: "A recorded session needs both a clock-in and a clock-out." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_corrected_attendance_session", {
    target_employee_id: employeeId,
    new_clocked_in_local: parsed.data.clocked_in_local,
    new_clocked_out_local: parsed.data.clocked_out_local,
    correction_reason: parsed.data.reason,
  });
  if (error) return { message: correctionErrorMessage(error.message) };

  revalidateAttendance();
  return { message: "Missing attendance recorded.", success: true };
}

export async function correctBreakAction(
  breakId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireManager();
  if (!idSchema.safeParse(breakId).success) return { message: "Invalid break reference." };
  const parsed = attendanceCorrectionSchema.safeParse({
    clocked_in_local: formData.get("clocked_in_local"),
    clocked_out_local: formData.get("clocked_out_local"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { message: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }
  if (!parsed.data.clocked_out_local) {
    return { message: "A corrected break needs a start and an end." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("correct_attendance_break", {
    target_break_id: breakId,
    new_started_local: parsed.data.clocked_in_local,
    new_ended_local: parsed.data.clocked_out_local,
    correction_reason: parsed.data.reason,
  });
  if (error) return { message: correctionErrorMessage(error.message) };

  revalidateAttendance();
  return { message: "Break correction recorded.", success: true };
}

export async function submitTimesheetAction(periodStart: string): Promise<void> {
  await requireActiveUser();
  if (!dateSchema.safeParse(periodStart).success) throw new Error("Invalid period reference.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_timesheet", { target_period: periodStart });
  if (error) {
    const code = error.message.includes("Resolve open sessions")
      ? "blocked"
      : error.message.includes("already been submitted")
        ? "already_submitted"
        : "unavailable";
    redirect(`/attendance/timesheets?period=${periodStart}&error=${code}`);
  }
  revalidateAttendance();
  redirect(`/attendance/timesheets?period=${periodStart}&saved=submitted`);
}

export async function reviewTimesheetAction(
  employeeId: string,
  periodStart: string,
  formData: FormData,
): Promise<void> {
  await requireManager();
  if (!idSchema.safeParse(employeeId).success) throw new Error("Invalid employee reference.");
  if (!dateSchema.safeParse(periodStart).success) throw new Error("Invalid period reference.");
  const parsed = timesheetReviewSchema.safeParse({
    action: formData.get("action"),
    note: formData.get("note"),
  });
  if (!parsed.success) {
    redirect(`/attendance/timesheets?employee=${employeeId}&period=${periodStart}&error=invalid`);
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("review_timesheet", {
    target_employee_id: employeeId,
    target_period: periodStart,
    review_action: parsed.data.action,
    note: parsed.data.note,
  });
  if (error) {
    const code = error.message.includes("Resolve open sessions")
      ? "blocked"
      : error.message.includes("your own timesheet")
        ? "self_review"
        : error.message.includes("Explain what the employee") || error.message.includes("Record why this approved week")
          ? "note_required"
          : "unavailable";
    redirect(`/attendance/timesheets?employee=${employeeId}&period=${periodStart}&error=${code}`);
  }

  revalidateAttendance();
  redirect(`/attendance/timesheets?employee=${employeeId}&period=${periodStart}&saved=${parsed.data.action}`);
}

export async function updateAttendanceSettingsAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireManager();
  const parsed = attendanceSettingsSchema.safeParse({
    late_grace_minutes: formData.get("late_grace_minutes"),
    early_departure_grace_minutes: formData.get("early_departure_grace_minutes"),
  });
  if (!parsed.success) {
    return {
      message: "Grace values must be between 0 and 120 minutes.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_attendance_settings", {
    late_minutes: parsed.data.late_grace_minutes,
    early_minutes: parsed.data.early_departure_grace_minutes,
  });
  if (error) return { message: "The attendance settings could not be saved." };

  revalidateAttendance();
  return { message: "Attendance policy updated.", success: true };
}
