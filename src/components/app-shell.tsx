import { logoutAction } from "@/app/(auth)/actions";
import { AppNav } from "@/components/app-nav";
import { AppIcon } from "@/components/app-icon";
import { Brand } from "@/components/brand";
import { CommandMenu } from "@/components/command-menu";
import type { CurrentUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { ROLE_LABELS } from "@/lib/domain/constants";

export function AppShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  const initials = `${user.firstName.charAt(0)}${user.lastName.charAt(0)}` || "B";
  const canManage = canManageOperations(user.role);

  return (
    <div className={`app-frame app-role-${user.role}`}>
      <aside className="sidebar">
        <Brand />
        <AppNav canManage={canManage} role={user.role} />
        <div className="sidebar-account">
          <span className="avatar" aria-hidden="true">{initials.toUpperCase()}</span>
          <span className="account-copy">
            <strong>{user.displayName}</strong>
            <small>{ROLE_LABELS[user.role]}</small>
          </span>
          <form action={logoutAction}>
            <button className="logout-button" type="submit" aria-label="Log out"><AppIcon name="logout" /></button>
          </form>
        </div>
      </aside>
      <CommandMenu canManage={canManage} />

      <header className="mobile-header">
        <Brand compact />
        <div>
          <strong>{user.displayName}</strong>
          <span>{ROLE_LABELS[user.role]}</span>
        </div>
        <form action={logoutAction}>
          <button className="logout-button" type="submit" aria-label="Log out"><AppIcon name="logout" /></button>
        </form>
      </header>

      <main className="app-main">{children}</main>
      <div className="mobile-nav-wrap"><AppNav canManage={canManage} role={user.role} variant="mobile" /></div>
    </div>
  );
}
