import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTaskAction } from "@/app/actions";
import { TaskBoard } from "@/app/_components/task-board";
import HomePage from "@/app/page";

const API = "http://task-api.test";

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function stubFetch(handler: Handler) {
  const fn = vi.fn(async (input: unknown, init?: RequestInit) => handler(String(input), init));
  vi.stubGlobal("fetch", fn);
  return fn;
}

function posts(fn: ReturnType<typeof stubFetch>) {
  return fn.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");
}

function timeoutError(): Error {
  return new DOMException("The operation timed out.", "TimeoutError");
}

// AbortSignal.timeout runs on Node's own clock, which fake timers do not move: drive it from the fake clock.
function useFakeTimeoutSignals() {
  vi.spyOn(AbortSignal, "timeout").mockImplementation((ms: number) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(timeoutError()), ms);
    return controller.signal;
  });
}

beforeEach(() => {
  process.env.TASK_API_URL = API;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  delete process.env.TASK_API_URL;
});

async function renderPage() {
  render(await HomePage());
}

function titleInput() {
  return screen.getByLabelText("Title") as HTMLInputElement;
}
function dueInput() {
  return screen.getByLabelText("Due date (optional)") as HTMLInputElement;
}
function fill(title: string, due = "") {
  fireEvent.change(titleInput(), { target: { value: title } });
  fireEvent.change(dueInput(), { target: { value: due } });
}
function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Add task" }));
}

describe("start page list", () => {
  it("AC-001.1 shows one entry per task in response order with title and due date or No due date", async () => {
    const fn = stubFetch(() =>
      json([
        { id: "b", title: "Second made first", due_date: "2027-03-01" },
        { id: "a", title: "Undated", due_date: null },
        { id: "c", title: "Third", due_date: "2026-12-31" },
      ]),
    );
    await renderPage();

    expect(String(fn.mock.calls[0][0])).toBe(`${API}/tasks`);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Second made first");
    expect(items[0]).toHaveTextContent("2027-03-01");
    expect(items[0]).not.toHaveTextContent("No due date");
    expect(items[1]).toHaveTextContent("Undated");
    expect(items[1]).toHaveTextContent("No due date");
    expect(items[2]).toHaveTextContent("Third");
    expect(items[2]).toHaveTextContent("2026-12-31");
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(screen.queryByText("Tasks could not be loaded")).not.toBeInTheDocument();
  });

  it("AC-001.2 shows No tasks yet when the API answers an empty list", async () => {
    stubFetch(() => json([]));
    await renderPage();

    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });
});

describe("start page load failures", () => {
  const cases: Array<[string, Handler]> = [
    ["connection refused", () => Promise.reject(new TypeError("fetch failed"))],
    ["timeout", () => Promise.reject(timeoutError())],
    ["status 503", () => json({ detail: "Database unavailable" }, 503)],
    ["status 500", () => json([], 500)],
    ["200 with an object instead of an array", () => json({ tasks: [] })],
    ["200 with a body that is not JSON", () => new Response("<html>nope</html>", { status: 200 })],
    ["200 with a malformed entry", () => json([{ id: "a", title: "ok", due_date: null }, { nope: true }])],
  ];

  for (const [name, handler] of cases) {
    it(`AC-001.6 shows Tasks could not be loaded instead of the list on ${name}`, async () => {
      stubFetch(handler);
      await renderPage();

      expect(screen.getByText("Tasks could not be loaded")).toBeInTheDocument();
      expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
      expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    });
  }

  it("AC-001.6 shows Tasks could not be loaded when the API is slower than 5 seconds", async () => {
    vi.useFakeTimers();
    useFakeTimeoutSignals();
    const signals: Array<AbortSignal | null | undefined> = [];
    stubFetch(
      (_url, init) =>
        new Promise<Response>((resolve, reject) => {
          signals.push(init?.signal);
          // A slow API: it fails only when the app aborts the request, else it answers after 6000 ms.
          setTimeout(() => resolve(json([])), 6000);
          const signal = init?.signal;
          if (signal) signal.addEventListener("abort", () => reject(signal.reason ?? timeoutError()));
        }),
    );
    const pending = HomePage();
    for (let i = 0; i < 6; i++) await vi.advanceTimersByTimeAsync(1000);
    render(await pending);

    expect(signals).toHaveLength(1);
    expect(signals[0]).toBeDefined();
    expect(signals[0]).not.toBeNull();
    expect(screen.getByText("Tasks could not be loaded")).toBeInTheDocument();
  });

  it("AC-001.6 shows Tasks could not be loaded when TASK_API_URL is not set", async () => {
    delete process.env.TASK_API_URL;
    stubFetch(() => json([]));
    await renderPage();

    expect(screen.getByText("Tasks could not be loaded")).toBeInTheDocument();
  });
});

