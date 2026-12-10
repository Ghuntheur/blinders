import type { PrFile } from "./types";

export interface Plan {
  /** Paths to mark as viewed now. */
  toMark: string[];
  /** Every matching path, to remember for this PR. */
  handled: string[];
}

/**
 * A matching file is marked once. If you uncheck it, it stays unchecked:
 * GraphQL cannot tell that apart from "never viewed", so we remember it.
 * DISMISSED (new changes since viewed) is marked again: you said you don't care.
 */
export function planMarks(
  files: PrFile[],
  matches: (path: string) => boolean,
  handled: ReadonlySet<string>,
): Plan {
  const toMark: string[] = [];
  const all = new Set(handled);
  for (const f of files) {
    if (!matches(f.path)) continue;
    all.add(f.path);
    if (f.state === "DISMISSED" || (f.state === "UNVIEWED" && !handled.has(f.path))) {
      toMark.push(f.path);
    }
  }
  return { toMark, handled: [...all] };
}

/** Clicks lost before GitHub hydrates its buttons: retry this often, this many times. */
export const RETRY_MS = 1000;
export const MAX_ATTEMPTS = 5;

export interface PageState {
  /** Only these paths, e.g. the ones the API just marked. null: every matching path not yet handled. */
  pending: Set<string> | null;
  /** Matching paths seen done on this PR (viewed, or collapsed): never clicked again. */
  handled: Set<string>;
  attempts: Map<string, { n: number; t: number }>;
}

export interface PagePass {
  click: string[];
  handledChanged: boolean;
  /** A click is waiting to be confirmed: check again after RETRY_MS. */
  retry: boolean;
}

/**
 * A path counts as handled only once the page shows it done, so a click that
 * did not take is retried, and a later undo by hand is respected.
 */
export function pagePass(
  files: { path: string; done: boolean }[],
  matches: (path: string) => boolean,
  state: PageState,
  now: number,
): PagePass {
  const click: string[] = [];
  let handledChanged = false;
  let retry = false;
  for (const f of files) {
    if (!matches(f.path)) continue;
    if (f.done) {
      state.pending?.delete(f.path);
      state.attempts.delete(f.path);
      if (!state.handled.has(f.path)) {
        state.handled.add(f.path);
        handledChanged = true;
      }
      continue;
    }
    const wanted = state.pending ? state.pending.has(f.path) : !state.handled.has(f.path);
    if (!wanted) continue;
    const a = state.attempts.get(f.path) ?? { n: 0, t: -Infinity };
    if (a.n >= MAX_ATTEMPTS) continue;
    retry = true;
    if (now - a.t < RETRY_MS) continue;
    state.attempts.set(f.path, { n: a.n + 1, t: now });
    click.push(f.path);
  }
  return { click, handledChanged, retry };
}
