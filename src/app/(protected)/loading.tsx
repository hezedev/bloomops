export default function Loading() {
  return (
    <div className="page-shell" aria-busy="true" aria-label="Loading page">
      <div className="skeleton skeleton-title" />
      <div className="metric-grid">
        <div className="skeleton skeleton-card" />
        <div className="skeleton skeleton-card" />
        <div className="skeleton skeleton-card" />
      </div>
      <div className="skeleton skeleton-table" />
    </div>
  );
}
