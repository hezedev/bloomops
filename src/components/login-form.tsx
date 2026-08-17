"use client";

import { useActionState } from "react";

import { loginAction } from "@/app/(auth)/actions";
import { SubmitButton } from "@/components/submit-button";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";

export function LoginForm({ configured }: { configured: boolean }) {
  const [state, formAction] = useActionState(loginAction, INITIAL_FORM_STATE);

  return (
    <form className="login-form" action={formAction} noValidate>
      <div className="field-group">
        <label htmlFor="email">Work email</label>
        <input id="email" name="email" type="email" autoComplete="username" placeholder="you@bloomliving.com" required aria-describedby={state.fieldErrors?.email ? "email-error" : undefined} />
        {state.fieldErrors?.email && <p className="field-error" id="email-error">{state.fieldErrors.email[0]}</p>}
      </div>
      <div className="field-group">
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required aria-describedby={state.fieldErrors?.password ? "password-error" : undefined} />
        {state.fieldErrors?.password && <p className="field-error" id="password-error">{state.fieldErrors.password[0]}</p>}
      </div>
      {state.message && <div className="notice notice-error" role="alert">{state.message}</div>}
      <SubmitButton disabled={!configured} pendingLabel="Signing in…" className="button button-primary button-full">
        Sign in to Bloom Ops
      </SubmitButton>
    </form>
  );
}
