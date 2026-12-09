import type { Metadata } from "next";
import { createTaskAction } from "@/app/actions";
import { TaskBoard } from "@/app/_components/task-board";
import { listTasks } from "@/lib/tasks/api";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Tasks" };

export default async function HomePage() {
  const result = await listTasks();
  return (
    <main id="main-content">
      <h1>Tasks</h1>
      <TaskBoard initialTasks={result.ok ? result.tasks : null} createTask={createTaskAction} />
    </main>
  );
}
