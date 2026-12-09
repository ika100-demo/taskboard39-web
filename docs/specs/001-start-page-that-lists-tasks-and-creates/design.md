# Design — 001 Start page that lists tasks and creates a task through the Task API

## Decisions

- The browser never calls the Task API (system note). The start page is an async Server Component that loads the tasks with `listTasks()`; the form calls the **server action** `createTaskAction` directly as a function with a plain object (no FormData, no route handler), so there is no new public HTTP endpoint in this repo to secure or document.
- All Task API access lives in one module, `lib/tasks/api.ts`, built on the global `fetch` with `AbortSignal.timeout(5000)` and `cache: "no-store"`. No HTTP client dependency is added. The response mapping (which response means what) is pure and lives in the same module, so it is unit-tested without a server.
- After a 201 the new task is **appended on the client** (`TaskBoard` holds the list in state, seeded from the server). Not `router.refresh()`/`revalidatePath`: that would cost a second `GET /tasks`, could turn a successful save into "Tasks could not be loaded", and cannot be observed in a jsdom test (AC-001.3).
- The title check runs twice with the same function `validateTask`: in the browser before the action is called (AC-001.4: no request), and again in the server action, which then returns the field error without calling the API. The server never trusts the client.
- `/` is rendered per request (`export const dynamic = "force-dynamic"`), so `next build` never calls the Task API and every page load tries again (AC-001.6).
- `TASK_API_URL` is read at call time, never at module load. Unset or empty counts as "API unreachable": the page shows "Tasks could not be loaded", a save shows "Task could not be saved", and one `warn` log line names the missing variable.
- `/api/ready` stays independent of the Task API: a web pod that cannot reach the API still serves the page with its error message (AC-001.6); taking it out of the Service would show users a gateway error instead.
- A `200` whose array contains an entry that is not `{id: string, title: string, due_date: string|null}` counts as "not a JSON array of tasks" and shows "Tasks could not be loaded": rendering half a list would hide the fault.
- When the list showed "Tasks could not be loaded" and a save then succeeds, the list keeps showing that message (the full list is unknown); the form still clears and announces "Task added".
- No ADR: the server-side access pattern is dictated by the system plan for this feature and introduces no technology.

## Modules

| Module | Responsibility | New / changed |
|---|---|---|
| `lib/tasks/types.ts` | `Task`, `TaskInput`, `FieldErrors`, `ListResult`, `CreateResult`, the user-facing message constants | new |
| `lib/tasks/validate.ts` | `validateTask(body)`: the title rules shared by browser and server | new |
| `lib/tasks/api.ts` | `listTasks()`, `createTask(input)`, pure mappers `toListResult`, `toCreateResult` | new |
| `app/actions.ts` | `"use server"`; `createTaskAction(input)` = validate, then `createTask` | new |
| `app/_components/task-list.tsx` | presentational list / empty / error states (AC-001.1, .2, .6) | new |
| `app/_components/task-form.tsx` | `"use client"`; controlled form, browser check, submitting state, field and form messages, focus (AC-001.3–.5, .7) | new |
| `app/_components/task-board.tsx` | `"use client"`; holds the task list state, renders form then list, appends on success | new |
| `app/page.tsx` | async Server Component: `listTasks()` then `<TaskBoard>` | changed (template content removed) |
| `app/loading.tsx` | h1 "Tasks" + "Loading tasks…" | new |
| `app/_components/icons.tsx` | adds `WarningIcon`; template-only icons removed with the template page | changed |
| `app/_components/feature-card.tsx` | template only | deleted |
| `app/globals.css` | form field, field error, task row classes | changed |
| `tests/contract/adapter.ts` | wires the contract check to `validateTask` and `TaskBoard` | changed |
| `docs/env-vars.md` | documents `TASK_API_URL` | changed |

## Contract

### Environment

| Variable | Default | Meaning |
|---|---|---|
| `TASK_API_URL` | unset | Base URL of taskboard39-api, server-side only (e.g. `http://taskboard39-api`). A trailing `/` is ignored. Never `NEXT_PUBLIC_`. |

### Types (`lib/tasks/types.ts`)

```ts
export interface Task { id: string; title: string; due_date: string | null }   // due_date "YYYY-MM-DD"
export interface TaskInput { title: string; due_date: string | null }
export type FieldErrors = Partial<Record<"title" | "due_date", string>>;
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateResult =
  | { kind: "created"; task: Task }
  | { kind: "invalid"; fields: FieldErrors }      // at least one key
  | { kind: "failed" };                           // shown as SAVE_FAILED

export const TASK_API_TIMEOUT_MS = 5000;
export const LOAD_FAILED = "Tasks could not be loaded";
export const SAVE_FAILED = "Task could not be saved";
export const NO_TASKS = "No tasks yet";
export const NO_DUE_DATE = "No due date";
export const TITLE_EMPTY = "Enter a title.";
export const TITLE_TOO_LONG = "Title must be 200 characters or fewer.";
export const TASK_ADDED = "Task added";
```

### Validation (`lib/tasks/validate.ts`)

`validateTask(body: Record<string, unknown>): FieldErrors`

- `title` absent, not a string, or `title.trim().length === 0` → `{ title: TITLE_EMPTY }` (rules `missing`, `string_too_short`).
- `title.trim().length > 200` → `{ title: TITLE_TOO_LONG }` (rule `string_too_long`).
- otherwise `{}`. `due_date` is not checked (the native date input only yields `YYYY-MM-DD` or empty).

