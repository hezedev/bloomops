"use client";

export default function ProtectedError({ reset }: { reset: () => void }) {
  return (
    <div className="page-shell">
      <div className="state-card inline-state">
        <span className="state-code">Something went wrong</span>
        <h1>We could not load this page</h1>
        <p>No changes were made. Try the request again.</p>
        <button className="button button-primary" type="button" onClick={reset}>Try again</button>
      </div>
    </div>
  );
}
