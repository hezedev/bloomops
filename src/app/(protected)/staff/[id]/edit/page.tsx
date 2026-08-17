import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { updateEmployeeAction } from "@/app/(protected)/staff/actions";
import { EmployeeForm } from "@/components/employee-form";
import { requireManager } from "@/lib/auth/dal";
import { getEmployee } from "@/lib/data/employees";

export const metadata: Metadata = { title: "Edit employee" };

export default async function EditEmployeePage({ params }: { params: Promise<{ id: string }> }) {
  await requireManager();
  const { id } = await params;
  const employee = await getEmployee(id);
  if (!employee) notFound();
  const action = updateEmployeeAction.bind(null, employee.id);

  return (
    <div className="page-shell page-narrow">
      <header className="page-header"><div><p className="eyebrow">Employee record</p><h1>Edit {employee.first_name} {employee.last_name}</h1><p>Protected authentication roles cannot be changed from this form.</p></div></header>
      <EmployeeForm action={action} employee={employee} />
    </div>
  );
}
