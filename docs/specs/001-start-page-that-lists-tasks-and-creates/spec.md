---
spec_id: 001-start-page-that-lists-tasks-and-creates
title: Start page that lists tasks and creates a task through the Task API
status: done
priority: P1
shape: web-nextjs
parent: ika100-demo/taskboard39-gitops:001-persistent-tasks-in-postgres-with-web-ui
---

# 001 — Start page that lists tasks and creates a task through the Task API

## Problem

The taskboard39 Task API can create and list tasks, but keeps them in the memory of one process: every restart or redeploy (which happens on each merge to main in dev) loses all tasks, and two running instances would each show different lists. The website is still the bare template, so people can only reach tasks by calling the API directly. Until tasks survive a deploy and can be used from a browser, the taskboard is not usable by anyone who is not a developer.

## System context

Slice of the system plan `001-persistent-tasks-in-postgres-with-web-ui` in `ika100-demo/taskboard39-gitops` for `taskboard39-web` (web-nextjs). The system criteria and the contract below are binding: every criterion of this spec implements one of them and names it: `(system AC-<NNN>.<n>)`.

### System criteria

- **AC-001.4** Given tasks exist, when a user opens the website's start page `/`, then it shows one entry per task in creation order (oldest first), each with its title and its due date as `YYYY-MM-DD` or the text "No due date"; given no task exists, the page shows the text "No tasks yet".
- **AC-001.5** Given the start page, when the user enters the title "Water plants" and the due date 2027-03-01 in the create form and submits it, then the new task appears in the list without a manual reload, the form is emptied, and `GET /tasks` on the API returns the task with the same title and due date.
- **AC-001.6** Given the start page, when the user submits the create form with a title that is empty, only whitespace or longer than 200 characters, then an error message is shown next to the title field, the entered values stay in the form, and no task is created.
- **AC-001.7** Given the Task API is unreachable or answers with an error, when a user opens the start page, then the page shows the message "Tasks could not be loaded" instead of the list; when a user submits the create form in that state, the message "Task could not be saved" is shown and the entered values stay in the form.

### Contract

Provider: `taskboard39-api`. Consumer: `taskboard39-web` (server-side, base URL from `TASK_API_URL`, e.g.
`http://taskboard39-api`). JSON in and out, no authentication (A3, API spec 001 A8). The endpoints are those of
taskboard39-api spec 001, unchanged; only `503` and the readiness behaviour are new.

### `POST /tasks`

Request body:

| Field | Type | Rule |
|---|---|---|
| `title` | string, required | JSON string only; trimmed; 1..200 characters after trimming; stored and returned trimmed |
| `due_date` | string or null, optional | `YYYY-MM-DD`, a real calendar date (`2027-02-30` rejected); past dates allowed; absent = `null` |

Other fields (such as `id`) are ignored.

Responses:

- `201` `{"id": "<non-empty string>", "title": "<trimmed>", "due_date": "YYYY-MM-DD" | null}`; the task is stored.
- `422` invalid input, FastAPI's standard body (see Errors); nothing is stored.
- `503` `{"detail": "Database unavailable"}` when the database cannot be reached; nothing is stored.

### `GET /tasks`

- `200` JSON array of `{"id", "title", "due_date"}`, every stored task exactly once, in creation order (oldest first),
  `[]` when none; no cap, no pagination (A7).
- `503` `{"detail": "Database unavailable"}` when the database cannot be reached.

### Probes

- `GET /health` → `200` while the process runs, independent of the database.
- `GET /ready` → `200 {"status": "ready"}` when a `SELECT 1` on the database succeeds within 2 s, else
  `503 {"status": "not ready"}`. Kubernetes then takes the pod out of the Service; it comes back by itself.

### Rules

```yaml
rules:
  - id: missing
    endpoint: POST /tasks
    field: title
    kind: required
    value: true
    provider: taskboard39-api
    consumers: [taskboard39-web]
  - id: string_too_short
    endpoint: POST /tasks
    field: title
    kind: min_length
    value: 1
    provider: taskboard39-api
    consumers: [taskboard39-web]
  - id: string_too_long
    endpoint: POST /tasks
    field: title
    kind: max_length
    value: 200
    provider: taskboard39-api
    consumers: [taskboard39-web]
```

The rule ids are the Pydantic error `type` values the API returns for each violation, so that the provider check can
match `detail[].type` against them.

Rules no tool checks:

- Lengths count characters after trimming leading and trailing whitespace: a title of only whitespace is too short
  (`string_too_short`) on both sides.
- `due_date`, when present and not null, is a string `YYYY-MM-DD` that is a real calendar date. The website's date
  input only produces such values or empty (sent as `null`), so it does no own date check; an API `422` naming
  `due_date` is shown at the due date field.
- The website sends `title` as typed (the API trims) and shows the trimmed title the API returns.

### Errors

```yaml
errors:
  status: 422
  body:
    list: detail
    field: loc
    rule: type
    message: msg
  unlisted:
    message: "Task could not be saved"
```

The `422` body is `{"detail": [{"type": "...", "loc": ["body", "<field>"], "msg": "...", "input": ...}]}`. `loc` is a
path; the field is its last element. The website treats an entry as naming a field when `loc` equals the field name or
is a path ending in it, and shows that entry's `msg` next to the field (title or due date), keeping the entered values.
An entry with `loc: ["body"]` (a body that is not an object) counts as unlisted.

