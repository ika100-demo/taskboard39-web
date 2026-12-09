export interface Task {
  id: string;
  title: string;
  due_date: string | null;
}
export interface TaskInput {
  title: string;
  due_date: string | null;
}
export type FieldErrors = Partial<Record<"title" | "due_date", string>>;
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateResult =
  | { kind: "created"; task: Task }
  | { kind: "invalid"; fields: FieldErrors }
  | { kind: "failed" };

export const TASK_API_TIMEOUT_MS = 5000;
export const LOAD_FAILED = "Tasks could not be loaded";
export const SAVE_FAILED = "Task could not be saved";
export const NO_TASKS = "No tasks yet";
export const NO_DUE_DATE = "No due date";
export const TITLE_EMPTY = "Enter a title.";
export const TITLE_TOO_LONG = "Title must be 200 characters or fewer.";
export const TASK_ADDED = "Task added";
