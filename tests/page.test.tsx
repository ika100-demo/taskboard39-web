import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Loading from "@/app/loading";
import HomePage, { dynamic, metadata } from "@/app/page";

beforeEach(() => {
  process.env.TASK_API_URL = "http://task-api.test";
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("[]", { status: 200, headers: { "content-type": "application/json" } })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.TASK_API_URL;
});

describe("HomePage", () => {
  it("owns the main landmark the skip link targets", async () => {
    render(await HomePage());
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
  });

  it("keeps a single level-1 heading and ordered sections", async () => {
    render(await HomePage());
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual(["Tasks"]);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Add a task", "Your tasks"]);
  });

  it("is rendered per request and titled Tasks", () => {
    expect(dynamic).toBe("force-dynamic");
    expect(metadata.title).toBe("Tasks");
  });
});

describe("Loading", () => {
  it("shows the heading and the loading text inside the main landmark", () => {
    render(<Loading />);
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
    expect(screen.getByRole("heading", { level: 1, name: "Tasks" })).toBeInTheDocument();
    expect(screen.getByText("Loading tasks…")).toBeInTheDocument();
  });
});
