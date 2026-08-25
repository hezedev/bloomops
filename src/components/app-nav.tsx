"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { AppIcon, type AppIconName } from "@/components/app-icon";
import type { AppRole } from "@/types/database";

type NavItem = {
  label: string;
  href: string;
  icon: AppIconName;
  future?: boolean;
  /** Replaced by the personal profile link for restricted roles. */
  managerOnly?: boolean;
  /** Hidden entirely from restricted roles rather than substituted. */
  managementOnly?: boolean;
};

type NavGroup = {
  /** Undefined for the primary group, which needs no heading. */
  label?: string;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    items: [
      { label: "Overview", href: "/overview", icon: "overview" },
      { label: "My space", href: "/my-space", icon: "my-space", managementOnly: true },
      { label: "Apartments", href: "/apartments", icon: "apartments" },
    ],
  },
  {
    label: "Operations",
    items: [
      { label: "Tasks", href: "/tasks", icon: "tasks" },
      { label: "Housekeeping", href: "/housekeeping", icon: "housekeeping" },
      { label: "Maintenance", href: "/maintenance", icon: "maintenance" },
      { label: "Inventory", href: "/inventory", icon: "inventory" },
    ],
  },
  {
    label: "People",
    items: [
      { label: "Staff", href: "/staff", icon: "staff", managerOnly: true },
      { label: "Attendance", href: "/attendance", icon: "attendance" },
    ],
  },
  {
    label: "Insights",
    items: [{ label: "Reports", href: "/reports", icon: "reports", managementOnly: true }],
  },
  {
    items: [{ label: "Settings", href: "/planned/settings", icon: "settings", future: true }],
  },
];

const MOBILE_PRIMARY: Record<AppRole, string[]> = {
  owner_admin: ["/overview", "/apartments", "/tasks", "/attendance"],
  manager: ["/overview", "/apartments", "/tasks", "/attendance"],
  housekeeping: ["/overview", "/housekeeping", "/apartments", "/attendance"],
  maintenance: ["/overview", "/maintenance", "/apartments", "/attendance"],
};

function resolve(items: NavItem[], canManage: boolean): NavItem[] {
  return items
    .filter((item) => canManage || !item.managementOnly)
    .map((item) =>
      item.managerOnly && !canManage
        ? { label: "My profile", href: "/my-profile", icon: "profile" }
        : item,
    );
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/overview" && pathname.startsWith(`${href}/`));
}

export function AppNav({
  canManage,
  role,
  variant = "sidebar",
}: {
  canManage: boolean;
  role: AppRole;
  /** The mobile bar keeps four destinations plus an accessible More menu. */
  variant?: "sidebar" | "mobile";
}) {
  const pathname = usePathname();
  // Storing the route the menu was opened on means a navigation closes it derivedly,
  // without an effect that would re-render in a cascade.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const moreOpen = openedOn === pathname;
  const setMoreOpen = (open: boolean) => setOpenedOn(open ? pathname : null);
  const moreRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!moreOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenedOn(null);
    }
    function onPointerDown(event: PointerEvent) {
      if (!moreRef.current?.contains(event.target as Node)) setOpenedOn(null);
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [moreOpen]);

  function renderLink(item: NavItem) {
    const active = isActive(pathname, item.href);
    return (
      <Link
        aria-current={active ? "page" : undefined}
        className={active ? "nav-link is-active" : "nav-link"}
        href={item.href}
        key={item.href}
      >
        <span className="nav-mark" aria-hidden="true">
          <AppIcon name={item.icon} />
        </span>
        <span className="nav-label">{item.label}</span>
        {item.future && <span className="nav-future">Soon</span>}
      </Link>
    );
  }

  if (variant === "mobile") {
    const all = NAV_GROUPS.flatMap((group) => resolve(group.items, canManage));
    const primaryHrefs = MOBILE_PRIMARY[role];
    const primary = primaryHrefs.map((href) => all.find((item) => item.href === href)).filter(
      (item): item is NavItem => Boolean(item),
    );
    const overflow = all.filter((item) => !primaryHrefs.includes(item.href));
    const overflowActive = overflow.some((item) => isActive(pathname, item.href));

    return (
      <nav className="app-nav" aria-label="Primary navigation">
        {primary.map(renderLink)}
        <div className="nav-more" ref={moreRef}>
          {moreOpen && (
            <div className="nav-more-sheet" id={menuId} role="menu" aria-label="More destinations">
              {overflow.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    aria-current={active ? "page" : undefined}
                    className={active ? "nav-more-link is-active" : "nav-more-link"}
                    href={item.href}
                    key={item.href}
                    onClick={() => setMoreOpen(false)}
                    role="menuitem"
                  >
                    <span className="nav-mark" aria-hidden="true">
                      <AppIcon name={item.icon} />
                    </span>
                    <span className="nav-label">{item.label}</span>
                    {item.future && <span className="nav-future">Soon</span>}
                  </Link>
                );
              })}
            </div>
          )}
          <button
            aria-controls={moreOpen ? menuId : undefined}
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            className={overflowActive || moreOpen ? "nav-link is-active" : "nav-link"}
            onClick={() => setMoreOpen(!moreOpen)}
            type="button"
          >
            <span className="nav-mark" aria-hidden="true">
              <AppIcon name="more" />
            </span>
            <span className="nav-label">More</span>
          </button>
        </div>
      </nav>
    );
  }

  return (
    <nav className="app-nav app-nav-grouped" aria-label="Primary navigation">
      {NAV_GROUPS.map((group, index) => {
        const items = resolve(group.items, canManage);
        if (items.length === 0) return null;
        return (
          <div className="nav-group" key={group.label ?? `group-${index}`}>
            {group.label && <p className="nav-group-label">{group.label}</p>}
            {items.map(renderLink)}
          </div>
        );
      })}
    </nav>
  );
}
