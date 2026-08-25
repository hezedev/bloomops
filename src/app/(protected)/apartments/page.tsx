import type { Metadata } from "next";
import Link from "next/link";

import { ApartmentBoard } from "@/components/apartment-board";
import { EmptyState } from "@/components/empty-state";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { listApartmentBoard } from "@/lib/data/apartments";

export const metadata: Metadata = { title: "Apartments" };
export const dynamic = "force-dynamic";

export default async function ApartmentsPage() {
  const [user, apartments] = await Promise.all([requireActiveUser(), listApartmentBoard()]);
  const canManage = canManageOperations(user.role);
  const active = apartments.filter((apartment) => apartment.is_active).length;

  return (
    <div className="page-shell board-shell">
      <header className="page-header">
        <div>
          <p className="eyebrow">Live property</p>
          <h1>Apartments</h1>
          <p>
            Operational status of the property · {active} active of {apartments.length}
          </p>
        </div>
        {canManage && (
          <Link className="button button-primary" href="/apartments/new">
            Add apartment
          </Link>
        )}
      </header>

      {apartments.length === 0 ? (
        <EmptyState
          eyebrow="Apartments"
          title="No apartment records yet"
          description="Add the first apartment to begin the operational directory."
          action={
            canManage ? (
              <Link className="button button-primary" href="/apartments/new">
                Add apartment
              </Link>
            ) : undefined
          }
        />
      ) : (
        <ApartmentBoard apartments={apartments} />
      )}
    </div>
  );
}
