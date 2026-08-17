import Link from "next/link";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link className="brand" href="/overview" aria-label="Bloom Ops overview">
      <span className="brand-mark" aria-hidden="true">B</span>
      {!compact && (
        <span>
          <strong>Bloom</strong>
          <small>Operations</small>
        </span>
      )}
    </Link>
  );
}
