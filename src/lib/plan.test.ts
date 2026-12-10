import { describe, expect, it } from "vitest";
import { planMarks } from "./plan";
import type { PrFile } from "./types";

const isIt = (p: string) => p.startsWith("it/");

describe("planMarks", () => {
  it("marks matching unviewed files and leaves the rest", () => {
    const files: PrFile[] = [
      { path: "it/a.ts", state: "UNVIEWED" },
      { path: "it/b.ts", state: "VIEWED" },
      { path: "src/c.ts", state: "UNVIEWED" },
    ];
    const plan = planMarks(files, isIt, new Set());
    expect(plan.toMark).toEqual(["it/a.ts"]);
    expect(plan.handled.sort()).toEqual(["it/a.ts", "it/b.ts"]);
  });

  it("leaves a file you unchecked by hand", () => {
    const plan = planMarks([{ path: "it/a.ts", state: "UNVIEWED" }], isIt, new Set(["it/a.ts"]));
    expect(plan.toMark).toEqual([]);
  });

  it("marks again a file with new changes since viewed", () => {
    const plan = planMarks([{ path: "it/a.ts", state: "DISMISSED" }], isIt, new Set(["it/a.ts"]));
    expect(plan.toMark).toEqual(["it/a.ts"]);
  });

  it("keeps what was handled before, even if no longer in the PR", () => {
    const plan = planMarks([], isIt, new Set(["it/gone.ts"]));
    expect(plan.handled).toEqual(["it/gone.ts"]);
  });
});
