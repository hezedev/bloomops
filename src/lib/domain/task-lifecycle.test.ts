import { describe, expect, it } from "vitest";

import {
  allowedTaskTransitions,
  canTransitionTask,
  isTaskDueToday,
  isTaskOverdue,
  requiredChecklistComplete,
} from "@/lib/domain/task-lifecycle";
import { TASK_PRIORITIES, TASK_STATUSES } from "@/lib/domain/constants";

describe("task lifecycle", () => {
  it("exposes the required statuses and priorities", () => {
    expect(TASK_STATUSES).toEqual(["todo", "in_progress", "review", "completed", "rejected", "cancelled"]);
    expect(TASK_PRIORITIES).toEqual(["low", "normal", "high", "urgent"]);
  });

  it("allows the normal management lifecycle and rejection reopen", () => {
    expect(canTransitionTask("todo", "in_progress", "management")).toBe(true);
    expect(canTransitionTask("in_progress", "review", "management")).toBe(true);
    expect(canTransitionTask("review", "completed", "management")).toBe(true);
    expect(canTransitionTask("review", "rejected", "management")).toBe(true);
    expect(canTransitionTask("rejected", "in_progress", "management")).toBe(true);
  });

  it("keeps employee transitions narrower than management", () => {
    expect(allowedTaskTransitions("review", "assigned_employee")).toEqual([]);
    expect(canTransitionTask("todo", "cancelled", "assigned_employee")).toBe(false);
    expect(canTransitionTask("review", "completed", "assigned_employee")).toBe(false);
    expect(canTransitionTask("rejected", "in_progress", "assigned_employee")).toBe(true);
  });

  it("rejects terminal and nonsensical transitions", () => {
    expect(allowedTaskTransitions("completed", "management")).toEqual([]);
    expect(canTransitionTask("completed", "in_progress", "management")).toBe(false);
    expect(canTransitionTask("todo", "completed", "management")).toBe(false);
  });

  it("requires every required checklist item", () => {
    expect(requiredChecklistComplete([])).toBe(true);
    expect(requiredChecklistComplete([{ is_required: true, is_completed: true }, { is_required: false, is_completed: false }])).toBe(true);
    expect(requiredChecklistComplete([{ is_required: true, is_completed: false }])).toBe(false);
  });

  it("calculates overdue and due-today without flagging terminal work", () => {
    const now = new Date("2026-08-17T12:00:00Z");
    expect(isTaskOverdue("2026-08-17T11:59:00Z", "todo", now)).toBe(true);
    expect(isTaskOverdue("2026-08-17T11:59:00Z", "completed", now)).toBe(false);
    expect(isTaskDueToday("2026-08-17T15:00:00Z", "in_progress", now)).toBe(true);
    expect(isTaskDueToday(null, "todo", now)).toBe(false);
  });
});
