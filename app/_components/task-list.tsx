import { WarningIcon } from "@/app/_components/icons";
import { LOAD_FAILED, NO_DUE_DATE, NO_TASKS } from "@/lib/tasks/types";
import type { Task } from "@/lib/tasks/types";

export function TaskList({ tasks }: { tasks: Task[] | null }) {
  return (
    <section aria-labelledby="tasks-heading">
      <h2 id="tasks-heading">Your tasks</h2>
      {tasks === null ? (
        <p className="state">
          <WarningIcon />
          {LOAD_FAILED}
        </p>
      ) : tasks.length === 0 ? (
        <p>{NO_TASKS}</p>
      ) : (
        <ol className="task-list">
          {tasks.map((task) => (
            <li className="task-row" key={task.id}>
              <span>{task.title}</span>
              {task.due_date ? (
                <time className="task-due" dateTime={task.due_date}>
                  {task.due_date}
                </time>
              ) : (
                <span className="task-due">{NO_DUE_DATE}</span>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
