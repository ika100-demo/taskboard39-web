"use server";

import { createTask } from "@/lib/tasks/api";
import type { CreateResult, TaskInput } from "@/lib/tasks/types";
import { validateTask } from "@/lib/tasks/validate";

export async function createTaskAction(input: TaskInput): Promise<CreateResult> {
  const errors = validateTask({ ...input });
  if (Object.keys(errors).length > 0) {
    return { kind: "invalid", fields: errors };
  }
  return createTask({ title: input.title, due_date: input.due_date || null });
}
