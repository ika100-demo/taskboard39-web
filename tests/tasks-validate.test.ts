import { describe, expect, it } from "vitest";
import { TITLE_EMPTY, TITLE_TOO_LONG } from "@/lib/tasks/types";
import { validateTask } from "@/lib/tasks/validate";

describe("validateTask", () => {
  it("accepts a normal title", () => {
    expect(validateTask({ title: "Buy milk" })).toEqual({});
  });
  it("rejects absent, non-string, empty and whitespace titles", () => {
    expect(validateTask({})).toEqual({ title: TITLE_EMPTY });
    expect(validateTask({ title: 5 })).toEqual({ title: TITLE_EMPTY });
    expect(validateTask({ title: "" })).toEqual({ title: TITLE_EMPTY });
    expect(validateTask({ title: "   " })).toEqual({ title: TITLE_EMPTY });
  });
  it("counts the trimmed title against 200 characters", () => {
    expect(validateTask({ title: "a".repeat(200) })).toEqual({});
    expect(validateTask({ title: ` ${"a".repeat(200)} ` })).toEqual({});
    expect(validateTask({ title: "a".repeat(201) })).toEqual({ title: TITLE_TOO_LONG });
  });
});
