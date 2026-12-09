---
spec_id: 001-start-page-that-lists-tasks-and-creates
shape: web-nextjs
spec_hash: 55a3a36600f0
summary: Start page that loads tasks server-side from the Task API and adds a task through a server action
tasks:
  - id: t1
    title: Task API client, shared title validation and the createTask server action
    files: [lib/tasks/types.ts, lib/tasks/validate.ts, lib/tasks/api.ts, app/actions.ts, tests/tasks-api.test.ts, tests/tasks-validate.test.ts, tests/actions.test.ts, docs/env-vars.md]
    covers: [AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7]
    parallel_safe: true
    depends_on: []
    done: true
  - id: t2
    title: TaskList component with list, empty and load-failed states
    files: [app/_components/task-list.tsx, app/_components/icons.tsx, tests/task-list.test.tsx]
    covers: [AC-001.1, AC-001.2, AC-001.6]
    parallel_safe: true
    depends_on: [t1]
    done: true
  - id: t3
    title: TaskForm client component with browser check, field and form messages
    files: [app/_components/task-form.tsx, tests/task-form.test.tsx]
    covers: [AC-001.3, AC-001.4, AC-001.5, AC-001.7]
    parallel_safe: true
    depends_on: [t1]
    done: true
  - id: t4
    title: Start page, TaskBoard, loading state, styles and contract adapter
    files: [app/page.tsx, app/loading.tsx, app/_components/task-board.tsx, app/_components/icons.tsx, app/_components/feature-card.tsx, app/globals.css, tests/page.test.tsx, tests/contract/adapter.ts, e2e/home.spec.ts, e2e/smoke.spec.ts]
    covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7]
    parallel_safe: false
    depends_on: [t2, t3]
    done: true
---

# Plan — 001 Start page that lists tasks and creates a task through the Task API

Levels: t1 → t2, t3 (parallel) → t4. The binding contract (types, messages, DOM ids, test seam) is in [design.md](design.md); the screen and states in [ux.md](ux.md). No new packages; no gitops change (`TASK_API_URL` is wired by the system plan).

## t1 — Task API client, shared title validation and the createTask server action

**Files:** lib/tasks/types.ts, lib/tasks/validate.ts, lib/tasks/api.ts, app/actions.ts, tests/tasks-api.test.ts, tests/tasks-validate.test.ts, tests/actions.test.ts, docs/env-vars.md
**Covers:** AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7
**Goal:** everything that talks to the Task API or decides what a response means, without UI, so the components only render results.

