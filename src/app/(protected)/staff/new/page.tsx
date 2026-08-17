import type { Metadata } from "next";

import { createEmployeeAction } from "@/app/(protected)/staff/actions";
import { EmployeeForm } from "@/components/employee-form";
import { requireManager } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Add employee" };

export default async function NewEmployeePage() {
  await requireManager();
  return (
    <div className="page-shell page-narrow">
      <header className="page-header"><div><p className="eyebrow">New staff record</p><h1>Add an employee</h1><p>This creates an operations record only. It does not create login credentials.</p></div></header>
      <EmployeeForm action={createEmployeeAction} />
    </div>
  );
}
