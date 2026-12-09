// Project-owned: wires the task form to the contract check (tests/contract.test.ts, spec 110).
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { vi } from "vitest";

import { createTaskAction } from "@/app/actions";
import { TaskBoard } from "@/app/_components/task-board";
import type { ContractAdapter } from "@/lib/contract/engine";
import { validateTask } from "@/lib/tasks/validate";

export const adapter: ContractAdapter = {
  base: () => ({ title: "Water plants", due_date: null }),
  validate: (_endpoint, body) => {
    const errors = validateTask({ title: String(body.title ?? ""), due_date: (body.due_date as string | null) ?? null });
    return Object.fromEntries(Object.entries(errors).filter(([, message]) => Boolean(message))) as Record<string, string>;
  },
  showResponse: async (_endpoint, response) => {
    const previousUrl = process.env.TASK_API_URL;
    process.env.TASK_API_URL = "http://task-api.test";
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify(response.body), {
            status: response.status,
            headers: { "content-type": "application/json" },
          }),
      ),
    );
    try {
      const { container } = render(createElement(TaskBoard, { initialTasks: [], createTask: createTaskAction }));
      const title = container.querySelector<HTMLInputElement>("#title");
      if (!title) throw new Error("title input not found");
      fireEvent.change(title, { target: { value: "Water plants" } });
      fireEvent.submit(container.querySelector("form") as HTMLFormElement);
      await waitFor(() => {
        const settled =
          container.querySelector("#title-error, #due_date-error") ??
          container.querySelector('#form-message[role="alert"]') ??
          container.querySelector("li");
        if (!settled) throw new Error("no response shown yet");
      });
      const text = (selector: string) => container.querySelector(selector)?.textContent?.trim() || undefined;
      const fields: Record<string, string> = {};
      const titleError = text("#title-error");
      const dueError = text("#due_date-error");
      if (titleError) fields.title = titleError;
      if (dueError) fields.due_date = dueError;
      const form = container.querySelector('#form-message[role="alert"]')?.textContent?.trim() || undefined;
      return form === undefined ? { fields } : { fields, form };
    } finally {
      cleanup();
      vi.unstubAllGlobals();
      if (previousUrl === undefined) delete process.env.TASK_API_URL;
      else process.env.TASK_API_URL = previousUrl;
    }
  },
};
