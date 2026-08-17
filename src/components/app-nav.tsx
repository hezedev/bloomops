"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavItem = {
  label: string;
  href: string;
  mark: string;
  future?: boolean;
  managerOnly?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  { label: "Overview", href: "/overview", mark: "O" },
  { label: "Apartments", href: "/apartments", mark: "A" },
  { label: "Tasks", href: "/planned/tasks", mark: "T", future: true },
  { label: "Housekeeping", href: "/planned/housekeeping", mark: "H", future: true },
  { label: "Maintenance", href: "/planned/maintenance", mark: "M", future: true },
  { label: "Staff", href: "/staff", mark: "S", managerOnly: true },
  { label: "Attendance", href: "/planned/attendance", mark: "A", future: true },
  { label: "Settings", href: "/planned/settings", mark: "S", future: true },
];

export function AppNav({ canManage }: { canManage: boolean }) {
  const pathname = usePathname();
  const items = NAV_ITEMS.map((item) => {
    if (item.managerOnly && !canManage) {
      return { label: "My profile", href: "/my-profile", mark: "P" };
    }
    return item;
  });

  return (
    <nav className="app-nav" aria-label="Primary navigation">
      {items.map((item) => {
        const active = pathname === item.href ||
          (item.href !== "/overview" && pathname.startsWith(`${item.href}/`));
        return (
          <Link key={item.href} className={active ? "nav-link is-active" : "nav-link"} href={item.href}>
            <span className="nav-mark" aria-hidden="true">{item.mark}</span>
            <span className="nav-label">{item.label}</span>
            {item.future && <span className="nav-future">Soon</span>}
          </Link>
        );
      })}
    </nav>
  );
}