Any other response to `POST /tasks` (`503`, any other status, a body that is not JSON, a timeout or a refused
connection) is unlisted: the website shows "Task could not be saved" at the form and keeps the entered values. Any
response to `GET /tasks` other than `200` with a JSON array, a timeout or a refused connection makes the start page
show "Tasks could not be loaded" instead of the list (AC-001.7).

### Timeouts

- Website → `GET /tasks`: 5 s total. On timeout or refused connection the page shows "Tasks could not be loaded";
  no retry within the request; the next page load tries again.
- Website → `POST /tasks`: 5 s total. On timeout or refused connection the form shows "Task could not be saved" and
  keeps its values; never retried automatically (a retry could create the task twice).
- API → Postgres: connect timeout 3 s, statement timeout 3 s, so that `GET /tasks` and `POST /tasks` answer `503`
  within 5 s when the database is down or slow. The connection pool discards broken connections and opens new ones on
  the next request, so the API recovers without a restart (AC-001.3). At startup an unreachable database does not stop
  the process: it starts, `/ready` answers `503`, and the schema is created on the first successful connection.
- API `/ready` → Postgres: 2 s.

### Contract rules

Copy: `contract/001-persistent-tasks-in-postgres-with-web-ui.json`, from plan `001-persistent-tasks-in-postgres-with-web-ui` at `ika100-demo/taskboard39-gitops@c4ae245`. The repo's contract check reads it.

| Rule | Endpoint | Field | Kind | Value | Status | Role |
|---|---|---|---|---|---|---|
| missing | POST /tasks | title | required | True | 422 | consumer |
| string_too_long | POST /tasks | title | max_length | 200 | 422 | consumer |
| string_too_short | POST /tasks | title | min_length | 1 | 422 | consumer |

Errors: status 422; body `detail[]` of objects with `loc`, `type`, `msg`; responses the contract does not list: show "Task could not be saved".

### Provided by the system

The gitops part of this plan wires these for this repo; rely on them, do not ask for them again:

- env `TASK_API_URL=http://taskboard39-api`

### Notes for this repo

The browser never calls the API directly: the page loads tasks server-side and the form submits through a server
action or route handler that calls TASK_API_URL (cluster-internal). Document TASK_API_URL in docs/env-vars.md.

## Stories

<!-- As a <persona>, I want <goal>, so that <benefit>. -->

## Acceptance criteria

- **AC-001.1** Given the Task API's GET /tasks answers 200 with tasks, when a user opens /, then the page shows one entry per task in the order of the response (oldest first), each with its title and its due_date as YYYY-MM-DD or the text "No due date" when due_date is null (system AC-001.4)
- **AC-001.2** Given the Task API's GET /tasks answers 200 with [], when a user opens /, then the page shows the text "No tasks yet" (system AC-001.4)
- **AC-001.3** Given the start page, when the user enters the title "Water plants" and the due date 2027-03-01 and submits the form, then POST /tasks is sent to TASK_API_URL with {"title": "Water plants", "due_date": "2027-03-01"}, and on 201 the task appears in the list without a manual reload and both fields are emptied; an empty due date field sends due_date null (system AC-001.5)
- **AC-001.4** Given the start page, when the user submits a title that is empty, only whitespace or longer than 200 characters after trimming, then an error message is shown next to the title field, the entered values stay in the form and no POST /tasks is sent (system AC-001.6)
- **AC-001.5** Given the Task API answers POST /tasks with 422 and a detail entry whose loc ends in "title" (or "due_date"), when the form is submitted, then that entry's msg is shown next to that field and the entered values stay in the form (system AC-001.6)
- **AC-001.6** Given the Task API is unreachable, slower than 5 seconds or answers GET /tasks with anything but 200 and a JSON array, when a user opens /, then the page shows "Tasks could not be loaded" instead of the list (system AC-001.7)
- **AC-001.7** Given the Task API is unreachable, slower than 5 seconds or answers POST /tasks with a response the contract does not list (such as 503), when the user submits the form, then the message "Task could not be saved" is shown and the entered values stay in the form (system AC-001.7)

## Non-goals

## Assumptions

<!-- Spec 149: decisions taken by default, approved with the spec. One bullet each: - **A1** <the decision> (other option: <…>; affects AC-…). A revised one is struck through (~~…~~), never deleted. -->

## Open questions

<!-- Only what may not be decided by default (spec 149): security or access, money, destroying or migrating data, or a request too ambiguous to build. Approval is refused while any is open. Strike answered ones (~~…~~) and fold the answer into the criteria. -->

<!-- Priority levels (spec 196) for the product-manager's PRIORITY line: P0 an outage, data loss, a security problem, or something that blocks all other work; P1 a normal bug or feature; the fallback when nothing signals urgency; P2 cosmetic, a convenience, or something with an easy workaround. A reason is "P<n>: <phrase>", one of: P0: outage, data loss, security problem, blocks all other work; P1: normal bug or feature; P2: cosmetic, convenience, easy workaround. -->

## Changelog

- 2026-12-09 created from the system plan, with its criteria (spec 147)
- 2026-12-09 approved
- 2026-12-09 building
- 2026-12-09 done
