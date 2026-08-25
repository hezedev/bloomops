"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppIcon, type AppIconName } from "@/components/app-icon";

type Command = {
  group: "Navigate" | "Create";
  href: string;
  icon: AppIconName;
  keywords: string;
  label: string;
  managementOnly?: boolean;
};

const COMMANDS: Command[] = [
  { group: "Navigate", href: "/overview", icon: "overview", keywords: "dashboard home live", label: "Overview" },
  { group: "Navigate", href: "/my-space", icon: "my-space", keywords: "personal todo reminders", label: "My space", managementOnly: true },
  { group: "Navigate", href: "/apartments", icon: "apartments", keywords: "rooms property units", label: "Apartments" },
  { group: "Navigate", href: "/tasks", icon: "tasks", keywords: "work assignments", label: "Tasks" },
  { group: "Navigate", href: "/housekeeping", icon: "housekeeping", keywords: "cleaning rooms", label: "Housekeeping" },
  { group: "Navigate", href: "/maintenance", icon: "maintenance", keywords: "issues repairs", label: "Maintenance" },
  { group: "Navigate", href: "/inventory", icon: "inventory", keywords: "stock supplies", label: "Inventory" },
  { group: "Navigate", href: "/staff", icon: "staff", keywords: "people employees team", label: "Staff", managementOnly: true },
  { group: "Navigate", href: "/attendance", icon: "attendance", keywords: "clock timesheets schedules", label: "Attendance" },
  { group: "Navigate", href: "/reports", icon: "reports", keywords: "analytics insights metrics", label: "Reports", managementOnly: true },
  { group: "Navigate", href: "/my-profile", icon: "profile", keywords: "account personal", label: "My profile" },
  { group: "Create", href: "/apartments/new", icon: "apartments", keywords: "new room unit", label: "Add apartment", managementOnly: true },
  { group: "Create", href: "/tasks/new", icon: "tasks", keywords: "new work assignment", label: "Create task", managementOnly: true },
  { group: "Create", href: "/housekeeping/new", icon: "housekeeping", keywords: "new cleaning job", label: "Create cleaning job", managementOnly: true },
  { group: "Create", href: "/maintenance/new", icon: "maintenance", keywords: "new report repair", label: "Report maintenance issue" },
  { group: "Create", href: "/inventory/new", icon: "inventory", keywords: "new stock supply", label: "Add inventory item", managementOnly: true },
  { group: "Create", href: "/staff/new", icon: "staff", keywords: "new employee person", label: "Add employee", managementOnly: true },
];

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.matches("input, textarea, select, [contenteditable='true']");
}

export function CommandMenu({ canManage }: { canManage: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const available = useMemo(
    () => COMMANDS.filter((command) => canManage || !command.managementOnly),
    [canManage],
  );
  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return available;
    return available.filter((command) =>
      `${command.label} ${command.keywords}`.toLowerCase().includes(needle),
    );
  }, [available, query]);

  useEffect(() => {
    function onShortcut(event: KeyboardEvent) {
      if (open && event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      const commandKey = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      const searchKey = event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey;
      if (!commandKey && (!searchKey || isTypingTarget(event.target))) return;
      event.preventDefault();
      if (open) close();
      else openMenu();
    }
    document.addEventListener("keydown", onShortcut);
    return () => document.removeEventListener("keydown", onShortcut);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  function openMenu() {
    setQuery("");
    setActiveIndex(0);
    setOpen(true);
  }

  function close({ restoreFocus = true } = {}) {
    setOpen(false);
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus());
  }

  function run(command: Command) {
    setOpen(false);
    router.push(command.href);
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, results.length - 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
      return;
    }
    if (event.key === "Enter" && results[activeIndex]) {
      event.preventDefault();
      run(results[activeIndex]);
    }
  }

  return (
    <>
      <button
        aria-haspopup="dialog"
        className="command-trigger"
        onClick={openMenu}
        ref={triggerRef}
        type="button"
      >
        <AppIcon name="search" />
        <span>Search</span>
        <kbd>⌘K</kbd>
      </button>

      {open && (
        <div className="command-backdrop" onMouseDown={() => close()}>
          <section
            aria-label="Search pages and actions"
            aria-modal="true"
            className="command-dialog"
            onMouseDown={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="command-search">
              <AppIcon name="search" />
              <input
                aria-activedescendant={results[activeIndex] ? `command-option-${activeIndex}` : undefined}
                aria-controls="command-results"
                aria-label="Search pages and actions"
                aria-expanded="true"
                aria-haspopup="listbox"
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={onInputKeyDown}
                placeholder="Search pages and actions…"
                ref={inputRef}
                role="combobox"
                value={query}
              />
              <kbd>Esc</kbd>
            </div>
            <div className="command-results" id="command-results" role="listbox">
              {results.length === 0 ? (
                <p className="command-empty">No matching page or action</p>
              ) : (
                (["Navigate", "Create"] as const).map((group) => {
                  const grouped = results.filter((command) => command.group === group);
                  if (grouped.length === 0) return null;
                  return (
                    <div className="command-group" key={group}>
                      <p>{group}</p>
                      {grouped.map((command) => {
                        const index = results.indexOf(command);
                        return (
                          <button
                            aria-selected={activeIndex === index}
                            className={activeIndex === index ? "command-option is-active" : "command-option"}
                            id={`command-option-${index}`}
                            key={`${command.group}-${command.href}`}
                            onClick={() => run(command)}
                            onMouseEnter={() => setActiveIndex(index)}
                            role="option"
                            type="button"
                          >
                            <span className="command-option-icon"><AppIcon name={command.icon} /></span>
                            <span>{command.label}</span>
                            <small>{command.group === "Navigate" ? command.href : "Action"}</small>
                          </button>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>
            <footer className="command-footer">
              <span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
              <span><kbd>↵</kbd> Open</span>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}
