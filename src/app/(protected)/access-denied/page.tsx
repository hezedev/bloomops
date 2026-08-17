import Link from "next/link";

export default function AccessDeniedPage() {
  return (
    <div className="page-shell">
      <div className="state-card inline-state">
        <span className="state-code">403 · Restricted</span>
        <h1>This area needs manager access</h1>
        <p>Your account is active, but your current role cannot open this page.</p>
        <Link className="button button-primary" href="/overview">Back to overview</Link>
      </div>
    </div>
  );
}
