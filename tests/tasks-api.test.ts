import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTask, listTasks, toCreateResult, toListResult } from "@/lib/tasks/api";

const task = { id: "1", title: "Buy milk", due_date: "2026-01-02" };

function respond(status: number, body: string) {
  return vi.fn().mockResolvedValue(new Response(body, { status }));
}

beforeEach(() => {
  process.env.TASK_API_URL = "http://task-api.test/";
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.TASK_API_URL;
});

describe("listTasks", () => {
  it("returns tasks in order and GETs the right URL", async () => {
    const fetchMock = respond(200, JSON.stringify([task, { ...task, id: "2", due_date: null }]));
    vi.stubGlobal("fetch", fetchMock);
    const r = await listTasks();
    expect(r).toEqual({ ok: true, tasks: [task, { ...task, id: "2", due_date: null }] });
    expect(fetchMock.mock.calls[0][0]).toBe("http://task-api.test/tasks");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: "no-store" });
  });
  it("accepts an empty array", async () => {
    vi.stubGlobal("fetch", respond(200, "[]"));
    expect(await listTasks()).toEqual({ ok: true, tasks: [] });
  });
  it.each([
    ["non-200", 500, "[]"],
    ["non-array", 200, "{}"],
    ["malformed entry", 200, JSON.stringify([task, { id: 1 }])],
    ["non-JSON", 200, "<html>"],
  ])("fails on %s", async (_n, status, body) => {
    vi.stubGlobal("fetch", respond(status, body));
    expect(await listTasks()).toEqual({ ok: false });
  });
  it("fails on a rejected fetch", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("refused")));
    expect(await listTasks()).toEqual({ ok: false });
  });
  it("fails when TASK_API_URL is unset", async () => {
    delete process.env.TASK_API_URL;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await listTasks()).toEqual({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("createTask", () => {
  it("POSTs the exact body and returns the created task", async () => {
    const fetchMock = respond(201, JSON.stringify(task));
    vi.stubGlobal("fetch", fetchMock);
    const r = await createTask({ title: "  Buy milk ", due_date: null });
    expect(r).toEqual({ kind: "created", task });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://task-api.test/tasks");
    expect(init.method).toBe("POST");
    expect(init.body).toBe('{"title":"  Buy milk ","due_date":null}');
  });
  it("maps a 422 with array loc", async () => {
    const body = { detail: [{ loc: ["body", "title"], msg: "bad" }, { loc: ["body", "title"], msg: "second" }] };
    vi.stubGlobal("fetch", respond(422, JSON.stringify(body)));
    expect(await createTask({ title: "x", due_date: null })).toEqual({
      kind: "invalid",
      fields: { title: "bad" },
    });
  });
  it("maps a 422 with string loc", async () => {
    const body = { detail: [{ loc: "due_date", msg: "bad date" }] };
    vi.stubGlobal("fetch", respond(422, JSON.stringify(body)));
    expect(await createTask({ title: "x", due_date: null })).toEqual({
      kind: "invalid",
      fields: { due_date: "bad date" },
    });
  });
  it("fails on a 422 without a known field", async () => {
    vi.stubGlobal("fetch", respond(422, JSON.stringify({ detail: [{ loc: ["body"], msg: "x" }] })));
    expect(await createTask({ title: "x", due_date: null })).toEqual({ kind: "failed" });
  });
  it("fails on 503, malformed 201, timeout and unset URL", async () => {
    vi.stubGlobal("fetch", respond(503, "{}"));
    expect(await createTask({ title: "x", due_date: null })).toEqual({ kind: "failed" });
    vi.stubGlobal("fetch", respond(201, "{}"));
    expect(await createTask({ title: "x", due_date: null })).toEqual({ kind: "failed" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("t", "TimeoutError")));
    expect(await createTask({ title: "x", due_date: null })).toEqual({ kind: "failed" });
    delete process.env.TASK_API_URL;
    expect(await createTask({ title: "x", due_date: null })).toEqual({ kind: "failed" });
  });
});

describe("pure mappers", () => {
  it("map status and body", () => {
    expect(toListResult(200, [task])).toEqual({ ok: true, tasks: [task] });
    expect(toListResult(404, [task])).toEqual({ ok: false });
    expect(toCreateResult(201, task)).toEqual({ kind: "created", task });
    expect(toCreateResult(500, undefined)).toEqual({ kind: "failed" });
  });
});