**Implementation notes:**
- `types.ts`: the types and message constants exactly as in design.md "Types".
- `validate.ts`: `validateTask(body)` per design.md; counts characters of `title.trim()`; returns `{}` when valid.
- `api.ts`: `taskApiBase()` reads `process.env.TASK_API_URL` at call time, strips a trailing `/`, returns `null` when unset or empty.
- `listTasks()` / `createTask(input)` use global `fetch` with `cache: "no-store"` and `AbortSignal.timeout(TASK_API_TIMEOUT_MS)`; wrap in try/catch, never throw, never retry.
- Pure, exported mappers `toListResult(status, body)` and `toCreateResult(status, body)`; parse the body with `res.text()` + guarded `JSON.parse` so a non-JSON body maps to failure. A `isTask` guard checks `id: string`, `title: string`, `due_date: string | null`.
- 422 mapping: `loc` string or array (last element), fields `title` / `due_date` only, first entry per field wins, none → `failed`.
- Log failures with `logger.warn` (`@/lib/logger`): `"task api list failed"` / `"task api create failed"` with `status` or `error` name; never log the title.
- `app/actions.ts`: `"use server"`; `createTaskAction(input)` returns `{kind: "invalid"}` from `validateTask` without fetching, else `createTask` with `due_date: input.due_date || null`.
- Unit tests stub `fetch` (`vi.stubGlobal`) and cover: 200 list, `[]`, non-200, non-array, malformed entry, non-JSON, rejected fetch, unset URL; 201, 422 with array and string `loc`, 422 with `loc: ["body"]`, 503, timeout; the exact POST body and URL; the action skipping fetch on an invalid title.
- `docs/env-vars.md`: new "Task API" section with `TASK_API_URL` (no default, server-side only, e.g. `http://taskboard39-api`, set by the system's gitops repo).

**Done when:** the unit tests above pass and `devbox run quality` is clean; acceptance tests that call `listTasks`, `createTask`, `validateTask` or `createTaskAction` directly pass.

## t2 — TaskList component with list, empty and load-failed states

**Files:** app/_components/task-list.tsx, app/_components/icons.tsx, tests/task-list.test.tsx
**Covers:** AC-001.1, AC-001.2, AC-001.6
**Goal:** the "Your tasks" section as a presentational component that renders any of the three list states.

**Implementation notes:**
- `TaskList({ tasks })` without `"use client"`: `section` labelled by `h2` "Your tasks" (`aria-labelledby`).
- `tasks === null` → `<p className="state">` with `WarningIcon` (`aria-hidden`) and `LOAD_FAILED`.
- `tasks.length === 0` → `<p>` `NO_TASKS`.
- Otherwise `<ol className="task-list">`, one `<li className="task-row">` per task in the given order: title, then `<time dateTime={due_date}>{due_date}</time>` or `NO_DUE_DATE` in muted text (`task-due`).
- `icons.tsx`: add `WarningIcon` next to the existing icons; do not remove the template icons yet (the template page still imports them until t4).
- `tests/task-list.test.tsx`: the three states, order, `<time dateTime>`.

**Done when:** `tests/task-list.test.tsx` passes and `devbox run quality` is clean.

## t3 — TaskForm client component with browser check, field and form messages

**Files:** app/_components/task-form.tsx, tests/task-form.test.tsx
**Covers:** AC-001.3, AC-001.4, AC-001.5, AC-001.7
**Goal:** the "Add a task" form as a client component that takes the create function as a prop, so it is testable with a fake and wired to the server action in t4.

**Implementation notes:**
- `"use client"`; props `{ createTask, onCreated }` per design.md; `.card` section labelled by `h2` "Add a task"; `<form noValidate onSubmit>` with `preventDefault`.
- Controlled inputs `id="title"`/`name="title"` (no `required`, no `maxLength`) and `id="due_date"`/`name="due_date"` `type="date"`, visible `<label htmlFor>` "Title" and "Due date (optional)".
- On submit: clear field errors and form message; run `validateTask({ title, due_date })`; on error show it at `#title-error`, focus Title, do not call `createTask` (AC-001.4).
- Else set pending ("Adding…", `disabled`, `aria-disabled="true"`), call `createTask({ title, due_date: due_date || null })` once (no retry).
- `created` → `onCreated(task)`, empty both fields, focus Title, `#form-message` `role="status"` "Task added" (visually hidden class).
- `invalid` → messages at `#title-error` / `#due_date-error` with `aria-invalid` and `aria-describedby`; focus first errored field (AC-001.5).
- `failed`, or `createTask` rejecting → `#form-message` `role="alert"` `tabIndex={-1}` "Task could not be saved", focused (AC-001.7). Values stay in every non-created outcome.
- `#form-message` is always rendered. Use refs for focus; Testing Library tests with a fake `createTask` cover each outcome and the pending state.

**Done when:** `tests/task-form.test.tsx` passes and `devbox run quality` is clean.

## t4 — Start page, TaskBoard, loading state, styles and contract adapter

**Files:** app/page.tsx, app/loading.tsx, app/_components/task-board.tsx, app/_components/icons.tsx, app/_components/feature-card.tsx, app/globals.css, tests/page.test.tsx, tests/contract/adapter.ts, e2e/home.spec.ts, e2e/smoke.spec.ts
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7
**Goal:** replace the template start page with the task page and wire list, form and server action together end to end.

**Implementation notes:**
- `task-board.tsx`: `"use client"`; `useState(initialTasks)`; renders `<TaskForm createTask={createTask} onCreated={append}>` then `<TaskList tasks={tasks}>`; `append` adds to the end, leaves `null` as `null` (design.md Decisions).
- `page.tsx`: `dynamic = "force-dynamic"`, `metadata.title = "Tasks"`, async `HomePage` → `listTasks()`, `<main id="main-content">`, `h1` "Tasks", `<TaskBoard initialTasks={r.ok ? r.tasks : null} createTask={createTaskAction}>`. Remove all template content.
- `loading.tsx`: `<main id="main-content">` with `h1` "Tasks" and "Loading tasks…".
- Delete `feature-card.tsx`; remove the template-only icons from `icons.tsx` (keep `WarningIcon`), so no uncovered dead code lowers the 80% coverage gate.
- `globals.css`: classes `.field`, `.field-label`, `.field-input` (thicker border when `[aria-invalid="true"]`), `.field-error`, `.form-message`, `.visually-hidden` (if not present), `.task-list`, `.task-row`, `.task-due`; reuse existing tokens; no new animation.
- `tests/page.test.tsx`: rewrite for the new page (`render(await HomePage())` with stubbed `fetch` and `TASK_API_URL`): main landmark id, single h1 "Tasks", h2 order "Add a task", "Your tasks".
- `tests/contract/adapter.ts`: `base` → `{ title: "Water plants", due_date: null }`; `validate` → `validateTask(body)`; `showResponse` stubs `fetch` with the given status/body, sets `TASK_API_URL`, renders `<TaskBoard initialTasks={[]} createTask={createTaskAction}>`, types a valid title, submits, waits, returns `{ fields: {title?, due_date?} from #title-error/#due_date-error text, form: #form-message text when role="alert" }`; clean up between calls.
- `e2e/home.spec.ts`: update to h1 "Tasks" and the new landmarks; drop the "Check health" link test (the template link is gone); keep 404 and phone-width checks.
- `e2e/smoke.spec.ts`: keep the root-page check; add read-only `@smoke` "the start page shows the task list" (h2 "Your tasks" visible, "Tasks could not be loaded" absent) and `@smoke @writes` "a task can be added" that adds `smoke-<uuid>` and sees it in the list.

**Done when:** all acceptance tests of AC-001.1 to AC-001.7 pass, `tests/contract.test.ts` passes every case, and `devbox run ci` is green (coverage ≥ 80%).
