import type { Metadata } from "next";

import { deletePersonalTodoAction, setPersonalTodoCompletedAction } from "@/app/(protected)/my-space/actions";
import { EmptyState } from "@/components/empty-state";
import { PersonalTodoForm } from "@/components/personal-todo-form";
import { ConfirmSubmitButton, SubmitButton } from "@/components/submit-button";
import { requireManager } from "@/lib/auth/dal";
import { PERSONAL_TODO_SCOPE_LABELS } from "@/lib/domain/constants";
import { listPersonalTodos } from "@/lib/data/personal-todos";
import type { PersonalTodo } from "@/types/database";

export const metadata: Metadata = { title: "My space" };
export const dynamic = "force-dynamic";

type Query = { saved?: string | string[] };

function viennaToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Vienna",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function dueLabel(dueOn: string | null): string | null {
  if (!dueOn) return null;
  return new Date(`${dueOn}T00:00:00`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function TodoList({ todos, completed }: { todos: PersonalTodo[]; completed: boolean }) {
  const today = viennaToday();
  return (
    <section className="panel personal-todo-list" aria-label={completed ? "Completed personal to-dos" : "Open personal to-dos"}>
      <div className="panel-header">
        <div>
          <p className="eyebrow">{completed ? "Done" : "Focus"}</p>
          <h2>{completed ? "Completed" : "Open to-dos"}</h2>
        </div>
        <span>{todos.length} {todos.length === 1 ? "item" : "items"}</span>
      </div>
      <div className="personal-todo-items">
        {todos.map((todo) => {
          const overdue = !completed && Boolean(todo.due_on && todo.due_on < today);
          return (
            <article className={completed ? "personal-todo-item is-complete" : "personal-todo-item"} key={todo.id}>
              <form action={setPersonalTodoCompletedAction.bind(null, todo.id, !completed)}>
                <SubmitButton
                  className="personal-todo-check"
                  pendingLabel="…"
                >
                  <span aria-hidden="true">{completed ? "✓" : ""}</span>
                  <span className="sr-only">{completed ? `Reopen ${todo.title}` : `Complete ${todo.title}`}</span>
                </SubmitButton>
              </form>
              <div className="personal-todo-copy">
                <div className="personal-todo-title-line">
                  <strong>{todo.title}</strong>
                  <span className={`personal-scope scope-${todo.scope}`}>{PERSONAL_TODO_SCOPE_LABELS[todo.scope]}</span>
                </div>
                {todo.notes && <p>{todo.notes}</p>}
                {todo.due_on && (
                  <small className={overdue ? "is-overdue" : ""}>
                    {overdue ? "Overdue · " : "Due · "}{dueLabel(todo.due_on)}
                  </small>
                )}
              </div>
              <form action={deletePersonalTodoAction.bind(null, todo.id)}>
                <ConfirmSubmitButton
                  className="text-button text-danger personal-todo-delete"
                  confirmMessage={`Permanently delete “${todo.title}”?`}
                  pendingLabel="Deleting…"
                >
                  Delete
                </ConfirmSubmitButton>
              </form>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export default async function MySpacePage({ searchParams }: { searchParams: Promise<Query> }) {
  const [user, todos, query] = await Promise.all([requireManager(), listPersonalTodos(), searchParams]);
  const open = todos.filter((todo) => !todo.is_completed);
  const completed = todos.filter((todo) => todo.is_completed);
  const company = open.filter((todo) => todo.scope === "company").length;
  const personal = open.filter((todo) => todo.scope === "personal").length;
  const saved = typeof query.saved === "string" ? query.saved : undefined;

  return (
    <div className="page-shell personal-space-shell">
      <header className="page-header personal-space-header">
        <div>
          <p className="eyebrow">Private workspace</p>
          <h1>{user.firstName}&apos;s space</h1>
          <p>Keep company follow-ups and personal reminders together without adding them to the shared operations queue.</p>
        </div>
        <div className="identity-card personal-space-privacy">
          <span>Visibility</span>
          <strong>Only you</strong>
          <small>Other managers and staff cannot see these items.</small>
        </div>
      </header>

      {saved === "created" && <div className="notice notice-success personal-space-notice" role="status">To-do added to your private list.</div>}

      <section className="ops-strip personal-space-summary" aria-label="Personal to-do summary">
        <span className="ops-stat"><strong>{open.length}</strong>Open</span>
        <span className="ops-stat"><strong>{company}</strong>Company</span>
        <span className="ops-stat"><strong>{personal}</strong>Personal</span>
        <span className="ops-stat"><strong>{completed.length}</strong>Completed</span>
      </section>

      <div className="personal-space-grid">
        <PersonalTodoForm />
        <div className="personal-space-lists">
          {open.length === 0 ? (
            <EmptyState
              eyebrow="My space"
              title="Your list is clear"
              description="Add a company follow-up or personal reminder using the form. Only you will be able to see it."
            />
          ) : (
            <TodoList completed={false} todos={open} />
          )}
          {completed.length > 0 && <TodoList completed todos={completed} />}
        </div>
      </div>
    </div>
  );
}
