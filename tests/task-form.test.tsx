// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TaskForm } from "@/app/_components/task-form";
import type { CreateResult } from "@/lib/tasks/types";

const task = { id: "1", title: "Water plants", due_date: "2027-03-01" };

function setup(result: CreateResult | Error) {
  const createTask = vi.fn(async () => {
    if (result instanceof Error) throw result;
    return result;
  });
  const onCreated = vi.fn();
  render(<TaskForm createTask={createTask} onCreated={onCreated} />);
  return { createTask, onCreated };
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Add task" }));
}

describe("TaskForm", () => {
  it("creates a task and empties the fields", async () => {
    const { createTask, onCreated } = setup({ kind: "created", task });
    type("Title", "Water plants");
    type("Due date (optional)", "2027-03-01");
    submit();
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(task));
    expect(createTask).toHaveBeenCalledWith({ title: "Water plants", due_date: "2027-03-01" });
    expect(screen.getByLabelText("Title")).toHaveValue("");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("");
    expect(screen.getByRole("status")).toHaveTextContent("Task added");
  });

  it("sends null for an empty due date", async () => {
    const { createTask } = setup({ kind: "created", task });
    type("Title", "x");
    submit();
    await waitFor(() => expect(createTask).toHaveBeenCalledWith({ title: "x", due_date: null }));
  });

  it.each([[""], ["   "], ["a".repeat(201)]])("rejects bad title %j without calling", (value) => {
    const { createTask } = setup({ kind: "created", task });
    type("Title", value);
    submit();
    expect(createTask).not.toHaveBeenCalled();
    expect(document.getElementById("title-error")?.textContent).toBeTruthy();
    expect(screen.getByLabelText("Title")).toHaveValue(value);
    expect(screen.getByLabelText("Title")).toHaveFocus();
  });

  it("shows field messages for an invalid result and keeps values", async () => {
    setup({ kind: "invalid", fields: { title: "Bad title", due_date: "Bad date" } });
    type("Title", "abc");
    submit();
    await waitFor(() => expect(document.getElementById("title-error")).toHaveTextContent("Bad title"));
    expect(document.getElementById("due_date-error")).toHaveTextContent("Bad date");
    expect(screen.getByLabelText("Title")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Title")).toHaveValue("abc");
    expect(screen.getByLabelText("Title")).toHaveFocus();
  });

  it.each([
    ["failed", { kind: "failed" } as CreateResult | Error],
    ["rejected", new Error("boom")],
  ])("shows the save error when %s", async (_n, result) => {
    setup(result);
    type("Title", "abc");
    submit();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Task could not be saved");
    await waitFor(() => expect(alert).toHaveFocus());
    expect(screen.getByLabelText("Title")).toHaveValue("abc");
  });

  it("disables the button while pending", async () => {
    let resolve: (r: CreateResult) => void = () => {};
    const createTask = vi.fn(() => new Promise<CreateResult>((r) => (resolve = r)));
    render(<TaskForm createTask={createTask} onCreated={vi.fn()} />);
    type("Title", "abc");
    submit();
    const button = await screen.findByRole("button", { name: "Adding…" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-disabled", "true");
    resolve({ kind: "failed" });
    await screen.findByRole("alert");
    expect(createTask).toHaveBeenCalledTimes(1);
  });
});
