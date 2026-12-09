"use client";

import { useState } from "react";
import { TaskForm } from "@/app/_components/task-form";
import { TaskList } from "@/app/_components/task-list";
import type { CreateResult, Task, TaskInput } from "@/lib/tasks/types";

export type TaskBoardProps = {
  initialTasks: Task[] | null;
  createTask: (input: TaskInput) => Promise<CreateResult>;
};

export function TaskBoard({ initialTasks, createTask }: TaskBoardProps) {
  const [tasks, setTasks] = useState<Task[] | null>(initialTasks);

  function append(task: Task) {
    setTasks((current) => (current === null ? null : [...current, task]));
  }

  return (
    <>
      <TaskForm createTask={createTask} onCreated={append} />
      <TaskList tasks={tasks} />
    </>
  );
}
