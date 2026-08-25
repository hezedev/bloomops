import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/login-form";
import { getCurrentUser } from "@/lib/auth/dal";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Staff sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const configured = isSupabaseConfigured();
  const user = configured ? await getCurrentUser() : null;
  if (user?.isActive) redirect("/overview");

  return (
    <div className="login-shell">
      <section className="login-intro">
        <Brand />
        <div className="login-intro-copy">
          <p className="eyebrow">Internal workspace</p>
          <h1>One calm place for the day-to-day.</h1>
          <p>Keep apartments and staff records clear, current, and ready for the team that makes every stay work.</p>
        </div>
        <p className="login-footnote">Bloom Living · Staff access only</p>
      </section>
      <section className="login-panel">
        <div className="login-card">
          <p className="eyebrow">Welcome back</p>
          <h2>Sign in to Bloom Ops</h2>
          <p>Use the email or username and password provided by your administrator.</p>
          {!configured && (
            <div className="notice notice-warning" role="status">
              <strong>Setup required.</strong> Add the two Supabase values from <code>.env.example</code> to <code>.env.local</code> before signing in.
            </div>
          )}
          <LoginForm configured={configured} />
          <p className="privacy-note">There is no public registration. Access is managed internally.</p>
        </div>
      </section>
    </div>
  );
}
