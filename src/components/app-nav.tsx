"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavItem = {
  label: string;
  href: string;
  mark: string;
  future?: boolean;
  /** Replaced by the personal profile link for restricted roles. */
  managerOnly?: boolean;
  /** Hidden entirely from restricted roles rather than substituted. */
  managementOnly?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  { label: "Overview", href: "/overview", mark: "O" },
  { label: "Apartments", href: "/apartments", mark: "A" },
  { label: "Tasks", href: "/tasks", mark: "T" },
  { label: "Housekeeping", href: "/housekeeping", mark: "H" },
  { label: "Maintenance", href: "/maintenance", mark: "M" },
  { label: "Staff", href: "/staff", mark: "S", managerOnly: true },
  { label: "Attendance", href: "/attendance", mark: "A" },
  { label: "Reports", href: "/reports", mark: "R", managementOnly: true },
  { label: "Settings", href: "/planned/settings", mark: "S", future: true },
];

export function AppNav({ canManage }: { canManage: boolean }) {
  const pathname = usePathname();
  const items = NAV_ITEMS.filter((item) => canManage || !item.managementOnly).map((item) => {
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
