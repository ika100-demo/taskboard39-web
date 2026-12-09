"use client";

import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { validateTask } from "@/lib/tasks/validate";
import {
  SAVE_FAILED,
  TASK_ADDED,
  type CreateResult,
  type FieldErrors,
  type Task,
  type TaskInput,
} from "@/lib/tasks/types";

export type TaskFormProps = {
  createTask: (input: TaskInput) => Promise<CreateResult>;
  onCreated: (task: Task) => void;
};

type Message = { kind: "status" | "alert"; text: string } | null;

function ErrorIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" focusable="false">
      <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 4v5M8 11v1" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function TaskForm({ createTask, onCreated }: TaskFormProps) {
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<Message>(null);
  const [pending, setPending] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const dueRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setErrors({});
    setMessage(null);

    const local = validateTask({ title, due_date: dueDate });
    if (local.title) {
      setErrors(local);
      titleRef.current?.focus();
      return;
    }

    setPending(true);
    let result: CreateResult;
    try {
      result = await createTask({ title, due_date: dueDate || null });
    } catch {
      result = { kind: "failed" };
    }
    setPending(false);

    if (result.kind === "created") {
      onCreated(result.task);
      setTitle("");
      setDueDate("");
      setMessage({ kind: "status", text: TASK_ADDED });
      titleRef.current?.focus();
    } else if (result.kind === "invalid") {
      setErrors(result.fields);
      if (result.fields.title) titleRef.current?.focus();
      else if (result.fields.due_date) dueRef.current?.focus();
    } else {
      setMessage({ kind: "alert", text: SAVE_FAILED });
      // Focus after the alert paragraph has rendered.
      setTimeout(() => messageRef.current?.focus(), 0);
    }
  }

  return (
    <section className="card" aria-labelledby="add-task-heading">
      <h2 id="add-task-heading">Add a task</h2>
      <form noValidate onSubmit={onSubmit}>
        <div className="field">
          <label className="field-label" htmlFor="title">
            Title
          </label>
          <input
            ref={titleRef}
            className="field-input"
            id="title"
            name="title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={errors.title ? "true" : undefined}
            aria-describedby={errors.title ? "title-error" : undefined}
          />
          {errors.title ? (
            <p className="field-error" id="title-error">
              <ErrorIcon />
              <span>{errors.title}</span>
            </p>
          ) : null}
        </div>
        <div className="field">
          <label className="field-label" htmlFor="due_date">
            Due date (optional)
          </label>
          <input
            ref={dueRef}
            className="field-input"
            id="due_date"
            name="due_date"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            aria-invalid={errors.due_date ? "true" : undefined}
            aria-describedby={errors.due_date ? "due_date-error" : undefined}
          />
          {errors.due_date ? (
            <p className="field-error" id="due_date-error">
              <ErrorIcon />
              <span>{errors.due_date}</span>
            </p>
          ) : null}
        </div>
        <p
          id="form-message"
          ref={messageRef}
          className={
            message?.kind === "status" ? "form-message visually-hidden" : "form-message"
          }
          role={message?.kind}
          tabIndex={message?.kind === "alert" ? -1 : undefined}
        >
          {message?.text}
        </p>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={pending}
          aria-disabled={pending ? "true" : undefined}
        >
          {pending ? "Adding…" : "Add task"}
        </button>
      </form>
    </section>
  );
}
