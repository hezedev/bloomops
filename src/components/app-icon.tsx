import type { SVGProps } from "react";

export type AppIconName =
  | "apartments"
  | "attendance"
  | "empty"
  | "housekeeping"
  | "inventory"
  | "logout"
  | "maintenance"
  | "more"
  | "my-space"
  | "overview"
  | "profile"
  | "reports"
  | "search"
  | "settings"
  | "staff"
  | "tasks";

type AppIconProps = Omit<SVGProps<SVGSVGElement>, "children" | "name"> & {
  name: AppIconName;
  size?: number;
};

/** A small, dependency-free icon set drawn for Bloom's operational interface. */
export function AppIcon({ name, size = 18, ...props }: AppIconProps) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    strokeWidth: 1.8,
  };

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      height={size}
      viewBox="0 0 24 24"
      width={size}
      {...props}
    >
      <g {...common}>{iconPaths[name]}</g>
    </svg>
  );
}

const iconPaths: Record<AppIconName, React.ReactNode> = {
  overview: (
    <>
      <rect height="7" rx="1.5" width="7" x="3" y="3" />
      <rect height="4" rx="1.5" width="7" x="14" y="3" />
      <rect height="7" rx="1.5" width="7" x="14" y="11" />
      <rect height="4" rx="1.5" width="7" x="3" y="14" />
    </>
  ),
  "my-space": (
    <>
      <path d="M8 4.5h8" />
      <path d="M9 3h6a1 1 0 0 1 1 1v2H8V4a1 1 0 0 1 1-1Z" />
      <path d="M7 5.5H5.8A1.8 1.8 0 0 0 4 7.3v12A1.8 1.8 0 0 0 5.8 21h12.4a1.8 1.8 0 0 0 1.8-1.7v-12a1.8 1.8 0 0 0-1.8-1.8H17" />
      <path d="m8 14 2.2 2.2L16 10.5" />
    </>
  ),
  apartments: (
    <>
      <path d="M4 21V5.5A1.5 1.5 0 0 1 5.5 4h9A1.5 1.5 0 0 1 16 5.5V21" />
      <path d="M16 9h2.5a1.5 1.5 0 0 1 1.5 1.5V21M2 21h20M8 8h1M12 8h1M8 12h1M12 12h1M8 16h1M12 16h1" />
    </>
  ),
  tasks: (
    <>
      <rect height="16" rx="2" width="16" x="4" y="4" />
      <path d="m8 12 2.5 2.5L16 9" />
    </>
  ),
  housekeeping: (
    <>
      <path d="m12 3 .7 2.2A5 5 0 0 0 16 8.3l2.2.7-2.2.7a5 5 0 0 0-3.3 3.1L12 15l-.7-2.2A5 5 0 0 0 8 9.7L5.8 9 8 8.3a5 5 0 0 0 3.3-3.1L12 3Z" />
      <path d="m18.5 14 .35 1.1a2.5 2.5 0 0 0 1.55 1.55l1.1.35-1.1.35a2.5 2.5 0 0 0-1.55 1.55L18.5 20l-.35-1.1a2.5 2.5 0 0 0-1.55-1.55L15.5 17l1.1-.35a2.5 2.5 0 0 0 1.55-1.55l.35-1.1Z" />
    </>
  ),
  maintenance: (
    <>
      <path d="M14.2 6.1a4 4 0 0 0-5.1 5.1L3.5 16.8a2.6 2.6 0 1 0 3.7 3.7l5.6-5.6a4 4 0 0 0 5.1-5.1l-2.5 2.5-2.8-.8-.8-2.8 2.4-2.6Z" />
      <path d="m6 18 0 .01" />
    </>
  ),
  inventory: (
    <>
      <path d="m4 7 8-4 8 4-8 4-8-4Z" />
      <path d="m4 7 8 4 8-4v10l-8 4-8-4V7Z" />
      <path d="M12 11v10" />
    </>
  ),
  staff: (
    <>
      <path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20" />
      <circle cx="9.5" cy="7.5" r="3.5" />
      <path d="M16 4.2a3.5 3.5 0 0 1 0 6.6M18 14.8a4 4 0 0 1 3 3.7V20" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 21a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  attendance: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  reports: (
    <>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m16.2 16.2 4.3 4.3" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="19" cy="12" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  logout: (
    <>
      <path d="M10 5H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h5M14 8l4 4-4 4M8 12h10" />
    </>
  ),
  empty: (
    <>
      <path d="M4 13.5 6.3 5h11.4l2.3 8.5V19a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5.5Z" />
      <path d="M4 14h4l1.5 2h5l1.5-2h4" />
    </>
  ),
};
