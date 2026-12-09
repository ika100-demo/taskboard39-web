import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTaskAction } from "@/app/actions";

beforeEach(() => {
  process.env.TASK_API_URL = "http://task-api.test";
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.TASK_API_URL;
});

describe("createTaskAction", () => {
  it("returns a field error without fetching for an invalid title", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const r = await createTaskAction({ title: "   ", due_date: null });
    expect(r.kind).toBe("invalid");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("sends an empty due date as null", async () => {
    const task = { id: "1", title: "A", due_date: null };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(task), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const r = await createTaskAction({ title: "A", due_date: "" as unknown as null });
    expect(r).toEqual({ kind: "created", task });
    expect(fetchMock.mock.calls[0][1].body).toBe('{"title":"A","due_date":null}');
  });
});
