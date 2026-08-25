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
        <label htmlFor="identifier">Work email or username</label>
        <input id="identifier" name="identifier" type="text" autoCapitalize="none" autoComplete="username" placeholder="Gertraud" required aria-describedby={state.fieldErrors?.identifier ? "identifier-error" : undefined} />
        {state.fieldErrors?.identifier && <p className="field-error" id="identifier-error">{state.fieldErrors.identifier[0]}</p>}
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
