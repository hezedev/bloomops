"use server";

import { redirect } from "next/navigation";

import { loginSchema, type FormState } from "@/lib/domain/validation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function loginAction(
  _previousState: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    identifier: formData.get("identifier"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      message: "Check the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      message: "Bloom Ops is not connected to Supabase in this environment.",
    };
  }

  const configuredAlias = process.env.BLOOM_OPS_LOGIN_ALIAS?.trim();
  const configuredAliasEmail = process.env.BLOOM_OPS_LOGIN_ALIAS_EMAIL?.trim();
  const email = configuredAlias && configuredAliasEmail &&
    parsed.data.identifier.localeCompare(configuredAlias, undefined, { sensitivity: "accent" }) === 0
    ? configuredAliasEmail
    : parsed.data.identifier;

  if (!email.includes("@")) {
    return { message: "The email, username, or password is incorrect." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return { message: "The email, username, or password is incorrect." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError || !profile?.is_active) {
    redirect("/account-disabled");
  }

  redirect("/overview");
}

export async function logoutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }

  redirect("/login");
}
