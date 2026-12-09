import { logger } from "@/lib/logger";
import {
  TASK_API_TIMEOUT_MS,
  type CreateResult,
  type FieldErrors,
  type ListResult,
  type Task,
  type TaskInput,
} from "./types";

function taskApiBase(): string | null {
  const url = process.env.TASK_API_URL;
  if (!url) return null;
  return url.endsWith("/") ? url.replace(/\/+$/, "") : url;
}

function isTask(value: unknown): value is Task {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.title === "string" &&
    (typeof v.due_date === "string" || v.due_date === null)
  );
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** Maps a GET /tasks response to a list result. `body` is the parsed JSON (undefined when not JSON). */
export function toListResult(status: number, body: unknown): ListResult {
  if (status === 200 && Array.isArray(body) && body.every(isTask)) {
    return { ok: true, tasks: body };
  }
  return { ok: false };
}

/** Maps a POST /tasks response to a create result. `body` is the parsed JSON (undefined when not JSON). */
export function toCreateResult(status: number, body: unknown): CreateResult {
  if (status === 201 && isTask(body)) {
    return { kind: "created", task: body };
  }
  if (status === 422 && typeof body === "object" && body !== null) {
    const detail = (body as { detail?: unknown }).detail;
    if (Array.isArray(detail)) {
      const fields: FieldErrors = {};
      for (const entry of detail) {
        if (typeof entry !== "object" || entry === null) continue;
        const { loc, msg } = entry as { loc?: unknown; msg?: unknown };
        const field: unknown = Array.isArray(loc) ? (loc as unknown[])[loc.length - 1] : loc;
        if ((field === "title" || field === "due_date") && typeof msg === "string") {
          if (fields[field] === undefined) fields[field] = msg;
        }
      }
      if (Object.keys(fields).length > 0) return { kind: "invalid", fields };
    }
  }
  return { kind: "failed" };
}

function errorName(err: unknown): string {
  return err instanceof Error ? err.name : "UnknownError";
}

export async function listTasks(): Promise<ListResult> {
  const base = taskApiBase();
  if (base === null) {
    logger.warn("task api list failed", { error: "TASK_API_URL is not set" });
    return { ok: false };
  }
  try {
    const res = await fetch(`${base}/tasks`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(TASK_API_TIMEOUT_MS),
    });
    const result = toListResult(res.status, parseJson(await res.text()));
    if (!result.ok) logger.warn("task api list failed", { status: res.status });
    return result;
  } catch (err) {
    logger.warn("task api list failed", { error: errorName(err) });
    return { ok: false };
  }
}

export async function createTask(input: TaskInput): Promise<CreateResult> {
  const base = taskApiBase();
  if (base === null) {
    logger.warn("task api create failed", { error: "TASK_API_URL is not set" });
    return { kind: "failed" };
  }
  try {
    const res = await fetch(`${base}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ title: input.title, due_date: input.due_date }),
      cache: "no-store",
      signal: AbortSignal.timeout(TASK_API_TIMEOUT_MS),
    });
    const result = toCreateResult(res.status, parseJson(await res.text()));
    if (result.kind === "failed") logger.warn("task api create failed", { status: res.status });
    return result;
  } catch (err) {
    logger.warn("task api create failed", { error: errorName(err) });
    return { kind: "failed" };
  }
}
