const MESSAGES: Record<string, string> = {
  created: "Record created successfully.",
  updated: "Changes saved successfully.",
  activated: "Record activated successfully.",
  deactivated: "Record deactivated successfully.",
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
