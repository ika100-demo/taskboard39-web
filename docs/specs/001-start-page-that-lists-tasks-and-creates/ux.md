---
spec_id: 001-start-page-that-lists-tasks-and-creates
spec_hash: 55a3a36600f0
---

# UX — 001 Start page that lists tasks and creates a task through the Task API

The spec has no stories, so the flows below are grouped by user goal and name the criteria they serve. The design has one screen: the start page `/`. It replaces the template's hero, feature grid and "Get started" content. `RootLayout`, `SiteHeader` (brand plus Health, Ready and Metrics nav), `SiteFooter`, the skip link and the design tokens and classes in `app/globals.css` stay as they are.

## Flows

### F1 — See my tasks

1. The user opens `/` (or clicks the brand link in `SiteHeader`). The server loads the tasks before it sends the page. (AC-001.1, AC-001.2, AC-001.6)
2. If tasks exist, the "Tasks" section lists one entry per task in the order the API returns them (oldest first). Each entry shows the title and either the due date as `YYYY-MM-DD` or "No due date". (AC-001.1)
3. If no task exists, the "Tasks" section shows "No tasks yet". (AC-001.2)
4. If the API cannot be reached, takes longer than 5 s or answers with anything but 200 and a JSON array, the "Tasks" section shows "Tasks could not be loaded" in place of the list. The form stays visible. Loading the page again tries again. (AC-001.6)

### F2 — Add a task

1. On `/` the user types a title in "Title" and can pick a date in "Due date (optional)". (AC-001.3)
2. The user presses "Add task" (or Enter in a field). (AC-001.3)
3. The browser checks the title, trimmed, before anything is sent. If it is empty, only whitespace or longer than 200 characters, an error appears under "Title", both values stay in the form, nothing is sent and focus moves to "Title". (AC-001.4)
4. If the title is valid, the button shows "Adding…" and is disabled until the answer arrives, so the task cannot be sent twice. The server sends `POST /tasks` with the title as typed and `due_date` set to the picked date, or `null` when the date field is empty. (AC-001.3)
5. On 201 the new task appears at the end of the list without a reload, showing the trimmed title the API returned. It also replaces "No tasks yet" if that was showing. Both fields are emptied, focus returns to "Title" and a polite status message says "Task added". (AC-001.3)
6. On 422 every detail entry whose `loc` ends in `title` or `due_date` shows its `msg` under that field. The values stay, and focus moves to the first field that has an error. (AC-001.5)
7. On any other answer (503, another status, a body that is not JSON, a 422 entry that names neither field such as `loc: ["body"]`), on a timeout after 5 s or on a refused connection, the form shows "Task could not be saved" above the button. The values stay and focus moves to that message. The request is never retried automatically. (AC-001.7)
8. When the list showed "Tasks could not be loaded" (F1 step 4), the user can still submit. A failed save goes to step 7. (AC-001.7)

## Screens

### S1 — Start page

- **Route:** `/` (`app/page.tsx`, a Server Component; the form is a small client component submitting through a server action or route handler, never calling the API from the browser)
- **Purpose:** list all tasks and add a new one.
- **Criteria:** AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7
- **Reuses:** `RootLayout`, `SiteHeader`, `SiteFooter`, the skip link (`#main-content`), and the classes `.section`, `.section-head`, `.section-title`, `.section-sub`, `.card`, `.btn`, `.btn-primary`, `.lead` and `.state`. New classes need only small additions in `globals.css`: a form field (label, input, error text) and a task list row.
- **Elements, in reading order:**
  1. `<main id="main-content">`
  2. `h1` "Tasks". This is the page title; set `metadata.title` to "Tasks".
  3. **Add-task form**: a `.card` section with the heading `h2` "Add a task".
     - Label "Title", a text input (`name="title"`, no `maxLength`, so that an over-long title reaches the error), and the error text under it when there is one.
     - Label "Due date (optional)", a native `type="date"` input (`name="due_date"`), and the error text under it when there is one.
     - The form message area (status or alert, see Accessibility), empty by default.
     - Button `.btn .btn-primary` "Add task" (`type="submit"`).
  4. **Task list section** with the heading `h2` "Your tasks", followed by one of:
     - an ordered list `<ol>` with one `<li>` per task: the title as the main text and, under or beside it in muted text, the due date as `YYYY-MM-DD` inside `<time dateTime="YYYY-MM-DD">`, or "No due date";
     - the text "No tasks yet";
     - the text "Tasks could not be loaded".

