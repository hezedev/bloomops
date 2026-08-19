export default function Loading() {
  return (
    <div className="page-shell dashboard-shell" aria-busy="true" aria-label="Loading page">
      <div className="skeleton skeleton-title" />
      <div className="skeleton skeleton-strip" />
      <div className="skeleton-columns">
        <div className="skeleton skeleton-primary" />
        <div className="skeleton skeleton-secondary" />
      </div>
    </div>
  );
}
