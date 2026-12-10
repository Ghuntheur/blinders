import { describe, expect, it } from "vitest";
import { MAX_ATTEMPTS, pagePass, planMarks, RETRY_MS, type PageState } from "./plan";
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

describe("pagePass", () => {
  const fresh = (mode: "api" | "dom", pending: string[] = [], handled: string[] = []): PageState => ({
    mode,
    pending: new Set(pending),
    handled: new Set(handled),
    attempts: new Map(),
  });

  it("dom: clicks a matching unviewed file, but only records it once seen viewed", () => {
    const state = fresh("dom");
    const first = pagePass([{ path: "it/a.ts", viewed: false }, { path: "src/b.ts", viewed: false }], isIt, state, 0);
    expect(first).toEqual({ click: ["it/a.ts"], handledChanged: false, retry: true });
    expect(state.handled.size).toBe(0);

    const second = pagePass([{ path: "it/a.ts", viewed: true }], isIt, state, 300);
    expect(second).toEqual({ click: [], handledChanged: true, retry: false });
    expect([...state.handled]).toEqual(["it/a.ts"]);
  });

  it("retries a click that did not take, then gives up", () => {
    const state = fresh("dom");
    const file = [{ path: "it/a.ts", viewed: false }];
    expect(pagePass(file, isIt, state, 0).click).toEqual(["it/a.ts"]);
    expect(pagePass(file, isIt, state, RETRY_MS - 1)).toEqual({ click: [], handledChanged: false, retry: true });
    let t = 0;
    for (let i = 1; i < MAX_ATTEMPTS; i++) expect(pagePass(file, isIt, state, (t += RETRY_MS)).click).toHaveLength(1);
    expect(pagePass(file, isIt, state, (t += RETRY_MS))).toEqual({ click: [], handledChanged: false, retry: false });
  });

  it("dom: leaves alone a file unchecked by hand", () => {
    const state = fresh("dom", [], ["it/a.ts"]);
    expect(pagePass([{ path: "it/a.ts", viewed: false }], isIt, state, 0).click).toEqual([]);
  });

  it("api: only clicks what the API just marked", () => {
    const state = fresh("api", ["it/a.ts"]);
    const out = pagePass(
      [{ path: "it/a.ts", viewed: false }, { path: "it/b.ts", viewed: false }],
      isIt,
      state,
      0,
    );
    expect(out.click).toEqual(["it/a.ts"]);
  });

  it("api: a page already up to date needs no click", () => {
    const state = fresh("api", ["it/a.ts"]);
    expect(pagePass([{ path: "it/a.ts", viewed: true }], isIt, state, 0).click).toEqual([]);
    expect(state.pending.size).toBe(0);
  });
});
