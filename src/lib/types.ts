/** collapse: fold them in the page only. viewed: mark them Viewed on GitHub, which folds them too. */
export type Action = "collapse" | "viewed";

export interface Config {
  enabled: boolean;
  action: Action;
  /** One per line: a glob, or a regex written /…/flags. */
  patterns: string[];
}

/** GitHub's FileViewedState. DISMISSED = changed since you last viewed it. */
export type ViewedState = "VIEWED" | "UNVIEWED" | "DISMISSED";

export interface PrRef {
  owner: string;
  repo: string;
  number: number;
}

export interface PrFile {
  path: string;
  state: ViewedState;
}

/** PR key → the matching paths already dealt with, so a manual uncheck sticks. */
export type Handled = Record<string, { t: number; paths: string[] }>;

export interface ApiError {
  t: number;
  message: string;
}

export type Message =
  | { type: "sync"; pr: PrRef }
  | { type: "testToken"; token: string };

/** "api": GitHub already marked `marked`, the page only needs to catch up. */
export type SyncResult = { mode: "api"; marked: string[] } | { mode: "dom" };

export type TokenCheck = { ok: true; login: string } | { ok: false; error: string };
