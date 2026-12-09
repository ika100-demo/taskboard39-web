import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TaskList } from "@/app/_components/task-list";

describe("TaskList", () => {
  it("renders tasks in order with time elements and no-due-date text", () => {
    render(
      <TaskList
        tasks={[
          { id: "1", title: "Second alphabetically", due_date: "2026-01-05" },
          { id: "2", title: "A task", due_date: null },
        ]}
      />,
    );
    expect(screen.getByRole("heading", { name: "Your tasks" })).toBeTruthy();
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain("Second alphabetically");
    const time = items[0].querySelector("time");
    expect(time?.getAttribute("datetime")).toBe("2026-01-05");
    expect(time?.textContent).toBe("2026-01-05");
    expect(items[1].textContent).toContain("A task");
    expect(items[1].textContent).toContain("No due date");
    expect(items[1].querySelector("time")).toBeNull();
  });

  it("renders the empty state", () => {
    render(<TaskList tasks={[]} />);
    expect(screen.getByText("No tasks yet")).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("renders the load-failed state instead of the list", () => {
    const { container } = render(<TaskList tasks={null} />);
    expect(screen.getByText("Tasks could not be loaded")).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });
});