### Task API client (`lib/tasks/api.ts`)

`listTasks(): Promise<ListResult>`

- `GET ${TASK_API_URL}/tasks`, `Accept: application/json`, `cache: "no-store"`, `signal: AbortSignal.timeout(TASK_API_TIMEOUT_MS)`.
- `{ok: true, tasks}` only for status `200` with a JSON array whose every entry is a `Task`; the order is kept as received (AC-001.1, AC-001.2).
- Everything else → `{ok: false}`: other status, non-JSON body, non-array, malformed entry, `TASK_API_URL` unset, abort/timeout, refused connection (AC-001.6). Never throws. Logs one `warn` line `"task api list failed"` with `{status}` or `{error}`.

`createTask(input: TaskInput): Promise<CreateResult>`

- `POST ${TASK_API_URL}/tasks`, `Content-Type: application/json`, body exactly `{"title": <as typed>, "due_date": <"YYYY-MM-DD"|null>}` (AC-001.3), `cache: "no-store"`, 5 s timeout, never retried.
- `201` with a `Task` body → `{kind: "created", task}` (the trimmed title the API returned).
- `422` with `{detail: [...]}`: for each entry, the field is `loc` itself when `loc` is a string, else the last element of the `loc` array; entries whose field is `title` or `due_date` set `fields[field] = msg` (first entry per field wins). At least one such field → `{kind: "invalid", fields}` (AC-001.5); none (e.g. `loc: ["body"]`) → `{kind: "failed"}`. The contract check sends `loc` as a plain string, the API as an array; both must work.
- Everything else (503, other status, non-JSON, 201 with a malformed body, timeout, refused connection, `TASK_API_URL` unset) → `{kind: "failed"}` (AC-001.7). Never throws. Logs `warn` `"task api create failed"`.

### Server action (`app/actions.ts`)

```ts
"use server";
export async function createTaskAction(input: TaskInput): Promise<CreateResult>
// errors = validateTask(input); non-empty → { kind: "invalid", fields: errors } without any fetch
// else → createTask({ title: input.title, due_date: input.due_date || null })
```

### Components

```ts
// app/_components/task-list.tsx (no "use client"; usable from server and client)
export function TaskList(props: { tasks: Task[] | null }): JSX.Element   // null = load failed

// app/_components/task-form.tsx
"use client";
export function TaskForm(props: {
  createTask: (input: TaskInput) => Promise<CreateResult>;
  onCreated: (task: Task) => void;
}): JSX.Element

// app/_components/task-board.tsx
"use client";
export function TaskBoard(props: {
  initialTasks: Task[] | null;                                   // null = load failed
  createTask: (input: TaskInput) => Promise<CreateResult>;      // the page passes createTaskAction
}): JSX.Element
```

`app/page.tsx`: `export const dynamic = "force-dynamic"; export const metadata = { title: "Tasks" };` `export default async function HomePage()` → `const r = await listTasks(); return <main id="main-content"><h1>Tasks</h1><TaskBoard initialTasks={r.ok ? r.tasks : null} createTask={createTaskAction} /></main>`.

### DOM (what tests query; per ux.md)

| Element | Contract |
|---|---|
| page heading | `h1` "Tasks" |
| form section | `section[aria-labelledby]`, `h2` "Add a task", `form[noValidate]` |
| title input | `<input id="title" name="title" type="text">`, label "Title", no `required`/`maxLength`; on error `aria-invalid="true"`, `aria-describedby="title-error"` |
| title error | `<p id="title-error">` with the message text (icon `aria-hidden`) |
| due date input | `<input id="due_date" name="due_date" type="date">`, label "Due date (optional)"; on error `aria-invalid="true"`, `aria-describedby="due_date-error"` |
| due date error | `<p id="due_date-error">` |
| form message | always rendered, `id="form-message"`: `role="status"` with "Task added" (visually hidden) after success; `role="alert"`, `tabIndex={-1}` with "Task could not be saved" on failure; empty otherwise |
| submit | `<button type="submit" class="btn btn-primary">` "Add task"; while pending "Adding…", `disabled`, `aria-disabled="true"` |
| list section | `section[aria-labelledby]`, `h2` "Your tasks", then one of: `<ol>` with one `<li>` per task (title text, then `<time dateTime="YYYY-MM-DD">YYYY-MM-DD</time>` or "No due date"); `<p>` "No tasks yet"; `<p>` "Tasks could not be loaded" (icon `aria-hidden`) |

Form behaviour: inputs are controlled and keep their values on every outcome except `created`, which empties both and focuses Title. Field errors and the form message are cleared at the start of each submit, not while typing. Focus: browser check fails → Title; `invalid` → first field with an error (Title before Due date); `failed` → `#form-message`.

### Test seam

Acceptance tests drive the real modules with `vi.stubGlobal("fetch", ...)` and `process.env.TASK_API_URL` set (e.g. `http://task-api.test`): `render(await HomePage())` for AC-001.1/.2/.6; `render(<TaskBoard initialTasks={[]} createTask={createTaskAction} />)` (or `await HomePage()`) for AC-001.3/.4/.5/.7. A timeout is simulated by a `fetch` stub that rejects with a `TimeoutError`/`AbortError` (directly, or when its `signal` aborts under fake timers).

## Data

None in this repo; tasks live in taskboard39-api.