describe("create form", () => {
  function board(initial: Array<{ id: string; title: string; due_date: string | null }> | null = []) {
    render(<TaskBoard initialTasks={initial} createTask={createTaskAction} />);
  }

  it("AC-001.3 posts the title and due date, appends the task without reload and empties both fields", async () => {
    const fn = stubFetch((_url, init) =>
      init?.method === "POST"
        ? json({ id: "n1", title: "Water plants", due_date: "2027-03-01" }, 201)
        : json([]),
    );
    board([{ id: "old", title: "Existing", due_date: null }]);
    fill("Water plants", "2027-03-01");
    submit();

    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(2));
    const sent = posts(fn);
    expect(sent).toHaveLength(1);
    expect(String(sent[0][0])).toBe(`${API}/tasks`);
    expect(JSON.parse(String((sent[0][1] as RequestInit).body))).toEqual({
      title: "Water plants",
      due_date: "2027-03-01",
    });
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Existing");
    expect(items[1]).toHaveTextContent("Water plants");
    expect(items[1]).toHaveTextContent("2027-03-01");
    expect(titleInput().value).toBe("");
    expect(dueInput().value).toBe("");
  });

  it("AC-001.3 sends due_date null when the due date is empty", async () => {
    const fn = stubFetch((_url, init) =>
      init?.method === "POST" ? json({ id: "n2", title: "No date", due_date: null }, 201) : json([]),
    );
    board([]);
    fill("No date", "");
    submit();

    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1));
    expect(JSON.parse(String((posts(fn)[0][1] as RequestInit).body))).toEqual({
      title: "No date",
      due_date: null,
    });
    expect(screen.getByRole("listitem")).toHaveTextContent("No due date");
  });

  const invalidTitles: Array<[string, string]> = [
    ["empty", ""],
    ["whitespace only", "   \t "],
    ["longer than 200 characters", "x".repeat(201)],
    ["longer than 200 characters after surrounding whitespace is ignored", `  ${"y".repeat(201)}  `],
  ];

  for (const [name, value] of invalidTitles) {
    it(`AC-001.4 shows an error at the title, keeps the values and sends nothing for a title that is ${name}`, async () => {
      const fn = stubFetch(() => json([]));
      board([]);
      fill(value, "2027-03-01");
      submit();

      const error = await waitFor(() => {
        const input = titleInput();
        expect(input).toHaveAttribute("aria-invalid", "true");
        const id = input.getAttribute("aria-describedby");
        expect(id).toBeTruthy();
        const el = document.getElementById(String(id));
        expect(el).not.toBeNull();
        expect(el).toHaveTextContent(/\S/);
        return el as HTMLElement;
      });
      expect(error).toBeInTheDocument();
      expect(titleInput().value).toBe(value);
      expect(dueInput().value).toBe("2027-03-01");
      expect(posts(fn)).toHaveLength(0);
      expect(fn).not.toHaveBeenCalled();
    });
  }

  it("AC-001.4 accepts a title of exactly 200 characters after trimming", async () => {
    const title = "z".repeat(200);
    const fn = stubFetch((_url, init) =>
      init?.method === "POST" ? json({ id: "n3", title, due_date: null }, 201) : json([]),
    );
    board([]);
    fill(` ${title} `, "");
    submit();

    await waitFor(() => expect(posts(fn)).toHaveLength(1));
    expect(JSON.parse(String((posts(fn)[0][1] as RequestInit).body))).toEqual({
      title: ` ${title} `,
      due_date: null,
    });
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1));
    await waitFor(() => expect(titleInput()).not.toHaveAttribute("aria-invalid", "true"));
  });

  it("AC-001.5 shows the msg of a 422 entry whose loc ends in title next to the title and keeps values", async () => {
    stubFetch((_url, init) =>
      init?.method === "POST"
        ? json(
            {
              detail: [
                {
                  type: "string_too_short",
                  loc: ["body", "title"],
                  msg: "String should have at least 1 character",
                  input: "",
                },
              ],
            },
            422,
          )
        : json([]),
    );
    board([]);
    fill("Server says no", "2027-03-01");
    submit();

    await waitFor(() => expect(screen.getByText("String should have at least 1 character")).toBeInTheDocument());
    const input = titleInput();
    expect(input).toHaveAttribute("aria-invalid", "true");
    const describedBy = document.getElementById(String(input.getAttribute("aria-describedby")));
    expect(describedBy).toHaveTextContent("String should have at least 1 character");
    expect(input.value).toBe("Server says no");
    expect(dueInput().value).toBe("2027-03-01");
    expect(screen.queryByText("Task could not be saved")).not.toBeInTheDocument();
  });

  it("AC-001.5 shows the msg of a 422 entry whose loc ends in due_date next to the due date and keeps values", async () => {
    stubFetch((_url, init) =>
      init?.method === "POST"
        ? json(
            {
              detail: [
                {
                  type: "date_from_datetime_parsing",
                  loc: ["body", "due_date"],
                  msg: "Input should be a valid date",
                  input: "2027-02-28",
                },
              ],
            },
            422,
          )
        : json([]),
    );
    board([]);
    fill("Plan trip", "2027-02-28");
    submit();

    await waitFor(() => expect(screen.getByText("Input should be a valid date")).toBeInTheDocument());
    const input = dueInput();
    expect(input).toHaveAttribute("aria-invalid", "true");
    const describedBy = document.getElementById(String(input.getAttribute("aria-describedby")));
    expect(describedBy).toHaveTextContent("Input should be a valid date");
    expect(titleInput().value).toBe("Plan trip");
    expect(input.value).toBe("2027-02-28");
    expect(titleInput()).not.toHaveAttribute("aria-invalid", "true");
  });

  it("AC-001.5 also accepts loc given as a plain field name string", async () => {
    stubFetch((_url, init) =>
      init?.method === "POST"
        ? json({ detail: [{ type: "missing", loc: "title", msg: "Field required" }] }, 422)
        : json([]),
    );
    board([]);
    fill("Keep me", "");
    submit();

    await waitFor(() => expect(screen.getByText("Field required")).toBeInTheDocument());
    const input = titleInput();
    expect(input).toHaveAttribute("aria-invalid", "true");
    const describedBy = document.getElementById(String(input.getAttribute("aria-describedby")));
    expect(describedBy).toHaveTextContent("Field required");
    expect(input.value).toBe("Keep me");
  });

  const saveFailures: Array<[string, Handler]> = [
    ["status 503", () => json({ detail: "Database unavailable" }, 503)],
    ["status 500", () => json({ detail: "boom" }, 500)],
    ["connection refused", () => Promise.reject(new TypeError("fetch failed"))],
    ["timeout", () => Promise.reject(timeoutError())],
    ["a 422 that names no field", () => json({ detail: [{ type: "model_attributes_type", loc: ["body"], msg: "bad" }] }, 422)],
    ["a body that is not JSON", () => new Response("oops", { status: 502 })],
  ];

  for (const [name, post] of saveFailures) {
    it(`AC-001.7 shows Task could not be saved and keeps the values on ${name}`, async () => {
      stubFetch((_url, init) => (init?.method === "POST" ? post(_url, init) : json([])));
      board([{ id: "old", title: "Existing", due_date: null }]);
      fill("Water plants", "2027-03-01");
      submit();

      await waitFor(() => expect(screen.getByText("Task could not be saved")).toBeInTheDocument());
      expect(titleInput().value).toBe("Water plants");
      expect(dueInput().value).toBe("2027-03-01");
      expect(screen.getAllByRole("listitem")).toHaveLength(1);
    });
  }

  it("AC-001.7 shows Task could not be saved when the API is slower than 5 seconds", async () => {
    const signals: Array<AbortSignal | null | undefined> = [];
    stubFetch(
      (_url, init) =>
        new Promise<Response>((resolve, reject) => {
          signals.push(init?.signal);
          // A slow API: it fails only when the app aborts the request, else it answers after 6000 ms.
          setTimeout(() => resolve(json({ id: "new", title: "Slow one", due_date: "2027-03-01" }, 201)), 6000);
          const signal = init?.signal;
          if (signal) signal.addEventListener("abort", () => reject(signal.reason ?? timeoutError()));
        }),
    );
    board([]);
    fill("Slow one", "2027-03-01");
    vi.useFakeTimers();
    useFakeTimeoutSignals();
    submit();
    for (let i = 0; i < 6; i++) await vi.advanceTimersByTimeAsync(1000);
    vi.useRealTimers();

    expect(signals).toHaveLength(1);
    expect(signals[0]).toBeDefined();
    expect(signals[0]).not.toBeNull();
    await waitFor(() => expect(screen.getByText("Task could not be saved")).toBeInTheDocument());
    expect(titleInput().value).toBe("Slow one");
    expect(dueInput().value).toBe("2027-03-01");
  });

  it("AC-001.7 shows Task could not be saved when the start page list failed to load and the API is down", async () => {
    stubFetch((_url, init) => (init?.method === "POST" ? json({ detail: "x" }, 503) : json({}, 503)));
    render(<TaskBoard initialTasks={null} createTask={createTaskAction} />);
    expect(screen.getByText("Tasks could not be loaded")).toBeInTheDocument();
    fill("Still typing", "2027-03-01");
    submit();

    await waitFor(() => expect(screen.getByText("Task could not be saved")).toBeInTheDocument());
    expect(titleInput().value).toBe("Still typing");
    const section = screen.getByText("Tasks could not be loaded").closest("section");
    expect(section).not.toBeNull();
    expect(within(section as HTMLElement).queryByText("Task could not be saved")).not.toBeInTheDocument();
  });
});
