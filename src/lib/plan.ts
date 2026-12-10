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
