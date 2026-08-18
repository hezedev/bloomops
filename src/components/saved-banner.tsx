const MESSAGES: Record<string, string> = {
  created: "Record created successfully.",
  updated: "Changes saved successfully.",
  activated: "Record activated successfully.",
  deactivated: "Record deactivated successfully.",
  todo: "Task returned to To Do.",
  in_progress: "Task work is now in progress.",
  review: "Task submitted for review.",
  completed: "Task completed successfully.",
  rejected: "Task rejected with feedback.",
  cancelled: "Task cancelled.",
  archived: "Task archived from active lists.",
  restored: "Task restored to active lists.",
  reported: "Maintenance issue reported successfully.",
};

export function SavedBanner({ value }: { value?: string }) {
  const message = value ? MESSAGES[value] : undefined;
  if (!message) return null;

  return (
    <div className="notice notice-success" role="status">
      <strong>Done.</strong> {message}
    </div>
  );
}