```
+------------------------------------------------------------+
| [T] taskboard39-web                 Health  Ready  Metrics |
+------------------------------------------------------------+
|  Tasks                                              (h1)   |
|                                                            |
|  +------------------------------------------------------+  |
|  | Add a task                                     (h2)  |  |
|  | Title                                                |  |
|  | [______________________________________________]     |  |
|  | ! Enter a title.                (only on error)      |  |
|  | Due date (optional)                                  |  |
|  | [ yyyy-mm-dd ]                                       |  |
|  | ! Task could not be saved       (only on error)      |  |
|  | [ Add task ]                                         |  |
|  +------------------------------------------------------+  |
|                                                            |
|  Your tasks                                         (h2)   |
|  +------------------------------------------------------+  |
|  | Buy milk                                             |  |
|  |   2027-01-15                                         |  |
|  |------------------------------------------------------|  |
|  | Water plants                                         |  |
|  |   No due date                                        |  |
|  +------------------------------------------------------+  |
+------------------------------------------------------------+
| footer                                                     |
+------------------------------------------------------------+
```

On narrow screens everything stacks in one column. That is already the layout, so no breakpoint is needed beyond what `.container` gives.

## States

### S1 — Task list section

| State | What the user sees |
|---|---|
| Loading | The page renders on the server, so there is no in-page spinner. While the server waits (5 s at most) an `app/loading.tsx` shows the `h1` "Tasks" and the text "Loading tasks…". |
| Empty | "No tasks yet" (AC-001.2) |
| Error | "Tasks could not be loaded" in place of the list, with a warning icon (`aria-hidden`) before the text. The form above stays usable. (AC-001.6) |
| Success | The ordered list of tasks: title, then `YYYY-MM-DD` or "No due date" (AC-001.1). After a successful add, the new task is the last row. |

### S1 — Add-task form

| State | What the user sees |
|---|---|
| Empty (initial / after success) | Both fields empty, the button reads "Add task" and there is no message. |
| Submitting | The button reads "Adding…", is disabled and has `aria-disabled="true"`. The fields keep their values. |
| Title invalid, checked in the browser (AC-001.4) | Under "Title": "Enter a title." when the trimmed title is empty, or "Title must be 200 characters or fewer." when it is longer. Values stay and nothing is sent. |
| API 422 (AC-001.5) | The API's `msg` under "Title" and/or under "Due date (optional)", word for word. Values stay. |
| Save failed (AC-001.7) | "Task could not be saved" in the form message area above the button. Values stay. |
| Success (AC-001.3) | Fields emptied, the task appended to the list and a visually hidden status "Task added". |

Field errors clear on the next submit; they are not cleared while the user types. That avoids messages flashing in and out.

## Accessibility

- **Headings:** one `h1` "Tasks", then `h2` "Add a task" and `h2` "Your tasks". Do not skip levels.
- **Landmarks:** the layout keeps its header, nav "Primary" and footer, and the page renders `<main id="main-content">` so the skip link lands on it. Each section is labelled by its heading with `aria-labelledby`.
- **Keyboard order:** skip link → brand → Health → Ready → Metrics → Title → Due date → Add task → (task list rows are text, not focusable) → footer links. Enter in either field submits the form.
- **Labels:** each input has a visible `<label for>`: "Title" and "Due date (optional)". The button text is "Add task". Do not use a placeholder in place of a label.
- **Errors tied to fields:** an invalid field gets `aria-invalid="true"` and `aria-describedby` pointing at its error text id. The form uses `noValidate`, so the app's own messages appear instead of browser bubbles. Do not put `required` or `maxLength` on Title.
- **Focus after each action:**
  - When the browser check fails (AC-001.4), focus moves to "Title".
  - On a 422 (AC-001.5), focus moves to the first field with an error, Title before Due date.
  - When the save fails (AC-001.7), focus moves to the "Task could not be saved" message, which gets `tabIndex={-1}` and `role="alert"`.
  - On success (AC-001.3), focus returns to "Title" so the next task can be typed right away, and `role="status"` (`aria-live="polite"`) announces "Task added".
  - While submitting, focus stays on the button.
- **Live regions:** the form message area is always in the DOM: `role="status"` for "Task added" and `role="alert"` for "Task could not be saved". Field errors are announced through focus and `aria-describedby`, so they need no live region of their own. "Tasks could not be loaded" is static content in the page when it arrives; it is not a live alert.
- **Not colour alone:** every error is text. Field errors start with an icon (`aria-hidden`) and the field gets a thicker border as well as a colour change. "Tasks could not be loaded" and "No tasks yet" are full sentences. Due dates are text, never only a colour or badge.
- **Lists:** tasks are an `<ol>` because order is meaningful (oldest first). Dates use `<time dateTime>`.
- **Motion:** add no animation beyond what `globals.css` already turns off under `prefers-reduced-motion`.
