import { logoutAction } from "@/app/(auth)/actions";
import { Brand } from "@/components/brand";

export default function AccountDisabledPage() {
  return (
    <div className="state-page">
      <Brand />
      <div className="state-card">
        <span className="state-code">Access paused</span>
        <h1>This account is inactive</h1>
        <p>Your session is valid, but your Bloom Ops profile does not currently have operational access. Contact an owner or administrator.</p>
        <form action={logoutAction}>
          <button className="button button-primary" type="submit">Return to sign in</button>
        </form>
      </div>
    </div>
  );
}
