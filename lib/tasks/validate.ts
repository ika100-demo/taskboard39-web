import { TITLE_EMPTY, TITLE_TOO_LONG, type FieldErrors } from "./types";

/** Title rules shared by the browser check and the server action. */
export function validateTask(body: Record<string, unknown>): FieldErrors {
  const title = body.title;
  if (typeof title !== "string" || title.trim().length === 0) {
    return { title: TITLE_EMPTY };
  }
  if (title.trim().length > 200) {
    return { title: TITLE_TOO_LONG };
  }
  return {};
}
